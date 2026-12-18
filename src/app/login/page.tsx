import { connection } from "next/server";
import { activeTeam } from "@/server/config";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Вход · MOVE it" };

export default async function LoginPage() {
  // Список имён читается при каждом открытии: отключённые в TEAM и после activeUntil сразу пропадают.
  await connection();
  let names: string[] = [];
  let configError: string | null = null;
  try {
    names = activeTeam().map((p) => p.name);
  } catch (err) {
    configError = (err as Error).message;
    console.error("[login] TEAM", configError);
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-10 px-6 py-12">
      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="serif text-[64px] leading-none font-medium">MOVE it</h1>
        <p className="serif text-[28px] text-ink-soft">( задачи )</p>
      </div>
      {configError ? (
        <p role="alert" className="text-center text-ink-soft">
          Список команды настроен с ошибкой. Напишите Ксении.
        </p>
      ) : (
        <LoginForm names={names} />
      )}
    </main>
  );
}
