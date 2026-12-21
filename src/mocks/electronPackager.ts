/**
 * Jest stub for @electron/packager (ESM-only package; Jest's CJS
 * runtime cannot parse it). Unit tests never reach a real packaging
 * run; integration tests use the real package.
 */
export function packager(): Promise<string[]> {
  return Promise.resolve([]);
}
