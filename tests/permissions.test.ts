import { describe, expect, it } from "vitest";
import { cardActions } from "@/components/tasks/actions";
import type { Task } from "@/lib/mapping";
import { canEditFields, canEnterMetrics, canSetStatus, requiresReturnComment } from "@/lib/permissions";
import { isPersonActive, parseTeam } from "@/lib/team";

describe("смена статуса", () => {
  it("member: свои задачи — «В работе» и «Проверить»", () => {
    expect(canSetStatus({ role: "member", isOwn: true, from: "Не начато", to: "Проверить" }).ok).toBe(true);
    expect(canSetStatus({ role: "member", isOwn: true, from: "Не начато", to: "В работе" }).ok).toBe(true);
    expect(canSetStatus({ role: "member", isOwn: true, from: "Проверить", to: "В работе" }).ok).toBe(true);
  });
  it("member не ставит «Готово» и «Не начато»", () => {
    expect(canSetStatus({ role: "member", isOwn: true, from: "Проверить", to: "Готово" }).ok).toBe(false);
    expect(canSetStatus({ role: "member", isOwn: true, from: "В работе", to: "Не начато" }).ok).toBe(false);
  });
  it("member не трогает чужие и закрытые", () => {
    expect(canSetStatus({ role: "member", isOwn: false, from: "Не начато", to: "Проверить" }).ok).toBe(false);
    expect(canSetStatus({ role: "member", isOwn: true, from: "Готово", to: "В работе" }).ok).toBe(false);
  });
  it("admin — любой статус у любой задачи", () => {
    expect(canSetStatus({ role: "admin", isOwn: false, from: "Проверить", to: "Готово" }).ok).toBe(true);
    expect(canSetStatus({ role: "admin", isOwn: false, from: "Готово", to: "Не начато" }).ok).toBe(true);
  });
  it("admin возвращает чужую задачу из проверки только с комментарием", () => {
    expect(requiresReturnComment({ role: "admin", isOwn: false, from: "Проверить", to: "В работе" })).toBe(true);
    expect(requiresReturnComment({ role: "admin", isOwn: true, from: "Проверить", to: "В работе" })).toBe(false);
    expect(requiresReturnComment({ role: "member", isOwn: true, from: "Проверить", to: "В работе" })).toBe(false);
  });
  it("срок и ответственного меняет только admin", () => {
    expect(canEditFields("admin").ok).toBe(true);
    const r = canEditFields("member");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("Срок и ответственного меняют Ксения и Катя");
  });
  it("цифры вносят admin и те, у кого есть право", () => {
    expect(canEnterMetrics({ role: "admin" })).toBe(true);
    expect(canEnterMetrics({ role: "member", canEnterMetrics: true })).toBe(true);
    expect(canEnterMetrics({ role: "member", canEnterMetrics: false })).toBe(false);
  });
});

describe("кнопки на карточке", () => {
  const base: Task = {
    id: "1",
    url: "",
    code: "Т01",
    title: "x",
    fullTitle: "x",
    status: "Не начато",
    statusRaw: "Не начато",
    type: "Сделать",
    block: null,
    assignee: "Люба",
    assigneeId: null,
    due: null,
    comment: "",
    lastEdited: "",
  };
  const luba = { name: "Люба", role: "member" as const, notionName: "Люба", canEnterMetrics: true };
  const ksenia = { name: "Ксения", role: "admin" as const, notionName: "Ксения", canEnterMetrics: true };

  it("member видит «Сделано» и «В работе», но не «Готово»", () => {
    const keys = cardActions(base, luba).map((a) => a.label);
    expect(keys).toEqual(["Сделано", "В работе"]);
  });
  it("admin на задаче в «Проверить» — «Готово» и «Вернуть» с комментарием", () => {
    const a = cardActions({ ...base, status: "Проверить" }, ksenia);
    expect(a.map((x) => x.label)).toEqual(["Готово", "Вернуть"]);
    expect(a[1].needsComment).toBe(true);
  });
  it("member на чужой задаче — без кнопок", () => {
    expect(cardActions({ ...base, assignee: "Катя" }, luba)).toEqual([]);
  });
});

describe("TEAM", () => {
  const raw = JSON.stringify([
    { name: "Ксения", pin: "1234", role: "admin", notionName: "Ксения", canEnterMetrics: true, active: true },
    { name: "Маша", pin: "0042", role: "member", notionName: "Маша", active: true, activeUntil: "2026-12-31" },
    { name: "Оля", pin: "1111", role: "member", active: false },
  ]);
  it("разбирает и проверяет", () => {
    const t = parseTeam(raw);
    expect(t).toHaveLength(3);
    expect(t[2].notionName).toBe("Оля");
    expect(isPersonActive(t[1], "2026-12-31")).toBe(true);
    expect(isPersonActive(t[1], "2027-01-01")).toBe(false);
    expect(isPersonActive(t[2], "2026-12-18")).toBe(false);
  });
  it("понятные ошибки", () => {
    expect(() => parseTeam("")).toThrow(/пустая/);
    expect(() => parseTeam("[{")).toThrow(/не JSON/);
    expect(() => parseTeam(JSON.stringify([{ name: "А", pin: "12" }]))).toThrow(/4 цифр/);
  });
});
