import { resolveAppName } from '../../constants';
import { sanitizeFilename } from '../../utils/sanitizeFilename';

type NameParams = {
  packager: {
    name?: string;
    platform?: string;
    targetUrl: string;
  };
};

/**
 * App name resolution (same as Nativefier): the explicit --name value
 * wins; otherwise the name defaults to the site host (see
 * resolveAppName in constants). Nothing is hardcoded per-site.
 */
export function name(options: NameParams): Promise<string> {
  const resolved = resolveAppName(
    options.packager.name,
    options.packager.targetUrl,
  );
  return Promise.resolve(sanitizeFilename(options.packager.platform, resolved));
}
