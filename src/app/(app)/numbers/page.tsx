import Link from "next/link";
import { FunnelArc } from "@/components/numbers/FunnelArc";
import { MetricsForm } from "@/components/numbers/MetricsForm";
import { PlanFactRuler, planNote } from "@/components/numbers/PlanFactRuler";
import { addDays, formatDM, formatWeekShort, isIsoDate, mondayOf } from "@/lib/dates";
import { formatInt, formatMoney, formatPercent } from "@/lib/format";
import { conversions, costTrack, FORMULAS, goalForWeek, isWeekComplete, planFact } from "@/lib/metrics";
import { canEnterMetrics } from "@/lib/permissions";
import { requirePerson } from "@/server/auth";
import { todayLocal } from "@/server/config";
import { listGoals, listWeeks } from "@/server/metrics";

function Formula({ children }: { children: React.ReactNode }) {
  return <span className="mono text-[12px] text-ink-soft">{children}</span>;
}

export default async function NumbersPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const person = await requirePerson();
  const { week: weekParam } = await searchParams;
  const today = todayLocal();
  const lastWeek = addDays(mondayOf(today), -7);
  const week = weekParam && isIsoDate(weekParam) && mondayOf(weekParam) === weekParam && weekParam <= lastWeek ? weekParam : lastWeek;
  const weekEnd = addDays(week, 6);

  const [weeks, goals] = await Promise.all([listWeeks(), listGoals()]);
  const data = weeks.find((w) => w.weekStart === week) ?? null;
  const lastWeekData = weeks.find((w) => w.weekStart === lastWeek) ?? null;
  const conv = conversions({
    leads: data?.leads ?? null,
    booked: data?.booked ?? null,
    arrived: data?.arrived ?? null,
    bought: data?.bought ?? null,
    adSpend: data?.adSpend ?? null,
  });
  const goal = goalForWeek(goals, week, weekEnd);
  const isAdmin = person.role === "admin";
  // Люба вносит прошлую неделю; Ксения и Катя могут исправить любую прошедшую — ту, что открыта на экране.
  const formWeek = isAdmin ? week : lastWeek;
  const formData = isAdmin ? data : lastWeekData;
  const formComplete = isWeekComplete(formData);
  const showForm = canEnterMetrics(person) && (isAdmin || !formComplete);
  const formLabel = formComplete
    ? `Исправить цифры за ${formatWeekShort(formWeek)}`
    : formWeek === lastWeek
      ? "Внести цифры за прошлую неделю"
      : `Внести цифры за ${formatWeekShort(formWeek)}`;
  const prev = addDays(week, -7);
  const next = addDays(week, 7);
  const hasNext = next <= lastWeek;

  const period = goal ? { from: goal.from, to: goal.to } : null;
  const rulers = goal && period
    ? [
        { id: "arrived", label: "Пришли на пробное", pf: planFact({ goal: goal.arrivedGoal, period, weeks, key: "arrived", asOfWeek: week }), money: false },
        { id: "bought", label: "Купили абонемент", pf: planFact({ goal: goal.boughtGoal, period, weeks, key: "bought", asOfWeek: week }), money: false },
        { id: "revenue", label: "Выручка с новых", pf: planFact({ goal: goal.revenueGoal, period, weeks, key: "revenue", asOfWeek: week }), money: true },
      ]
    : [];
  const cost = goal && period ? costTrack({ ceiling: goal.costCeiling, period, weeks, asOfWeek: week }) : null;

  return (
    <div className="flex flex-col gap-10 pt-6 pb-8 lg:pt-10">
      <header className="flex flex-col gap-4">
        <h1 className="serif text-[46px] leading-none font-medium lg:text-[80px]">цифры</h1>
        <nav aria-label="Неделя" className="flex items-center gap-2">
          <Link href={`/numbers?week=${prev}`} className="btn btn-quiet mono text-[18px]" aria-label="Предыдущая неделя">
            ‹
          </Link>
          <span className="serif text-[24px] leading-none">Неделя {formatWeekShort(week)}</span>
          {hasNext ? (
            <Link href={`/numbers?week=${next}`} className="btn btn-quiet mono text-[18px]" aria-label="Следующая неделя">
              ›
            </Link>
          ) : (
            <span className="btn btn-quiet mono pointer-events-none text-[18px] opacity-30" aria-hidden="true">
              ›
            </span>
          )}
        </nav>
        {data?.enteredBy && <p className="mono text-[12px] text-ink-soft">внесено: {data.enteredBy}</p>}
        {showForm && <MetricsForm key={formWeek} weekStart={formWeek} initial={formData} buttonLabel={formLabel} quiet={formComplete} />}
      </header>

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16">
        <section className="flex flex-col gap-6">
          <h2 className="label-caps border-b border-line pb-3 text-ink">Воронка недели</h2>
          {data ? (
            <>
              <FunnelArc leads={data.leads} booked={data.booked} arrived={data.arrived} bought={data.bought} />
              <dl className="flex flex-col divide-y divide-line border-y border-line">
                {[
                  { label: "Заявка → запись", value: formatPercent(conv.leadToBooked), formula: FORMULAS.leadToBooked },
                  { label: "Доходимость", value: formatPercent(conv.showRate), formula: FORMULAS.showRate },
                  { label: "Пробное → абонемент", value: formatPercent(conv.trialToSub), formula: FORMULAS.trialToSub },
                  { label: "Цена пришедшего", value: formatMoney(conv.costPerArrival), formula: FORMULAS.costPerArrival },
                ].map((r) => (
                  <div key={r.label} className="flex items-baseline justify-between gap-3 py-2.5">
                    <dt className="flex flex-col">
                      <span className="text-[15px]">{r.label}</span>
                      <Formula>{r.formula}</Formula>
                    </dt>
                    <dd className="mono text-[15px]">{r.value}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <p className="serif text-[28px]">( )</p>
              <p className="text-ink-soft">Цифры за {formatWeekShort(week)} ещё не внесены</p>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-6">
          <h2 className="label-caps flex items-baseline justify-between border-b border-line pb-3 text-ink">
            <span>План-факт периода</span>
            {goal && <span className="mono text-[12px] tracking-normal normal-case text-ink-soft">{goal.title || `${formatDM(goal.from)}–${formatDM(goal.to)}`}</span>}
          </h2>
          {!goal ? (
            <p className="text-ink-soft">
              На эту неделю нет цели.{" "}
              {isAdmin ? (
                <Link href="/goals" className="underline underline-offset-4">
                  Добавить цель месяца
                </Link>
              ) : (
                "Цели задают Ксения и Катя."
              )}
            </p>
          ) : (
            <div className="flex flex-col gap-8">
              {rulers.map((r) => (
                <PlanFactRuler
                  key={r.id}
                  id={r.id}
                  label={r.label}
                  target={r.pf.goal}
                  value={r.pf.fact}
                  points={r.pf.points}
                  money={r.money}
                  alert={r.pf.behind}
                  note={planNote({ behindBy: r.pf.behindBy, neededPerWeek: r.pf.neededPerWeek, periodEnd: goal.to, fact: r.pf.fact, goal: r.pf.goal, money: r.money })}
                />
              ))}
              {cost && (
                <PlanFactRuler
                  id="cost"
                  label="Цена пришедшего"
                  target={cost.ceiling}
                  value={cost.value}
                  points={cost.points}
                  money
                  inverse
                  alert={cost.over}
                  note={
                    cost.value == null
                      ? "Пока не считается: нет пришедших"
                      : cost.ceiling == null
                        ? "Потолок не задан"
                        : cost.over
                          ? `Выше потолка на ${formatMoney(cost.value - cost.ceiling)}. ${FORMULAS.costPerArrival}`
                          : `В пределах потолка. ${FORMULAS.costPerArrival}`
                  }
                />
              )}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="label-caps border-b border-line pb-3 text-ink">Деньги недели</h2>
          <dl className="flex flex-col divide-y divide-line border-b border-line">
            {[
              { label: "Расход на рекламу", value: formatMoney(data?.adSpend), formula: "факт недели" },
              { label: "Выручка с новых", value: formatMoney(data?.revenue), formula: "факт недели" },
              { label: "Цена абонемента", value: formatMoney(conv.costPerSub), formula: FORMULAS.costPerSub },
            ].map((r) => (
              <div key={r.label} className="flex items-baseline justify-between gap-3 py-2.5">
                <dt className="flex flex-col">
                  <span className="text-[15px]">{r.label}</span>
                  <Formula>{r.formula}</Formula>
                </dt>
                <dd className="mono text-[15px]">{r.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <footer className="flex flex-col gap-1 border-t border-line pt-4 text-[13px] text-ink-soft">
        <p className="mono">Охваты: {formatInt(data?.reach)} — справочно</p>
        {data?.comment && <p className="whitespace-pre-line">{data.comment}</p>}
      </footer>
    </div>
  );
}
