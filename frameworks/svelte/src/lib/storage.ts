// Memory-first storage: reads hit RAM synchronously; persistence
// goes through Tauri commands to the Rust background worker thread
// (SQLite cache + secure tables) and never blocks the UI thread.
import { invoke } from '@tauri-apps/api/core';

const memory = new Map<string, string>();
const secureMemory = new Map<string, string>();

export async function cacheGet(key: string): Promise<string | null> {
  if (memory.has(key)) return memory.get(key) ?? null;
  const value = await invoke<string | null>('cache_get', { key });
  if (value != null) memory.set(key, value);
  return value;
}

export function cacheGetSync(key: string): string {
  return memory.get(key) ?? '';
}

export async function cacheSet(key: string, value: string): Promise<void> {
  memory.set(key, value);
  await invoke('cache_put', { key, value });
}

export function cacheSetMemory(key: string, value: string): void {
  memory.set(key, value);
  invoke('cache_put', { key, value }).catch(() => {});
}

export async function cacheDelete(key: string): Promise<void> {
  memory.delete(key);
  await invoke('cache_delete', { key });
}

export async function secureGet(key: string): Promise<string | null> {
  if (secureMemory.has(key)) return secureMemory.get(key) ?? null;
  const value = await invoke<string | null>('secure_get', { key });
  if (value != null) secureMemory.set(key, value);
  return value;
}

export async function secureSet(key: string, value: string): Promise<void> {
  secureMemory.set(key, value);
  await invoke('secure_set', { key, value });
}

export async function secureDelete(key: string): Promise<void> {
  secureMemory.delete(key);
  await invoke('secure_delete', { key });
}
