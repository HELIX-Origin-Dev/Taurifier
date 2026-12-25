// Memory-first storage: reads hit RAM synchronously; persistence
// goes through Tauri commands to the Rust background worker thread
// (SQLite cache + secure tables) and never blocks the UI thread.
const memory = new Map();
const secureMemory = new Map();

async function invoke(cmd, args) {
  const tauri = window.__TAURI__;
  if (!tauri?.core?.invoke) throw new Error('Tauri invoke unavailable (local frontend only)');
  return tauri.core.invoke(cmd, args);
}

export async function cacheGet(key) {
  if (memory.has(key)) return memory.get(key);
  const value = await invoke('cache_get', { key });
  if (value != null) memory.set(key, value);
  return value;
}

export function cacheGetSync(key) {
  return memory.get(key) ?? '';
}

export async function cacheSet(key, value) {
  memory.set(key, value);
  await invoke('cache_put', { key, value });
}

export function cacheSetMemory(key, value) {
  memory.set(key, value);
  invoke('cache_put', { key, value }).catch(() => {});
}

export async function cacheDelete(key) {
  memory.delete(key);
  await invoke('cache_delete', { key });
}

export async function secureGet(key) {
  if (secureMemory.has(key)) return secureMemory.get(key);
  const value = await invoke('secure_get', { key });
  if (value != null) secureMemory.set(key, value);
  return value;
}

export async function secureSet(key, value) {
  secureMemory.set(key, value);
  await invoke('secure_set', { key, value });
}

export async function secureDelete(key) {
  secureMemory.delete(key);
  await invoke('secure_delete', { key });
}
