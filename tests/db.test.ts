/**
 * Работа с базой — на встроенном Postgres (PGlite), без сети.
 */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseTasksText } from "@/lib/import-parser";
import { addComment, listComments } from "@/server/comments";
import { db, setDb, type Db } from "@/server/db";
import { applyImport, planImport } from "@/server/import";
import { createGoal, deleteGoal, listGoals, listWeeks, updateGoal, upsertWeek } from "@/server/metrics";
import {
  createTask,
  deleteTask,
  getTask,
  listBlocks,
  listTasks,
  setAssignee,
  setDue,
  setStatus,
  suggestCode,
  updateTask,
} from "@/server/tasks";

let pg: PGlite;

beforeAll(async () => {
  pg = new PGlite();
  const adapter: Db = {
    async query<T>(text: string, params: unknown[] = []) {
      const r = await pg.query(text, params);
      return r.rows as T[];
    },
    async exec(text: string) {
      await pg.exec(text);
    },
  };
  setDb(adapter);
  await db();
});

afterAll(async () => {
  setDb(null);
  await pg.close();
});

const base = { code: null, type: "Сделать" as const, block: null, assignee: "Люба", due: null, description: "" };

describe("задачи", () => {
  it("создаёт с автокодом, читает, меняет поля", async () => {
    const a = await createTask({ ...base, title: "Первая" });
    expect(a.code).toBe("Т01");
    expect(a.status).toBe("Не начато");
    const b = await createTask({ ...base, title: "Вторая", code: "Т05", due: "2026-12-24", block: "Цены" });
    expect(b).toMatchObject({ code: "Т05", due: "2026-12-24", block: "Цены" });
    expect(await suggestCode()).toBe("Т06");

    expect((await setDue(b.id, "2026-12-28")).due).toBe("2026-12-28");
    expect((await setAssignee(b.id, "Катя")).assignee).toBe("Катя");
    const edited = await updateTask(b.id, { title: "Вторая, исправлено", type: "Решить", description: "Блокирует: Т01" });
    expect(edited).toMatchObject({ title: "Вторая, исправлено", type: "Решить", description: "Блокирует: Т01" });
    expect((await getTask(b.id)).title).toBe("Вторая, исправлено");
  });

  it("тот же код второй раз — понятная ошибка", async () => {
    await expect(createTask({ ...base, title: "Дубль", code: "Т05" })).rejects.toMatchObject({ code: "23505" });
  });

  it("«Готово» ставит дату закрытия, возврат её снимает", async () => {
    const t = await createTask({ ...base, title: "Закрыть" });
    const done = await setStatus(t.id, "Готово");
    expect(done.doneAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const back = await setStatus(t.id, "В работе");
    expect(back.doneAt).toBeNull();
  });

  it("список: по человеку, без удалённых", async () => {
    const mine = await listTasks("Люба");
    expect(mine.every((t) => t.assignee === "Люба")).toBe(true);
    const t = await createTask({ ...base, title: "Удалить" });
    await deleteTask(t.id);
    expect((await listTasks()).some((x) => x.id === t.id)).toBe(false);
    await expect(getTask(t.id)).rejects.toMatchObject({ kind: "not_found" });
    await expect(getTask("не-uuid")).rejects.toMatchObject({ kind: "not_found" });
  });

  it("блоки — стандартные плюс новые", async () => {
    await createTask({ ...base, title: "Новый блок", block: "Летний лагерь" });
    const blocks = await listBlocks();
    expect(blocks).toContain("Реклама");
    expect(blocks.at(-1)).toBe("Летний лагерь");
  });

  it("комментарии по порядку", async () => {
    const t = await createTask({ ...base, title: "С комментариями" });
    await addComment(t.id, "Ксения", "первый");
    await addComment(t.id, "Люба", "второй");
    const list = await listComments(t.id);
    expect(list.map((c) => [c.author, c.text])).toEqual([
      ["Ксения", "первый"],
      ["Люба", "второй"],
    ]);
    expect(list[0].createdTime).toMatch(/Z$/);
  });
});

describe("импорт", () => {
  const md = [
    "| Задача | Статус | Тип | Блок | Кто | Срок | Комментарий |",
    "|---|---|---|---|---|---|---|",
    "| Т20 · Импорт один | Не начато | Сделать | Реклама | Люба | Пн 21.12 | x |",
    "| Без кода из Notion | В работе | Решить | — | Катя | — | |",
  ].join("\n");

  it("первый раз создаёт, второй — ничего не дублирует, правка — обновляет", async () => {
    const rows = parseTasksText(md).rows;
    const plan = await planImport(rows);
    expect(plan.map((p) => p.action)).toEqual(["create", "create"]);
    const first = await applyImport(rows, "Ксения");
    expect(first.created).toBe(2);

    const again = await applyImport(rows, "Ксения");
    expect(again).toMatchObject({ created: 0, updated: 0, same: 2 });

    const changed = parseTasksText(md.replace("Пн 21.12", "Чт 24.12").replace("| В работе |", "| Готово |")).rows;
    const third = await applyImport(changed, "Ксения");
    expect(third).toMatchObject({ created: 0, updated: 2 });
    const all = await listTasks();
    const t20 = all.find((t) => t.code === "Т20")!;
    expect(t20.due).toBe("2026-12-24");
    const noCode = all.find((t) => t.title === "Без кода из Notion")!;
    expect(noCode.code).toBeNull();
    expect(noCode.status).toBe("Готово");
    expect(noCode.doneAt).not.toBeNull();
    expect((await listComments(t20.id)).at(-1)?.text).toBe("импорт обновил: срок → 24.12.2026");
  });
});

describe("цифры и цели", () => {
  it("цель января уже есть после первого запуска", async () => {
    const goals = await listGoals();
    expect(goals[0]).toMatchObject({ from: "2027-01-11", to: "2027-01-31", arrivedGoal: 40, boughtGoal: 10, revenueGoal: 3000, costCeiling: 75 });
  });

  it("неделя: создать и перезаписать", async () => {
    const w = { weekStart: "2026-12-07", leads: 30, booked: 12, arrived: 8, bought: 3, revenue: 900, adSpend: 400, reach: 5000, comment: "" };
    await upsertWeek(w, "Люба");
    await upsertWeek({ ...w, leads: 31, comment: "поправила" }, "Ксения");
    const weeks = await listWeeks();
    expect(weeks).toHaveLength(1);
    expect(weeks[0]).toMatchObject({ weekStart: "2026-12-07", leads: 31, enteredBy: "Ксения", comment: "поправила" });
  });

  it("цели: создать, поправить, удалить", async () => {
    const g = await createGoal({ title: "Февраль", from: "2027-02-01", to: "2027-02-28", arrivedGoal: 50, boughtGoal: null, revenueGoal: null, costCeiling: null });
    const u = await updateGoal(g.id, { ...g, boughtGoal: 12 });
    expect(u.boughtGoal).toBe(12);
    await deleteGoal(g.id);
    expect((await listGoals()).some((x) => x.id === g.id)).toBe(false);
  });
});
