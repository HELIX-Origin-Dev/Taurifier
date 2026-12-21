/**
 * Jest stub for @electron/get (ESM-only package; Jest's CJS runtime
 * cannot parse it). The CLI only calls initializeProxy() during real
 * builds, which unit tests never reach.
 */
export function initializeProxy(): void {
  // no-op in tests
}

export function download(): Promise<string> {
  return Promise.resolve('');
}
