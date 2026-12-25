import * as path from 'path';

export const DEFAULT_APP_NAME = 'APP';

/** Single canonical template app: the Rust core (+ adblock crate)
 * shared by webwrap generation and --scaffold template projects.
 * Dynamic assembly: generation stamps a template/frameworks/<name>
 * fragment over it; scaffolding copies it and generates the
 * consuming-product files (package.json, .npmrc, build-app script)
 * around it. One root folder (template/) carries both modes — no
 * duplicated core copies. */
export const CANONICAL_TEMPLATE_APP_DIR = path.join(
  __dirname,
  './../',
  'template',
  'app',
);

/**
 * Site-derived app name: the target URL's hostname first label,
 * capitalized (e.g. https://www.youtube.com → "Youtube"). Used when
 * the user did not pass --name; an app is never named after Taurifier
 * itself. Returns undefined when the URL has no usable hostname.
 */
export function nameFromHost(targetUrl: string): string | undefined {
  try {
    const host = new URL(targetUrl).hostname.replace(/^www\./, '');
    const label = host.split('.')[0] || '';
    if (!label) return undefined;
    return label.charAt(0).toUpperCase() + label.slice(1);
  } catch {
    return undefined;
  }
}

/** --name if provided, else the site-host name, else the generic default. */
export function resolveAppName(
  explicitName: string | undefined,
  targetUrl: string,
): string {
  return explicitName || nameFromHost(targetUrl) || DEFAULT_APP_NAME;
}
