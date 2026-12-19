/**
 * Подключение к Postgres. Адрес базы — DATABASE_URL (Vercel подставляет его сам, когда к проекту подключена база).
 * Таблицы создаются автоматически при первом запросе.
 */
import postgres from "postgres";
import { ConfigError } from "@/lib/errors";
import { SCHEMA_SQL, seedSql } from "./schema-sql";

/** Минимальный интерфейс базы: так её можно подменить на встроенный Postgres в тестах. */
export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
  exec(text: string): Promise<void>;
  /** Закрыть соединения (для скриптов). */
  end?(): Promise<void>;
}

export function databaseUrl(): string | null {
  return process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim() || null;
}

function postgresDb(url: string): Db {
  const sql = postgres(url, {
    max: 5,
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 10,
    onnotice: () => {},
  });
  return {
    async query<T>(text: string, params: unknown[] = []) {
      const rows = await sql.unsafe(text, params as never[]);
      return [...rows] as unknown as T[];
    },
    async exec(text: string) {
      await sql.unsafe(text);
    },
    async end() {
      await sql.end({ timeout: 5 });
    },
  };
}

let current: Db | null = null;
let ready: Promise<void> | null = null;

/** Для тестов: работать с другой базой. */
export function setDb(db: Db | null): void {
  current = db;
  ready = null;
}

function rawDb(): Db {
  if (!current) {
    const url = databaseUrl();
    if (!url) throw new ConfigError("DATABASE_URL не задан");
    current = postgresDb(url);
  }
  return current;
}

/** Создать таблицы, если их нет, и один раз заполнить цель января. */
export async function migrate(db: Db): Promise<void> {
  await db.exec(SCHEMA_SQL);
  const seeded = await db.query<{ key: string }>(
    "insert into app_meta (key, value) values ('seed_goals_v1', 'done') on conflict (key) do nothing returning key",
  );
  if (seeded.length > 0) await db.exec(seedSql());
}

/** База, готовая к работе: таблицы созданы. */
export async function db(): Promise<Db> {
  const d = rawDb();
  if (!ready) {
    ready = migrate(d);
    ready.catch(() => {
      ready = null;
    });
  }
  await ready;
  return d;
}

/** Закрыть соединения — в конце скрипта, чтобы процесс завершился. */
export async function closeDb(): Promise<void> {
  const d = current;
  current = null;
  ready = null;
  await d?.end?.();
}
