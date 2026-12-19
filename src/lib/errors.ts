/**
 * Перевод ошибок в человеческие фразы. Никаких кодов на экране — код только в лог.
 */

export type ErrorKind = "config" | "not_found" | "conflict" | "unavailable" | "validation" | "forbidden" | "bad_request" | "unknown";

export interface AppError {
  kind: ErrorKind;
  message: string;
  /** HTTP-статус для ответа API */
  httpStatus: number;
  /** код ошибки базы — только для лога */
  code?: string;
}

export const MESSAGES = {
  config: "База данных не подключена. Ксения видит подсказку на странице «Состояние»",
  notFound: "Задачу удалили",
  unavailable: "База не отвечает. Попробуйте через минуту",
  conflict: "Такой код задачи уже есть. Выберите другой",
  validation: "Не получилось сохранить: данные не подошли базе",
  unknown: "Что-то пошло не так. Попробуйте ещё раз",
} as const;

export class UserFacingError extends Error {
  readonly kind: ErrorKind;
  readonly httpStatus: number;
  constructor(kind: ErrorKind, message: string, httpStatus: number) {
    super(message);
    this.kind = kind;
    this.httpStatus = httpStatus;
  }
}

/** Настройка не задана (например, DATABASE_URL). */
export class ConfigError extends Error {}

interface ErrorLike {
  code?: unknown;
  errno?: unknown;
  name?: unknown;
}

const CONNECTION_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EPIPE",
  "CONNECT_TIMEOUT",
  "CONNECTION_CLOSED",
  "CONNECTION_ENDED",
  "CONNECTION_DESTROYED",
  "57P01", // admin_shutdown
  "57P03", // cannot_connect_now
  "53300", // too_many_connections
]);

export function classifyError(err: unknown): AppError {
  if (err instanceof UserFacingError) return { kind: err.kind, message: err.message, httpStatus: err.httpStatus };
  if (err instanceof ConfigError) return { kind: "config", message: MESSAGES.config, httpStatus: 503 };
  const e = (err ?? {}) as ErrorLike;
  const code = typeof e.code === "string" ? e.code : undefined;
  if (code && (CONNECTION_CODES.has(code) || code.startsWith("08"))) {
    return { kind: "unavailable", message: MESSAGES.unavailable, httpStatus: 503, code };
  }
  if (code === "23505") return { kind: "conflict", message: MESSAGES.conflict, httpStatus: 409, code };
  if (code && (code.startsWith("22") || code.startsWith("23"))) {
    return { kind: "validation", message: MESSAGES.validation, httpStatus: 400, code };
  }
  if (code === "42P01") return { kind: "config", message: MESSAGES.config, httpStatus: 503, code };
  return { kind: "unknown", message: MESSAGES.unknown, httpStatus: 500, code };
}
