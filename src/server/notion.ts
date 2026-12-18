/**
 * Обёртка над официальным SDK Notion.
 * - один клиент на процесс, таймаут 10 с на вызов;
 * - очередь: не больше ~3 запросов в секунду (лимит Notion);
 * - повтор при 429 и 5xx до 3 раз с экспоненциальной задержкой (учитывает Retry-After);
 * - при 409 conflict_error — один повтор.
 */
import { Client } from "@notionhq/client";
import { isConflict, isRetryable } from "@/lib/errors";
import { notionToken } from "./config";

const TIMEOUT_MS = 10_000;
const MAX_RETRIES = 3;
const MIN_INTERVAL_MS = 340;

let client: Client | null = null;
let clientToken: string | null = null;

export function notionClient(): Client {
  const token = notionToken();
  if (!client || clientToken !== token) {
    client = new Client({ auth: token, timeoutMs: TIMEOUT_MS, retry: false });
    clientToken = token;
  }
  return client;
}

let nextSlot = 0;

/** Ждём своей очереди: запросы стартуют не чаще чем раз в 340 мс. */
async function takeSlot(): Promise<void> {
  const now = Date.now();
  const slot = Math.max(now, nextSlot);
  nextSlot = slot + MIN_INTERVAL_MS;
  const wait = slot - now;
  if (wait > 0) await sleep(wait);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function retryAfterMs(err: unknown): number | null {
  const headers = (err as { headers?: unknown })?.headers;
  let value: string | null | undefined;
  if (headers && typeof (headers as Headers).get === "function") value = (headers as Headers).get("retry-after");
  else if (headers && typeof headers === "object") value = (headers as Record<string, string>)["retry-after"];
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.min(seconds * 1000, 30_000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, Math.min(date - Date.now(), 30_000)) : null;
}

export interface CallContext {
  /** Что делаем — для лога: «tasks.query», «pages.update» … */
  op: string;
  /** id задачи или базы — для лога */
  id?: string;
}

/** Выполнить вызов Notion через очередь, с повторами. Ошибку логирует без токена и PIN. */
export async function notionCall<T>(ctx: CallContext, fn: (c: Client) => Promise<T>): Promise<T> {
  const c = notionClient();
  let attempt = 0;
  let conflictRetried = false;
  for (;;) {
    await takeSlot();
    try {
      return await fn(c);
    } catch (err) {
      if (isRetryable(err) && attempt < MAX_RETRIES) {
        const delay = retryAfterMs(err) ?? 500 * 2 ** attempt + Math.floor(Math.random() * 250);
        attempt++;
        await sleep(delay);
        continue;
      }
      if (isConflict(err) && !conflictRetried) {
        conflictRetried = true;
        await sleep(300);
        continue;
      }
      logNotionError(ctx, err);
      throw err;
    }
  }
}

export function logNotionError(ctx: CallContext, err: unknown): void {
  const e = (err ?? {}) as { code?: unknown; status?: unknown; message?: unknown; request_id?: unknown };
  console.error("[notion]", {
    op: ctx.op,
    id: ctx.id,
    code: e.code,
    status: e.status,
    requestId: e.request_id,
    message: typeof e.message === "string" ? e.message.slice(0, 300) : undefined,
  });
}

/** Прочитать все страницы списка (start_cursor / has_more, page_size 100). */
export async function collectAll<T>(
  ctx: CallContext,
  fetchPage: (c: Client, cursor: string | undefined) => Promise<{ results: T[]; has_more: boolean; next_cursor: string | null }>,
): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  for (;;) {
    const res = await notionCall(ctx, (c) => fetchPage(c, cursor));
    out.push(...res.results);
    if (!res.has_more || !res.next_cursor) break;
    cursor = res.next_cursor;
  }
  return out;
}

/** id без дефисов в нижнем регистре — для сравнения. */
export function sameId(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  return a.replace(/-/g, "").toLowerCase() === b.replace(/-/g, "").toLowerCase();
}
