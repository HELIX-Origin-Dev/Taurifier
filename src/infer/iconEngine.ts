import * as log from 'loglevel';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';

import { DownloadResult } from '../helpers/helpers';

const RAW_INDEX_URL =
  'https://raw.githubusercontent.com/HELIX-Origin-Dev/Taurifier-Icons/main/index.json';
const COMBINED_URL = 'https://taurifier.helix-origin.club/index.json';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MIN_PX = 144;
const MAX_CANDIDATES = 14;

/** Per-site discovery definition (icons index `definitions[]`). */
export type IconDefinition = {
  slug?: string;
  domains?: string[];
  /** Site-relative (or absolute) icon paths to probe first. */
  paths?: string[];
  note?: string;
};

const GENERIC_PATHS = [
  '/apple-touch-icon.png',
  '/apple-touch-icon-precomposed.png',
  '/android-chrome-512x512.png',
  '/favicon-192x192.png',
  '/favicon.svg',
  '/favicon.ico',
  '/favicon.png',
];

export function matchDefinition(
  definitions: IconDefinition[],
  targetUrl: string,
  host: string,
): IconDefinition | undefined {
  return definitions.find((d) => {
    if (
      d.domains?.some(
        (dom) =>
          host === dom.toLowerCase() || host.endsWith(`.${dom.toLowerCase()}`),
      )
    ) {
      return true;
    }
    return d.slug
      ? targetUrl.toLowerCase().includes(d.slug.toLowerCase())
      : false;
  });
}

function pngDims(buf: Buffer): { w: number; h: number } | null {
  if (
    buf.length > 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  }
  return null;
}

/** Extract the largest PNG frame from ICO bytes (frames may be BMP). */
export function largestIcoPng(buf: Buffer): Buffer | null {
  if (
    buf.length < 22 ||
    buf.readUInt16LE(0) !== 0 ||
    buf.readUInt16LE(2) !== 1
  ) {
    return null;
  }
  const count = buf.readUInt16LE(4);
  let best: Buffer | null = null;
  let bestArea = 0;
  for (let i = 0; i < count; i++) {
    const off = 6 + i * 16;
    if (off + 16 > buf.length) break;
    const size = buf.readUInt32LE(off + 8);
    const dataOff = buf.readUInt32LE(off + 12);
    if (dataOff + size > buf.length) continue;
    const frame = buf.subarray(dataOff, dataOff + size);
    const dims = pngDims(frame);
    if (dims && dims.w * dims.h > bestArea) {
      bestArea = dims.w * dims.h;
      best = Buffer.from(frame);
    }
  }
  return best;
}

/** Decode a BMP/DIB ICO frame (32bpp XOR+AND) to RGBA pixels. */
export function decodeIcoBmpFrame(
  frame: Buffer,
): { width: number; height: number; rgba: Buffer } | null {
  // BITMAPINFOHEADER is 40 bytes; ICON height field is doubled (XOR+AND).
  if (frame.length < 40) return null;
  const width = frame.readInt32LE(12);
  const heightRaw = frame.readInt32LE(16);
  const planes = frame.readUInt16LE(20);
  const bpp = frame.readUInt16LE(22);
  const compression = frame.readUInt32LE(24);
  if (
    width <= 0 ||
    heightRaw <= 0 ||
    planes !== 1 ||
    bpp !== 32 ||
    compression !== 0
  ) {
    return null;
  }
  const height = Math.floor(heightRaw / 2);
  const xorBytes = width * height * 4;
  const maskRowBytes = Math.floor((width + 31) / 32) * 4;
  if (frame.length < 40 + xorBytes + maskRowBytes * height) return null;
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const srcRow = height - 1 - y; // ICO BMP rows are bottom-up
    for (let x = 0; x < width; x++) {
      const si = 40 + (srcRow * width + x) * 4;
      const di = (y * width + x) * 4;
      const maskByte =
        frame[40 + xorBytes + srcRow * maskRowBytes + Math.floor(x / 8)] ?? 0;
      const maskedOut = (maskByte >> (7 - (x % 8))) & 1;
      rgba[di] = frame[si + 2]; // R
      rgba[di + 1] = frame[si + 1]; // G
      rgba[di + 2] = frame[si]; // B
      const a = frame[si + 3];
      rgba[di + 3] = maskedOut ? 0 : a === 0 ? 255 : a;
    }
  }
  return { width, height, rgba };
}

function isConvertibleRaster(buf: Buffer): boolean {
  // WebP: RIFF....WEBP; JPEG: FF D8 FF; GIF: GIF87a/GIF89a; AVIF: ftyp avif/avis.
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return true;
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
    return true;
  if (
    buf.length >= 6 &&
    (buf.toString('ascii', 0, 6) === 'GIF87a' ||
      buf.toString('ascii', 0, 6) === 'GIF89a')
  ) {
    return true;
  }
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 4, 8) === 'ftyp' &&
    ['avif', 'avis'].includes(buf.toString('ascii', 8, 12))
  ) {
    return true;
  }
  return false;
}

/** Largest ICO frame as PNG (PNG frames pass through; BMP frames are
 * decoded and re-encoded via sharp). */
async function bestIcoAsPng(buf: Buffer): Promise<Buffer | null> {
  if (
    buf.length < 22 ||
    buf.readUInt16LE(0) !== 0 ||
    buf.readUInt16LE(2) !== 1
  ) {
    return null;
  }
  const count = buf.readUInt16LE(4);
  let best: { data: Buffer; area: number } | null = null;
  for (let i = 0; i < count; i++) {
    const off = 6 + i * 16;
    if (off + 16 > buf.length) break;
    const size = buf.readUInt32LE(off + 8);
    const dataOff = buf.readUInt32LE(off + 12);
    if (dataOff + size > buf.length) continue;
    const frame = buf.subarray(dataOff, dataOff + size);
    const dims = pngDims(frame);
    if (dims) {
      const area = dims.w * dims.h;
      if (!best || area > best.area) best = { data: Buffer.from(frame), area };
      continue;
    }
    const decoded = decodeIcoBmpFrame(frame);
    if (decoded) {
      const png = await sharp(decoded.rgba, {
        raw: { width: decoded.width, height: decoded.height, channels: 4 },
      })
        .png()
        .toBuffer()
        .catch(() => null);
      if (png && (!best || decoded.width * decoded.height > best.area)) {
        best = { data: png, area: decoded.width * decoded.height };
      }
    }
  }
  return best?.data ?? null;
}

function isSvg(buf: Buffer): boolean {
  const head = buf.subarray(0, 512).toString('utf8').trimStart();
  return (
    head.startsWith('<svg') ||
    (head.startsWith('<?xml') && head.includes('<svg'))
  );
}

async function fetchBytes(url: string): Promise<Buffer | null> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!res || !res.ok) return null;
  return Buffer.from(await res.arrayBuffer().catch(() => new ArrayBuffer(0)));
}

type EngineConfig = {
  definitions: IconDefinition[];
  minPx: number;
  genericPaths: string[];
};

type IndexLike = {
  definitions?: IconDefinition[];
  engine?: { minPx?: number; genericPaths?: string[] };
  iconEngine?: { minPx?: number; genericPaths?: string[] };
  indexes?: {
    icons?: {
      definitions?: IconDefinition[];
      engine?: { minPx?: number; genericPaths?: string[] };
      iconEngine?: { minPx?: number; genericPaths?: string[] };
    };
  };
};

async function fetchDefinitions(): Promise<EngineConfig> {
  for (const url of [COMBINED_URL, RAW_INDEX_URL]) {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(
      () => null,
    );
    if (!res || !res.ok) continue;
    const data = (await res.json().catch(() => null)) as IndexLike | null;
    const defs = data?.definitions ?? data?.indexes?.icons?.definitions;
    if (Array.isArray(defs) && defs.length > 0) {
      const cfg =
        data?.engine ??
        data?.iconEngine ??
        data?.indexes?.icons?.engine ??
        data?.indexes?.icons?.iconEngine;
      const minPx =
        typeof cfg?.minPx === 'number' && cfg.minPx >= 16 ? cfg.minPx : MIN_PX;
      const genericPaths =
        Array.isArray(cfg?.genericPaths) && cfg.genericPaths.length > 0
          ? cfg.genericPaths
          : GENERIC_PATHS;
      return { definitions: defs, minPx, genericPaths };
    }
  }
  return { definitions: [], minPx: MIN_PX, genericPaths: GENERIC_PATHS };
}

async function htmlIconCandidates(origin: string): Promise<string[]> {
  const buf = await fetchBytes(`${origin}/`);
  if (!buf) return [];
  const html = buf.toString('utf8');
  const urls = new Set<string>();
  for (const m of html.matchAll(/<link[^>]*>/gi)) {
    const tag = m[0];
    const rel = (tag.match(/rel=["']([^"']+)["']/i) || [])[1] || '';
    if (!/icon|manifest/i.test(rel)) continue;
    const href = (tag.match(/href=["']([^"']+)["']/i) || [])[1];
    if (!href) continue;
    try {
      urls.add(new URL(href, `${origin}/`).href);
    } catch {
      // skip malformed href
    }
  }
  for (const m of html.matchAll(
    /property=["']og:image["'][^>]*content=["']([^"']+)["']/gi,
  )) {
    try {
      urls.add(new URL(m[1], `${origin}/`).href);
    } catch {
      // skip
    }
  }
  return [...urls];
}

/**
 * Definitions-driven icon discovery: probe the matched definition's
 * paths, then generic site paths and homepage-linked icons; accept
 * the largest verified PNG ≥144, rasterize SVG, or extract the
 * largest ICO frame. Catalogue URLs stay as curated hints/fallback —
 * discovery is the source of truth when it finds a live resource.
 */
export async function inferIconFromDefinitions(
  targetUrl: string,
): Promise<DownloadResult | undefined> {
  let parsed: URL;
  let host: string;
  try {
    parsed = new URL(targetUrl);
    host = parsed.hostname.toLowerCase();
  } catch {
    return undefined;
  }
  const origin = parsed.origin;
  const { definitions, minPx, genericPaths } = await fetchDefinitions().catch(
    () => ({
      definitions: [] as IconDefinition[],
      minPx: MIN_PX,
      genericPaths: GENERIC_PATHS,
    }),
  );
  const definition = matchDefinition(definitions, targetUrl, host);

  const candidates: string[] = [];
  const add = (u: string): void => {
    if (!candidates.includes(u) && candidates.length < MAX_CANDIDATES)
      candidates.push(u);
  };
  for (const p of definition?.paths ?? []) {
    try {
      add(new URL(p, `${origin}/`).href);
    } catch {
      // skip malformed definition path
    }
  }
  for (const u of await htmlIconCandidates(origin).catch(() => [] as string[]))
    add(u);
  for (const p of genericPaths) add(`${origin}${p}`);

  let best: { data: Buffer; area: number } | null = null;
  for (const url of candidates) {
    const buf = await fetchBytes(url).catch(() => null);
    if (!buf || buf.length === 0) continue;
    const dims = pngDims(buf);
    if (dims && Math.max(dims.w, dims.h) >= minPx) {
      const area = dims.w * dims.h;
      if (!best || area > best.area) best = { data: buf, area };
      continue;
    }
    if (isSvg(buf)) {
      try {
        const rendered = new Resvg(buf, {
          fitTo: { mode: 'width', value: 512 },
        }).render();
        const png = Buffer.from(rendered.asPng());
        log.debug(`Icon engine rasterized SVG from ${url}`);
        if (!best || 512 * 512 > best.area)
          best = { data: png, area: 512 * 512 };
      } catch (err) {
        log.debug(
          `Icon engine SVG rasterize failed for ${url}: ${String(err)}`,
        );
      }
      continue;
    }
    const icoPng = await bestIcoAsPng(buf).catch(() => null);
    if (icoPng) {
      const icoDims = pngDims(icoPng);
      if (icoDims && Math.max(icoDims.w, icoDims.h) >= minPx) {
        const area = icoDims.w * icoDims.h;
        if (!best || area > best.area) best = { data: icoPng, area };
      }
      continue;
    }
    if (isConvertibleRaster(buf)) {
      const converted = await sharp(buf)
        .png()
        .toBuffer()
        .catch(() => null);
      if (converted) {
        const cDims = pngDims(converted);
        if (cDims && Math.max(cDims.w, cDims.h) >= minPx) {
          const area = cDims.w * cDims.h;
          log.debug(`Icon engine converted raster from ${url} to PNG`);
          if (!best || area > best.area) best = { data: converted, area };
        }
      }
    }
  }
  if (best) {
    log.debug(`Icon engine resolved ${targetUrl} from site resources`);
    return { ext: '.png', data: best.data };
  }
  return undefined;
}
