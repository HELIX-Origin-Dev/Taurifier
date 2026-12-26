import * as log from 'loglevel';
import sanitize from 'sanitize-filename';

import { DEFAULT_APP_NAME } from '../constants';

export function sanitizeFilename(
  platform: string | undefined,
  filenameToSanitize: string,
): string {
  let result: string = sanitize(filenameToSanitize);

  // Tauri v2 derives binary and desktop-entry stems separately; keep spaces in
  // the display name on Linux and only strip invisible bidi control characters.
  if (platform === 'linux') {
    result = result.replace(/[\u200e\u200f]/g, '').trim();
  }

  if (!result || result === '') {
    result = DEFAULT_APP_NAME;
    log.warn(
      'Falling back to default app name as result of filename sanitization. Use flag "--name" to set a name',
    );
  }
  log.debug(`Sanitized filename for ${filenameToSanitize} : ${result}`);
  return result;
}
