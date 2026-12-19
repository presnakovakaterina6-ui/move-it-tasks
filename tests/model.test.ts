import { describe, expect, it } from "vitest";
import { isTaskStatus, isTaskType, nextCode, normalizeCode, parseBlockers, splitCode } from "@/lib/model";

describe("код задачи", () => {
  it("отделяет код от названия", () => {
    expect(splitCode("Т06 · Довести тексты закрепа")).toEqual({ code: "Т06", title: "Довести тексты закрепа" });
    expect(splitCode("Без кода")).toEqual({ code: null, title: "Без кода" });
  });
  it("приводит ввод к виду «Т06»", () => {
    expect(normalizeCode("t6")).toBe("Т06");
    expect(normalizeCode("T14")).toBe("Т14");
    expect(normalizeCode(" т 3 ")).toBe("Т03");
    expect(normalizeCode("Т120")).toBe("Т120");
    expect(normalizeCode("")).toBeNull();
    expect(normalizeCode(null)).toBeNull();
    expect(normalizeCode("Задача")).toBeUndefined();
  });
  it("следующий свободный код", () => {
    expect(nextCode([])).toBe("Т01");
    expect(nextCode(["Т01", "Т13", null, "Т09"])).toBe("Т14");
    expect(nextCode(["Т99"])).toBe("Т100");
  });
});

describe("значения", () => {
  it("статусы и типы", () => {
    expect(isTaskStatus("Проверить")).toBe(true);
    expect(isTaskStatus("Отложено")).toBe(false);
    expect(isTaskType("Решить")).toBe(true);
    expect(isTaskType("Подумать")).toBe(false);
  });
  it("блокеры из описания", () => {
    expect(parseBlockers("Вход: Т01, Т02\nБлокирует: Т07, Т13")).toEqual(["Т07", "Т13"]);
    expect(parseBlockers("Ничего")).toEqual([]);
  });
});
