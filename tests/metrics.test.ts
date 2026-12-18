import { describe, expect, it } from "vitest";
import { formatInt, formatMoney, formatPercent, safeDiv } from "@/lib/format";
import { conversions, costTrack, metricWarnings, planFact, type WeekMetrics } from "@/lib/metrics";

function week(weekStart: string, v: Partial<WeekMetrics>): WeekMetrics {
  return {
    id: null,
    weekStart,
    title: "",
    leads: null,
    booked: null,
    arrived: null,
    bought: null,
    revenue: null,
    adSpend: null,
    reach: null,
    enteredBy: "",
    comment: "",
    ...v,
  };
}

describe("конверсии", () => {
  it("считает", () => {
    const c = conversions({ leads: 80, booked: 20, arrived: 15, bought: 4, adSpend: 900 });
    expect(c.leadToBooked).toBeCloseTo(0.25);
    expect(c.showRate).toBeCloseTo(0.75);
    expect(c.trialToSub).toBeCloseTo(4 / 15);
    expect(c.costPerArrival).toBeCloseTo(60);
    expect(c.costPerSub).toBeCloseTo(225);
  });
  it("деление на ноль — null, не NaN и не Infinity", () => {
    const c = conversions({ leads: 0, booked: 0, arrived: 0, bought: 0, adSpend: 500 });
    expect(Object.values(c).every((v) => v === null)).toBe(true);
    expect(safeDiv(1, 0)).toBeNull();
    expect(safeDiv(0, 0)).toBeNull();
    expect(safeDiv(null, 5)).toBeNull();
    expect(formatPercent(null)).toBe("—");
    expect(formatMoney(null)).toBe("—");
  });
  it("форматы чисел", () => {
    expect(formatInt(12400)).toBe("12\u00A0400");
    expect(formatMoney(3000)).toBe("3\u00A0000\u00A0₾");
    expect(formatPercent(0.267)).toBe("27%");
  });
  it("предупреждения формы", () => {
    expect(metricWarnings({ booked: 10, arrived: 12, bought: 3 })).toHaveLength(1);
    expect(metricWarnings({ booked: 10, arrived: 8, bought: 9 })).toHaveLength(1);
    expect(metricWarnings({ booked: 10, arrived: 8, bought: 3 })).toHaveLength(0);
  });
});

describe("план-факт", () => {
  const period = { from: "2027-01-11", to: "2027-01-31" }; // три недели
  const weeks = [week("2027-01-11", { arrived: 10, bought: 2, revenue: 600 }), week("2027-01-18", { arrived: 4, bought: 3, revenue: 900 })];

  it("после первой недели: по плану", () => {
    const pf = planFact({ goal: 30, period, weeks, key: "arrived", asOfWeek: "2027-01-11" });
    expect(pf.fact).toBe(10);
    expect(pf.totalWeeks).toBe(3);
    expect(pf.elapsedWeeks).toBe(1);
    expect(pf.remainingWeeks).toBe(2);
    expect(pf.behind).toBe(false);
    expect(pf.neededPerWeek).toBe(10);
  });

  it("после второй недели: отстаём и нужно в неделю", () => {
    const pf = planFact({ goal: 40, period, weeks, key: "arrived", asOfWeek: "2027-01-18" });
    expect(pf.fact).toBe(14);
    expect(pf.points.map((p) => p.value)).toEqual([10, 14]);
    // по темпу нужно 40 × 2/3 ≈ 26,7 → отстаём на 13
    expect(pf.behindBy).toBe(13);
    expect(pf.behind).toBe(true);
    // (40 − 14) ÷ 1 = 26
    expect(pf.neededPerWeek).toBe(26);
    expect(pf.ratio).toBeCloseTo(0.35);
  });

  it("период закончился — «нужно в неделю» нет", () => {
    const pf = planFact({ goal: 10, period, weeks, key: "bought", asOfWeek: "2027-01-25" });
    expect(pf.remainingWeeks).toBe(0);
    expect(pf.neededPerWeek).toBeNull();
    expect(pf.fact).toBe(5);
  });

  it("цели нет", () => {
    const pf = planFact({ goal: null, period, weeks, key: "revenue", asOfWeek: "2027-01-18" });
    expect(pf.ratio).toBeNull();
    expect(pf.neededPerWeek).toBeNull();
    expect(pf.behind).toBe(false);
  });

  it("цена пришедшего: превышение потолка", () => {
    const ws = [week("2027-01-11", { adSpend: 900, arrived: 10 }), week("2027-01-18", { adSpend: 700, arrived: 0 })];
    const c1 = costTrack({ ceiling: 75, period, weeks: ws, asOfWeek: "2027-01-11" });
    expect(c1.value).toBe(90);
    expect(c1.over).toBe(true);
    const c0 = costTrack({ ceiling: 75, period, weeks: [week("2027-01-11", { adSpend: 500, arrived: 0 })], asOfWeek: "2027-01-11" });
    expect(c0.value).toBeNull();
    expect(c0.over).toBe(false);
  });
});
