/** Запросы из браузера к своим API-маршрутам. Ошибки — человеческими фразами. */

export class ApiError extends Error {
  readonly status: number;
  readonly health: boolean;
  constructor(message: string, status: number, health = false) {
    super(message);
    this.status = status;
    this.health = health;
  }
}

export async function apiRequest<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...rest.headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      typeof navigator !== "undefined" && !navigator.onLine
        ? "Нет интернета. Отметка не потерялась — нажми «Повторить», когда связь вернётся"
        : "Сервер не ответил. Нажми «Повторить»",
      0,
    );
  }
  if (res.status === 401) {
    // Полная перезагрузка на вход: сессия кончилась, локальное состояние больше не нужно.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/login";
    throw new ApiError("Нужно войти заново", 401);
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const d = (data ?? {}) as { error?: string; health?: boolean };
    throw new ApiError(d.error ?? "Что-то пошло не так. Попробуйте ещё раз", res.status, d.health === true);
  }
  return data as T;
}
