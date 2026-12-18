import { describe, expect, it } from "vitest";
import {
  addDays,
  formatDayShort,
  formatWeekShort,
  formatWeekTitle,
  mondayOf,
  notionDateToLocal,
  sundayOf,
  today,
  weekStartsInRange,
} from "@/lib/dates";
import type { Task } from "@/lib/mapping";
import { buildTeam, groupHot, groupMine, isOverdue, overdueHint, weekProgress } from "@/lib/tasks-view";

const TZ = "Asia/Tbilisi"; // UTC+4

function task(over: Partial<Task>): Task {
  return {
    id: over.id ?? Math.random().toString(36).slice(2),
    url: "",
    code: null,
    title: "Задача",
    fullTitle: "Задача",
    status: "Не начато",
    statusRaw: "Не начато",
    type: "Сделать",
    block: null,
    assignee: "Люба",
    assigneeId: null,
    due: null,
    comment: "",
    lastEdited: "2026-12-18T08:00:00.000Z",
    ...over,
  };
}

describe("сегодня по Тбилиси", () => {
  it("до полуночи по Тбилиси — ещё вчера, после — уже сегодня", () => {
    // 19:59 UTC = 23:59 в Тбилиси
    expect(today(TZ, new Date("2026-12-17T19:59:00Z"))).toBe("2026-12-17");
    // 20:00 UTC = 00:00 в Тбилиси, а в UTC ещё 17-е
    expect(today(TZ, new Date("2026-12-17T20:00:00Z"))).toBe("2026-12-18");
  });
  it("дата Notion без времени не сдвигается", () => {
    expect(notionDateToLocal("2026-12-24", TZ)).toBe("2026-12-24");
  });
  it("дата Notion со временем — в пояс студии", () => {
    expect(notionDateToLocal("2026-12-24T21:00:00.000+00:00", TZ)).toBe("2026-12-25");
    expect(notionDateToLocal("2026-12-24T10:00:00.000+04:00", TZ)).toBe("2026-12-24");
  });
});

describe("форматы", () => {
  it("день недели по-русски", () => {
    expect(formatDayShort("2026-12-24")).toBe("чт 24.12");
    expect(formatDayShort("2026-12-18")).toBe("пт 18.12");
    expect(formatDayShort("2026-12-20")).toBe("вс 20.12");
  });
  it("неделя", () => {
    expect(mondayOf("2026-12-20")).toBe("2026-12-14");
    expect(sundayOf("2026-12-14")).toBe("2026-12-20");
    expect(formatWeekShort("2027-01-11")).toBe("11–17.01");
    expect(formatWeekShort("2026-12-28")).toBe("28.12–03.01");
    expect(formatWeekTitle("2027-01-11")).toBe("11–17.01.2027");
    expect(formatWeekTitle("2026-12-28")).toBe("28.12.2026–03.01.2027");
  });
  it("недели периода", () => {
    expect(weekStartsInRange("2027-01-11", "2027-01-31")).toEqual(["2027-01-11", "2027-01-18", "2027-01-25"]);
    expect(weekStartsInRange("2027-01-13", "2027-01-19")).toEqual(["2027-01-11", "2027-01-18"]);
  });
  it("addDays через границу года", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("просрочено / сегодня / неделя", () => {
  const todayIso = "2026-12-18"; // пятница
  const tasks = [
    task({ id: "past", due: "2026-12-17" }),
    task({ id: "today", due: "2026-12-18" }),
    task({ id: "tomorrow", due: "2026-12-19" }),
    task({ id: "sunday", due: "2026-12-20" }),
    task({ id: "next-week", due: "2026-12-21" }),
    task({ id: "nodue", due: null }),
    task({ id: "decide", due: "2026-12-10", type: "Решить" }),
    task({ id: "review", due: "2026-12-10", status: "Проверить", statusRaw: "Проверить" }),
    task({ id: "done-fresh", due: "2026-12-15", status: "Готово", statusRaw: "Готово", lastEdited: "2026-12-16T10:00:00Z" }),
    task({ id: "done-old", due: "2026-12-01", status: "Готово", statusRaw: "Готово", lastEdited: "2026-12-05T10:00:00Z" }),
  ];
  const g = groupMine(tasks, todayIso, TZ);
  const ids = (list: Task[]) => list.map((t) => t.id);

  it("раскладывает по блокам", () => {
    expect(ids(g.overdue)).toEqual(["past"]);
    expect(ids(g.soon)).toEqual(["today", "tomorrow"]);
    expect(ids(g.week)).toEqual(["sunday"]);
    expect(ids(g.later)).toEqual(["next-week"]);
    expect(ids(g.noDue)).toEqual(["nodue"]);
    expect(ids(g.decisions)).toEqual(["decide"]);
    expect(ids(g.review)).toEqual(["review"]);
    expect(ids(g.doneRecent)).toEqual(["done-fresh"]);
  });

  it("«Проверить» и «Готово» не просрочены", () => {
    expect(isOverdue(tasks[7], todayIso)).toBe(false);
    expect(isOverdue(tasks[0], todayIso)).toBe(true);
  });

  it("полночь: задача со сроком 17.12 становится просроченной ровно в 00:00 по Тбилиси", () => {
    const t = task({ due: "2026-12-17" });
    expect(isOverdue(t, today(TZ, new Date("2026-12-17T19:59:59Z")))).toBe(false);
    expect(isOverdue(t, today(TZ, new Date("2026-12-17T20:00:00Z")))).toBe(true);
  });

  it("внутри блока: по сроку, потом «Решить» выше «Сделать»", () => {
    const list = groupMine(
      [
        task({ id: "b", due: "2026-12-19", type: "Сделать" }),
        task({ id: "a", due: "2026-12-19", type: "Решить", status: "Проверить" }),
        task({ id: "c", due: "2026-12-18" }),
      ],
      todayIso,
    );
    expect(ids(list.soon)).toEqual(["c", "b"]);
  });

  it("счётчик недели", () => {
    const p = weekProgress(
      [
        task({ due: "2026-12-14", status: "Готово" }),
        task({ due: "2026-12-16", status: "Проверить" }),
        task({ due: "2026-12-20" }),
        task({ due: "2026-12-25" }),
      ],
      todayIso,
    );
    expect(p).toEqual({ open: 2, doneThisWeek: 2, totalThisWeek: 3 });
  });

  it("подсказка у просроченной", () => {
    expect(overdueHint(task({ due: "2026-12-17" }), todayIso)).toBe("Срок был вчера. Что мешает?");
    expect(overdueHint(task({ due: "2026-12-15" }), todayIso)).toBe("Срок был 15.12. Что мешает?");
    expect(overdueHint(task({ due: "2026-12-19" }), todayIso)).toBeNull();
  });

  it("«Горит»: сводка и блокеры", () => {
    const h = groupHot(
      [
        task({ id: "o", due: "2026-12-16", assignee: "Люба" }),
        task({ id: "s", due: "2026-12-19", assignee: "Ксения", comment: "Блокирует: Т06, Т07" }),
        task({ id: "d1", type: "Решить", assignee: "Ксения", due: "2026-12-22" }),
        task({ id: "d2", type: "Решить", assignee: "Катя", due: "2026-12-24" }),
        task({ id: "r", status: "Проверить", due: "2026-12-18" }),
      ],
      todayIso,
      ["Катя"],
    );
    expect(h.summary).toEqual({ overdue: 1, soon: 1, decisions: 2, review: 1 });
    expect(h.decisions[0].person).toBe("Катя");
    expect(h.blockers.map((b) => [b.task.id, b.blocks])).toEqual([["s", ["Т06", "Т07"]]]);
  });

  it("«Команда»: больше трёх задач в день — перегруз", () => {
    const day = "2026-12-21";
    const all = [1, 2, 3, 4].map((i) => task({ id: `t${i}`, due: day, assignee: "Люба" }));
    const cols = buildTeam(all, all, ["Люба", "Катя"], todayIso);
    const d = cols[0].days.find((x) => x.date === day);
    expect(d?.overloaded).toBe(true);
    expect(d?.load).toBe(4);
    expect(cols[0].days).toHaveLength(14);
    expect(cols[1].days.every((x) => !x.overloaded)).toBe(true);
  });
});
