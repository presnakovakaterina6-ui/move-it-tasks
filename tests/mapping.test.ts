import { describe, expect, it } from "vitest";
import {
  assigneeValue,
  pageToTask,
  parseBlockers,
  parseCommentAuthor,
  splitCode,
  toRichText,
  type PageLike,
} from "@/lib/mapping";

function page(who: PageLike["properties"][string], extra: Partial<PageLike["properties"]> = {}): PageLike {
  return {
    id: "1f0c2a3b-0000-4000-8000-000000000001",
    url: "https://www.notion.so/x",
    last_edited_time: "2026-12-18T08:00:00.000Z",
    properties: {
      Задача: { type: "title", title: [{ plain_text: "Т06 · Довести тексты закрепа" }] },
      Статус: { type: "status", status: { name: "В работе" } },
      Тип: { type: "select", select: { name: "Сделать" } },
      Блок: { type: "select", select: { name: "Закреп и актуальное" } },
      Кто: who,
      Срок: { type: "date", date: { start: "2026-12-24" } },
      Комментарий: { type: "rich_text", rich_text: [{ plain_text: "Вход: Т01, Т02\n" }, { plain_text: "Блокирует: Т07" }] },
      ...extra,
    } as PageLike["properties"],
  };
}

describe("pageToTask", () => {
  it("«Кто» как select", () => {
    const t = pageToTask(page({ type: "select", select: { name: "Ксения" } }));
    expect(t.assignee).toBe("Ксения");
    expect(t.assigneeId).toBeNull();
    expect(t.code).toBe("Т06");
    expect(t.title).toBe("Довести тексты закрепа");
    expect(t.status).toBe("В работе");
    expect(t.type).toBe("Сделать");
    expect(t.block).toBe("Закреп и актуальное");
    expect(t.due).toBe("2026-12-24");
    expect(t.comment).toBe("Вход: Т01, Т02\nБлокирует: Т07");
  });

  it("«Кто» как multi_select — берём первого", () => {
    const t = pageToTask(page({ type: "multi_select", multi_select: [{ name: "Люба" }, { name: "Маша" }] }));
    expect(t.assignee).toBe("Люба");
  });

  it("«Кто» как people — имя и id пользователя Notion", () => {
    const t = pageToTask(page({ type: "people", people: [{ id: "u-1", name: "Катя", object: "user" }] }));
    expect(t.assignee).toBe("Катя");
    expect(t.assigneeId).toBe("u-1");
  });

  it("пустой «Кто» и пустой срок", () => {
    const t = pageToTask(page({ type: "select", select: null }, { Срок: { type: "date", date: null } }));
    expect(t.assignee).toBeNull();
    expect(t.due).toBeNull();
  });

  it("неизвестный статус не ломает задачу", () => {
    const t = pageToTask(page({ type: "select", select: { name: "Люба" } }, { Статус: { type: "status", status: { name: "Отложено" } } }));
    expect(t.status).toBeNull();
    expect(t.statusRaw).toBe("Отложено");
  });

  it("срок со временем переводится в дату по Тбилиси", () => {
    const t = pageToTask(
      page({ type: "select", select: { name: "Люба" } }, { Срок: { type: "date", date: { start: "2026-12-24T22:30:00.000Z" } } }),
    );
    expect(t.due).toBe("2026-12-25");
  });
});

describe("splitCode", () => {
  it("выделяет кириллическую Т", () => {
    expect(splitCode("Т08 · Решить: цель на 11–31.01")).toEqual({ code: "Т08", title: "Решить: цель на 11–31.01" });
  });
  it("латинская T — не код", () => {
    expect(splitCode("T08 · Название").code).toBeNull();
  });
  it("без кода", () => {
    expect(splitCode("Просто задача")).toEqual({ code: null, title: "Просто задача" });
  });
  it("пробелы вокруг точки", () => {
    expect(splitCode("Т12·Название")).toEqual({ code: "Т12", title: "Название" });
  });
});

describe("parseBlockers", () => {
  it("коды после «Блокирует:»", () => {
    expect(parseBlockers("Готово: таблица у Ксении. Блокирует: Т06, Т07, Т13")).toEqual(["Т06", "Т07", "Т13"]);
  });
  it("нет — пустой список", () => {
    expect(parseBlockers("Вход: Т01")).toEqual([]);
  });
});

describe("комментарии от дашборда", () => {
  const names = ["Ксения", "Люба", "Катя"];
  it("разбирает автора", () => {
    expect(parseCommentAuthor("Люба: таблица у Ксении в Telegram", names)).toEqual({ author: "Люба", body: "таблица у Ксении в Telegram" });
  });
  it("не считает «Готово:» автором", () => {
    expect(parseCommentAuthor("Готово: таблица", names)).toBeNull();
  });
  it("многострочный текст", () => {
    expect(parseCommentAuthor("Ксения: срок 24.12 → 28.12\nпотому что праздники", names)?.body).toBe("срок 24.12 → 28.12\nпотому что праздники");
  });
});

describe("запись значений", () => {
  it("assignee по типу свойства", () => {
    expect(assigneeValue("select", "Катя", null)).toEqual({ select: { name: "Катя" } });
    expect(assigneeValue("multi_select", "Катя", null)).toEqual({ multi_select: [{ name: "Катя" }] });
    expect(assigneeValue("people", "Катя", "u-1")).toEqual({ people: [{ id: "u-1" }] });
    expect(() => assigneeValue("people", "Катя", null)).toThrow();
  });
  it("длинный текст делится на куски по 2000", () => {
    const chunks = toRichText("а".repeat(4100));
    expect(chunks).toHaveLength(3);
    expect(chunks[0].text.content).toHaveLength(2000);
    expect(chunks[2].text.content).toHaveLength(100);
  });
});
