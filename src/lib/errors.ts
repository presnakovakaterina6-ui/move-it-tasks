/**
 * Перевод ошибок Notion в человеческие фразы. Никаких кодов на экране — код только в лог.
 */

export type ErrorKind =
  | "unauthorized"
  | "no_access"
  | "not_found"
  | "conflict"
  | "unavailable"
  | "validation"
  | "forbidden"
  | "bad_request"
  | "unknown";

export interface AppError {
  kind: ErrorKind;
  message: string;
  /** HTTP-статус для ответа API */
  httpStatus: number;
  /** код Notion — только для лога */
  code?: string;
}

interface ErrorLike {
  code?: unknown;
  status?: unknown;
  message?: unknown;
  name?: unknown;
}

export const MESSAGES = {
  unauthorized: "Доступ к Notion отключён. Нужен новый токен",
  noAccess: "Интеграции не дали доступ к базе. В Notion: «•••» у базы → Connections → добавить интеграцию",
  pageGone: "Задачу удалили или переместили в Notion",
  unavailable: "Notion не отвечает. Попробуйте через минуту",
  validation: "Не получилось сохранить. Ксения уже видит ошибку в /health",
  conflict: "Notion занят другой правкой этой задачи. Попробуйте ещё раз",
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

/**
 * @param context — что запрашивали: страницу задачи или базу. От этого зависит смысл object_not_found.
 */
export function classifyError(err: unknown, context: "page" | "database" = "database"): AppError {
  if (err instanceof UserFacingError) {
    return { kind: err.kind, message: err.message, httpStatus: err.httpStatus };
  }
  const e = (err ?? {}) as ErrorLike;
  const code = typeof e.code === "string" ? e.code : undefined;
  const status = typeof e.status === "number" ? e.status : undefined;

  if (code === "unauthorized" || status === 401) {
    return { kind: "unauthorized", message: MESSAGES.unauthorized, httpStatus: 502, code };
  }
  if (code === "object_not_found" || status === 404) {
    if (context === "page") return { kind: "not_found", message: MESSAGES.pageGone, httpStatus: 404, code };
    return { kind: "no_access", message: MESSAGES.noAccess, httpStatus: 502, code };
  }
  if (code === "restricted_resource" || status === 403) {
    return { kind: "no_access", message: MESSAGES.noAccess, httpStatus: 502, code };
  }
  if (code === "conflict_error" || status === 409) {
    return { kind: "conflict", message: MESSAGES.conflict, httpStatus: 409, code };
  }
  if (
    code === "rate_limited" ||
    code === "internal_server_error" ||
    code === "service_unavailable" ||
    code === "service_overload" ||
    code === "gateway_timeout" ||
    code === "notionhq_client_request_timeout" ||
    (status != null && (status === 429 || status >= 500))
  ) {
    return { kind: "unavailable", message: MESSAGES.unavailable, httpStatus: 503, code };
  }
  if (code === "validation_error" || code === "invalid_request" || status === 400) {
    return { kind: "validation", message: MESSAGES.validation, httpStatus: 502, code };
  }
  if (e.name === "AbortError" || e.name === "TimeoutError") {
    return { kind: "unavailable", message: MESSAGES.unavailable, httpStatus: 503, code };
  }
  return { kind: "unknown", message: MESSAGES.unknown, httpStatus: 500, code };
}

/** Можно ли повторить запрос автоматически. */
export function isRetryable(err: unknown): boolean {
  const e = (err ?? {}) as ErrorLike;
  const code = typeof e.code === "string" ? e.code : undefined;
  const status = typeof e.status === "number" ? e.status : undefined;
  if (code === "rate_limited" || code === "notionhq_client_request_timeout") return true;
  if (code === "internal_server_error" || code === "service_unavailable" || code === "service_overload" || code === "gateway_timeout") return true;
  if (status != null && (status === 429 || status >= 500)) return true;
  // сетевые ошибки fetch
  return e.name === "TypeError" && typeof e.message === "string" && /fetch/i.test(e.message);
}

export function isConflict(err: unknown): boolean {
  const e = (err ?? {}) as ErrorLike;
  return e.code === "conflict_error" || e.status === 409;
}
