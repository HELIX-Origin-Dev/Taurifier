import * as path from 'path';
import { writeFile } from 'fs';
import { promisify } from 'util';

import { downloadFile, DownloadResult, getTempDir } from '../helpers/helpers';
import * as log from 'loglevel';

import { inferIconFromDefinitions } from './iconEngine';

const writeFileAsync = promisify(writeFile);

// Per-repo fallback fetches the raw index.json from the repo itself
// (siblings have no Pages sites; get the file straight from GitHub).
const CATALOGUE_URL =
  'https://raw.githubusercontent.com/HELIX-Origin-Dev/Taurifier-Icons/main/index.json';
const COMBINED_URL = 'https://taurifier.helix-origin.club/index.json';

type CatalogueEntry = {
  slug?: string;
  domains?: string[];
  icon?: string;
  iconUrl?: string;
};

function matchCatalogueEntry(
  entries: CatalogueEntry[],
  targetUrl: string,
  host: string,
): string {
  const match = entries.find((e) => {
    const url = (e.iconUrl || e.icon || '').trim();
    if (!url) return false;
    if (
      e.domains?.some(
        (d) => host === d.toLowerCase() || host.endsWith(`.${d.toLowerCase()}`),
      )
    )
      return true;
    return e.slug
      ? targetUrl.toLowerCase().includes(e.slug.toLowerCase())
      : false;
  });
  return match ? (match.iconUrl || match.icon || '').trim() : '';
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url).catch(() => null);
  if (!res || !res.ok) return null;
  return res.json().catch(() => null);
}

/**
 * Catalogue URL resolution. Primary source is the COMBINED index
 * (taurifier.helix-origin.club/index.json -- the single endpoint
 * aggregating all taurifier-* siblings); the per-repo icons index
 * is the fallback when the combined domain is unavailable or does
 * not (yet) carry entries. Entries reference hosted official icons
 * directly, so no binaries need storing in any repo.
 * Format: { entries: [{ slug, domains[], iconUrl|icon }] }; the
 * combined shape may nest entries under repos[].index.entries.
 */
async function inferIconFromCatalogue(
  targetUrl: string,
): Promise<DownloadResult | undefined> {
  let host: string;
  try {
    host = new URL(targetUrl).hostname.toLowerCase();
  } catch {
    return undefined;
  }
  type CombinedLike = {
    entries?: CatalogueEntry[];
    icons?: CatalogueEntry[];
    catalogue?: CatalogueEntry[];
    indexes?: Record<string, { items?: CatalogueEntry[] }>;
    repos?: Array<{
      entries?: CatalogueEntry[];
      index?: { entries?: CatalogueEntry[] };
    }>;
  };
  const collect = (data: unknown): CatalogueEntry[] => {
    const d = data as CombinedLike | null;
    if (!d) return [];
    const fromRepos = (d.repos ?? []).flatMap((r) => [
      ...(r.entries ?? []),
      ...(r.index?.entries ?? []),
      ...((r as { icons?: CatalogueEntry[] }).icons ?? []),
      ...((r as { catalogue?: CatalogueEntry[] }).catalogue ?? []),
      ...((r.index as { icons?: CatalogueEntry[] } | undefined)?.icons ?? []),
      ...((r.index as { catalogue?: CatalogueEntry[] } | undefined)
        ?.catalogue ?? []),
    ]);
    const fromIndexes = Object.values(d.indexes ?? {}).flatMap(
      (ix) => ix.items ?? [],
    );
    return [
      ...(d.entries ?? []),
      ...(d.icons ?? []),
      ...(d.catalogue ?? []),
      ...fromIndexes,
      ...fromRepos,
    ];
  };
  for (const url of [COMBINED_URL, CATALOGUE_URL]) {
    const iconUrl = matchCatalogueEntry(
      collect(await fetchJson(url)),
      targetUrl,
      host,
    );
    if (iconUrl) {
      log.debug(
        `Inferring icon from catalogue URL for ${targetUrl}: ${iconUrl}`,
      );
      return downloadFile(iconUrl);
    }
  }
  return undefined;
}

const PROVIDER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** True when buf is a PNG (magic bytes) of at least minPx on both dims it matters: max(w,h). */
function pngSizeAtLeast(buf: Buffer, minPx: number): boolean {
  if (buf.length <= 24) return false;
  if (!(
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ))
    return false;
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  return Math.max(w, h) >= minPx;
}

/**
 * Icon-provider search: ask public favicon/brand-icon services for an
 * icon matching the target host, and accept only a verified PNG of
 * >=144px (magic bytes + dimensions). Providers tried in order:
 * Google gstatic faviconV2 (256), Google s2 (256), DuckDuckGo ip3,
 * Simple Icons CDN (512, slug = hostname first label). Low-quality
 * or non-PNG results are rejected so the chain can fall through to
 * the store / bundled fallback instead of using a blurry icon.
 */
async function inferIconFromProviders(
  targetUrl: string,
): Promise<DownloadResult | undefined> {
  let host: string;
  try {
    host = new URL(targetUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return undefined;
  }
  if (!host) return undefined;
  const slug = (host.split('.')[0] || '').replace(/[^a-z0-9]/g, '');
  const candidates = [
    `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${host}/&size=256`,
    `https://www.google.com/s2/favicons?domain=${host}&sz=256`,
    `https://icons.duckduckgo.com/ip3/${host}.ico`,
    ...(slug ? [`https://cdn.simpleicons.org/${slug}/512`] : []),
  ];
  for (const url of candidates) {
    const res = await fetch(url, {
      headers: { 'User-Agent': PROVIDER_UA },
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (!res || !res.ok) continue;
    const buf = Buffer.from(
      await res.arrayBuffer().catch(() => new ArrayBuffer(0)),
    );
    if (buf.length > 0 && pngSizeAtLeast(buf, 144)) {
      log.debug(`Inferring icon from provider for ${targetUrl}: ${url}`);
      return { ext: '.png', data: buf };
    }
    log.debug(`Provider icon rejected (not PNG >=144): ${url}`);
  }
  const wiki = await inferIconFromWikipedia(slug);
  if (wiki) return wiki;
  return inferIconFromCommons(slug);
}

/**
 * Wikimedia Commons search provider: when no article lead image
 * matches, search Commons files for "<slug> logo" and take the
 * first PNG thumbnail (>=144) whose file title mentions the slug.
 * Many brands share only a Commons logo file.
 */
async function inferIconFromCommons(
  slug: string,
): Promise<DownloadResult | undefined> {
  if (!slug) return undefined;
  const api = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(`${slug} logo`)}&gsrnamespace=6&gsrlimit=5&prop=imageinfo&iiprop=url%7Csize&iiurlwidth=512&format=json`;
  const res = await fetch(api, {
    headers: { 'User-Agent': PROVIDER_UA },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!res || !res.ok) return undefined;
  const data = (await res.json().catch(() => null)) as {
    query?: {
      pages?: Record<
        string,
        {
          title?: string;
          imageinfo?: Array<{
            thumburl?: string;
            url?: string;
            width?: number;
          }>;
        }
      >;
    };
  } | null;
  const pages = Object.values(data?.query?.pages ?? {});
  const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const page of pages) {
    if (!page.title || !norm(page.title).includes(slug)) continue;
    const info = page.imageinfo?.[0];
    const thumb = info?.thumburl || info?.url || '';
    if (!thumb) continue;
    const imgRes = await fetch(thumb, {
      headers: { 'User-Agent': PROVIDER_UA },
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (!imgRes || !imgRes.ok) continue;
    const buf = Buffer.from(
      await imgRes.arrayBuffer().catch(() => new ArrayBuffer(0)),
    );
    if (buf.length > 0 && pngSizeAtLeast(buf, 144)) {
      log.debug(
        `Inferring icon from Wikimedia Commons (${page.title}): ${thumb}`,
      );
      return { ext: '.png', data: buf };
    }
  }
  return undefined;
}

/**
 * Wikipedia/Wikimedia provider: many brands' official logos live as
 * the lead image of their Wikipedia article (often hi-res SVG).
 * Look up the article by the hostname slug, require the returned
 * title to actually match the slug, then take the 512px PNG
 * thumbnail rendition of the original image.
 */
async function inferIconFromWikipedia(
  slug: string,
): Promise<DownloadResult | undefined> {
  if (!slug) return undefined;
  const titles = [
    ...new Set([slug, slug.charAt(0).toUpperCase() + slug.slice(1)]),
  ];
  for (const title of titles) {
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
      {
        headers: { 'User-Agent': PROVIDER_UA },
        signal: AbortSignal.timeout(8000),
      },
    ).catch(() => null);
    if (!res || !res.ok) continue;
    const data = (await res.json().catch(() => null)) as {
      title?: string;
      originalimage?: { source?: string };
      thumbnail?: { source?: string };
    } | null;
    if (!data?.title) continue;
    const norm = (s: string): string =>
      s.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (norm(data.title) !== slug && norm(data.title) !== norm(title)) continue;
    const original = data.originalimage?.source || data.thumbnail?.source || '';
    if (!original) continue;
    const thumb = /\.svg($|\?)/i.test(original)
      ? original.replace(/\/([^/]+)$/, '/512px-$1.png')
      : original.replace(/\/\d+px-/, '/512px-');
    const imgRes = await fetch(thumb, {
      headers: { 'User-Agent': PROVIDER_UA },
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (!imgRes || !imgRes.ok) continue;
    const buf = Buffer.from(
      await imgRes.arrayBuffer().catch(() => new ArrayBuffer(0)),
    );
    if (buf.length > 0 && pngSizeAtLeast(buf, 144)) {
      log.debug(`Inferring icon from Wikipedia (${data.title}): ${thumb}`);
      return { ext: '.png', data: buf };
    }
  }
  return undefined;
}

export async function inferIcon(
  targetUrl: string,
  platform: string,
): Promise<string | undefined> {
  log.debug(`Inferring icon for ${targetUrl} on ${platform}`);
  const tmpDirPath = getTempDir('iconinfer');

  // Fallback policy: catalogue entries (combined index first,
  // per-repo icons index as fallback), then the definitions engine
  // (probes the site's own paths/links; SVG/ICO rasterized or
  // extracted; verified PNG >=144), then icon-provider search
  // (gstatic/Google s2/DuckDuckGo/Simple Icons/Wikipedia/Wikimedia
  // Commons). The legacy gitcloud store was dropped once the engine
  // became reliable. When nothing resolves the builder falls back
  // to the bundled Taurifier icon.
  let icon: { ext: string; data: Buffer } | undefined =
    await inferIconFromCatalogue(targetUrl).catch(() => undefined);
  if (!icon) {
    icon = await inferIconFromDefinitions(targetUrl).catch(() => undefined);
  }
  if (!icon) {
    icon = await inferIconFromProviders(targetUrl).catch(() => undefined);
  }
  if (!icon) {
    log.debug(
      'No icon resolved by catalogue/engine/providers; builder will use the bundled Taurifier fallback icon.',
    );
    return undefined;
  }
  log.debug(`Got an icon from the resolution chain.`);

  const iconPath = path.join(tmpDirPath, `/icon${icon.ext}`);
  log.debug(
    `Writing ${(icon.data.length / 1024).toFixed(1)} kb icon to ${iconPath}`,
  );
  await writeFileAsync(iconPath, icon.data);
  return iconPath;
}
