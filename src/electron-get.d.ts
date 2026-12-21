declare module '@electron/get' {
  export function initializeProxy(): void;
  export function download(
    artifact: unknown,
    options?: unknown,
  ): Promise<string>;
}
