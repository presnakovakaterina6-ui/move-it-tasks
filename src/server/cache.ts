/**
 * Кэш чтения в памяти сервера. 30 секунд, сбрасывается после любой записи.
 * Одновременные одинаковые запросы ждут один и тот же ответ Notion.
 */

interface Entry {
  expires: number;
  value: Promise<unknown>;
}

const store = new Map<string, Entry>();

export const READ_TTL_MS = 30_000;

export function cached<T>(key: string, load: () => Promise<T>, ttlMs: number = READ_TTL_MS): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expires > now) return hit.value as Promise<T>;
  const value = load();
  store.set(key, { expires: now + ttlMs, value });
  value.catch(() => {
    if (store.get(key)?.value === value) store.delete(key);
  });
  return value;
}

/** Сбросить всё (после записи) или только ключи с префиксом. */
export function invalidate(prefix?: string): void {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) if (key.startsWith(prefix)) store.delete(key);
}
