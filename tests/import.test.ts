import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultYearForMonth, matchPerson, parseCsv, parseDue, parseTasksMarkdown, parseTasksText } from "@/lib/import-parser";

describe("срок из таблицы", () => {
  it("«Пн 21.12» — декабрь 2026", () => {
    expect(parseDue("Пн 21.12")).toEqual({ date: "2026-12-21" });
  });
  it("январь и февраль — 2027", () => {
    expect(defaultYearForMonth(1)).toBe(2027);
    expect(parseDue("Пн 11.01").date).toBe("2027-01-11");
    expect(parseDue("Пн 01.02").date).toBe("2027-02-01");
  });
  it("--year перекрывает год", () => {
    expect(parseDue("21.12", 2025).date).toBe("2025-12-21");
  });
  it("день недели не совпал — предупреждение, но дата есть", () => {
    const r = parseDue("Вт 21.12");
    expect(r.date).toBe("2026-12-21");
    expect(r.warning).toMatch(/пн/);
  });
  it("мусор — ошибка", () => {
    expect(parseDue("завтра").error).toBeTruthy();
    expect(parseDue("31.02").error).toBeTruthy();
    expect(parseDue("—")).toEqual({ date: null });
  });
});

describe("таблица задач", () => {
  it("пример из репозитория разбирается целиком", () => {
    const md = readFileSync(new URL("../examples/tasks-january-2027.md", import.meta.url), "utf8");
    const r = parseTasksMarkdown(md);
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(3);
    const [t01, t08, t06] = r.rows;
    expect(t01).toMatchObject({ code: "Т01", status: "Не начато", type: "Сделать", block: "Цифры и цели", assignee: "Люба", due: "2026-12-21" });
    expect(t01.description).toBe("Готово: таблица у Ксении. Блокирует: Т06, Т07, Т13");
    expect(t08).toMatchObject({ code: "Т08", type: "Решить", assignee: "Катя", due: "2026-12-24" });
    expect(t06).toMatchObject({ code: "Т06", status: "В работе", assignee: "Ксения" });
  });

  it("неразобранные строки — в список ошибок, остальные проходят", () => {
    const md = [
      "| Задача | Статус | Тип | Блок | Кто | Срок | Комментарий |",
      "|---|---|---|---|---|---|---|",
      "| Т01 · Хорошая | Не начато | Сделать | Цены | Люба | Пн 21.12 | ок |",
      "| Т02 · Плохой статус | Отложено | Сделать | Цены | Люба | Пн 21.12 | |",
      "| Т03 · Мало колонок | Не начато |",
      "| Т04 · Плохой срок | Не начато | Сделать | Цены | Люба | когда-нибудь | |",
      "| Т05 · Без срока | В работе | Решить | — | Катя | — | |",
    ].join("\n");
    const r = parseTasksMarkdown(md);
    expect(r.rows.map((x) => x.code)).toEqual(["Т01", "Т05"]);
    expect(r.errors.map((e) => e.line)).toEqual([4, 5, 6]);
    expect(r.rows[1]).toMatchObject({ block: null, due: null, description: "" });
  });

  it("черта внутри ячейки через \\|", () => {
    const r = parseTasksMarkdown("| Т09 · A \\| B | Не начато | Сделать | Цены | Люба | 21.12 | x \\| y |");
    expect(r.rows[0].fullTitle).toBe("Т09 · A | B");
    expect(r.rows[0].description).toBe("x | y");
  });
});

describe("выгрузка из Notion (CSV)", () => {
  const team = ["Ксения", "Катя", "Люба", "Маша"];

  it("заголовки на английском, даты Notion, кавычки и переносы", () => {
    const csv = [
      "\uFEFFName,Status,Тип,Блок,Кто,Срок,Комментарий",
      'Т01 · Прислать список групп,Not started,Сделать,Цифры и цели,Люба Иванова,"December 21, 2026","Готово: таблица.\nБлокирует: Т06, ""срочно"""',
      "Т08 · Решить бюджет,In progress,Решить,Цифры и цели,Катя,24 декабря 2026 г.,",
      "Т09 · Без срока,Done,,,,,",
    ].join("\r\n");
    const r = parseTasksText(csv, { team });
    expect(r.format).toBe("csv");
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(3);
    expect(r.rows[0]).toMatchObject({
      code: "Т01",
      title: "Прислать список групп",
      status: "Не начато",
      assignee: "Люба",
      due: "2026-12-21",
      description: 'Готово: таблица.\nБлокирует: Т06, "срочно"',
    });
    expect(r.rows[1]).toMatchObject({ status: "В работе", type: "Решить", assignee: "Катя", due: "2026-12-24" });
    expect(r.rows[2]).toMatchObject({ status: "Готово", type: "Сделать", assignee: null, due: null, block: null });
  });

  it("человек не из команды — предупреждение, задача без ответственного", () => {
    const r = parseTasksText("Задача;Кто\nТ02 · Что-то;Петя", { team });
    expect(r.rows[0].assignee).toBeNull();
    expect(r.warnings[0].reason).toMatch(/Петя/);
  });

  it("без колонки с задачей — понятная ошибка", () => {
    const r = parseTasksText("foo,bar\n1,2");
    expect(r.rows).toEqual([]);
    expect(r.errors[0].reason).toMatch(/Задача/);
  });

  it("форматы дат", () => {
    expect(parseDue("2026/12/21").date).toBe("2026-12-21");
    expect(parseDue("2026-12-21T10:00:00.000+04:00").date).toBe("2026-12-21");
    expect(parseDue("Dec 21, 2026").date).toBe("2026-12-21");
    expect(parseDue("December 21, 2026 10:00 AM").date).toBe("2026-12-21");
    expect(parseDue("December 21, 2026 → December 23, 2026").date).toBe("2026-12-23");
    expect(parseDue("@January 11, 2027").date).toBe("2027-01-11");
    expect(parseDue("11 января").date).toBe("2027-01-11");
    expect(parseDue("21.12.2026").date).toBe("2026-12-21");
  });
});

describe("сопоставление людей", () => {
  it("по полному имени, по первому слову, первый из нескольких", () => {
    const team = ["Ксения", "Катя", "Люба"];
    expect(matchPerson("катя", team).name).toBe("Катя");
    expect(matchPerson("Ксения Петрова", team).name).toBe("Ксения");
    expect(matchPerson("Люба, Катя", team).name).toBe("Люба");
    expect(matchPerson("—", team).name).toBeNull();
  });
});

describe("CSV", () => {
  it("точка с запятой и пустые строки", () => {
    expect(parseCsv('a;b\n\n"x;y";2\n').map((r) => r.cells)).toEqual([
      ["a", "b"],
      ["x;y", "2"],
    ]);
  });
});
