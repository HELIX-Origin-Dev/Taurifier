import 'source-map-support/register';

import { buildTaurifierApp } from './build/buildTaurifierApp';
import { RawOptions } from '../shared/src/options/model';

export { buildTaurifierApp };

/**
 * Only for compatibility with Taurifier <= 7.7.1 !
 * Use the better, modern async `buildTaurifierApp` instead if you can!
 */
function buildTaurifierAppOldCallbackStyle(
  options: RawOptions,
  callback: (err?: Error, result?: string) => void,
): void {
  buildTaurifierApp(options)
    .then((result) => callback(undefined, result))
    .catch((err: Error) => callback(err));
}

export default buildTaurifierAppOldCallbackStyle;
