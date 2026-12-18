export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (!process.env.NOTION_TOKEN) {
    console.warn("[health] NOTION_TOKEN не задан — проверка при старте пропущена. Заполните .env по .env.example");
    return;
  }
  const { logHealthOnStart } = await import("./server/health");
  // Не ждём: сервер стартует сразу, результат проверки появится в логе.
  void logHealthOnStart();
}
