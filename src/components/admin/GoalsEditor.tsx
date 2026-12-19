"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiRequest } from "@/lib/client-api";
import { formatDMY } from "@/lib/dates";
import { formatInt, formatMoney } from "@/lib/format";
import type { Goal } from "@/lib/metrics";

type Draft = {
  title: string;
  from: string;
  to: string;
  arrivedGoal: string;
  boughtGoal: string;
  revenueGoal: string;
  costCeiling: string;
};

const NUM_FIELDS = [
  { key: "arrivedGoal", label: "Пришли на пробное" },
  { key: "boughtGoal", label: "Купили абонемент" },
  { key: "revenueGoal", label: "Выручка с новых, ₾" },
  { key: "costCeiling", label: "Потолок цены пришедшего, ₾" },
] as const;

function toDraft(g: Goal | null): Draft {
  const s = (n: number | null | undefined) => (n == null ? "" : String(n));
  return {
    title: g?.title ?? "",
    from: g?.from ?? "",
    to: g?.to ?? "",
    arrivedGoal: s(g?.arrivedGoal),
    boughtGoal: s(g?.boughtGoal),
    revenueGoal: s(g?.revenueGoal),
    costCeiling: s(g?.costCeiling),
  };
}

function GoalForm({ goal, onDone }: { goal: Goal | null; onDone: () => void }) {
  const router = useRouter();
  const [d, setD] = useState<Draft>(() => toDraft(goal));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof Draft, v: string) => setD((x) => ({ ...x, [k]: v }));

  return (
    <form
      className="card flex flex-col gap-5 p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        setError(null);
        try {
          await apiRequest(goal ? `/api/goals/${goal.id}` : "/api/goals", { method: goal ? "PATCH" : "POST", json: d });
          onDone();
          router.refresh();
        } catch (err) {
          setError(`Не получилось сохранить. ${(err as Error).message}`);
        } finally {
          setSaving(false);
        }
      }}
    >
      <label className="flex flex-col gap-1.5">
        <span className="label-caps">Название периода</span>
        <input className="field" required maxLength={120} value={d.title} placeholder="Январь 2027 (11–31.01)" onChange={(e) => set("title", e.target.value)} />
      </label>
      <div className="grid grid-cols-2 gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="label-caps">С</span>
          <input type="date" className="field mono" required value={d.from} onChange={(e) => set("from", e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label-caps">По</span>
          <input type="date" className="field mono" required value={d.to} onChange={(e) => set("to", e.target.value)} />
        </label>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {NUM_FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-1.5">
            <span className="text-[14px]">{f.label}</span>
            <input className="field mono" inputMode="numeric" value={d[f.key]} onChange={(e) => set(f.key, e.target.value)} />
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="flex gap-2 text-[14px]">
          <span className="dot mt-[7px]" aria-hidden="true" />
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-quiet" onClick={onDone} disabled={saving}>
          Отмена
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Сохраняем…" : "Сохранить"}
        </button>
      </div>
    </form>
  );
}

function GoalRow({ goal, current }: { goal: Goal; current: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (editing) return <GoalForm goal={goal} onDone={() => setEditing(false)} />;
  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="serif flex items-center gap-2 text-[24px] leading-tight font-semibold">
          {current && <span className="dot" aria-label="сейчас" />}
          {goal.title}
        </h2>
        <span className="mono text-[13px] text-ink-soft">
          {formatDMY(goal.from)} – {formatDMY(goal.to)}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-[14px] sm:grid-cols-4">
        <div>
          <dt className="text-ink-soft">Пришли</dt>
          <dd className="mono">{formatInt(goal.arrivedGoal)}</dd>
        </div>
        <div>
          <dt className="text-ink-soft">Купили</dt>
          <dd className="mono">{formatInt(goal.boughtGoal)}</dd>
        </div>
        <div>
          <dt className="text-ink-soft">Выручка</dt>
          <dd className="mono">{formatMoney(goal.revenueGoal)}</dd>
        </div>
        <div>
          <dt className="text-ink-soft">Потолок цены</dt>
          <dd className="mono">{formatMoney(goal.costCeiling)}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2">
        {confirm ? (
          <>
            <span className="self-center text-[14px]">Удалить цель?</span>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                try {
                  await apiRequest(`/api/goals/${goal.id}`, { method: "DELETE" });
                  router.refresh();
                } catch (e) {
                  setError(`Не получилось удалить. ${(e as Error).message}`);
                }
              }}
            >
              Да, удалить
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setConfirm(false)}>
              Отмена
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn" onClick={() => setEditing(true)}>
              Править
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setConfirm(true)}>
              Удалить
            </button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="flex gap-2 text-[14px]">
          <span className="dot mt-[7px]" aria-hidden="true" />
          {error}
        </p>
      )}
    </li>
  );
}

export function GoalsEditor({ goals, today }: { goals: Goal[]; today: string }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      {adding ? (
        <GoalForm goal={null} onDone={() => setAdding(false)} />
      ) : (
        <button type="button" className="btn btn-primary self-start" onClick={() => setAdding(true)}>
          + Цель
        </button>
      )}
      {goals.length === 0 ? (
        <p className="text-ink-soft">Целей пока нет</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line border-y border-line">
          {[...goals].reverse().map((g) => (
            <GoalRow key={g.id} goal={g} current={g.from <= today && today <= g.to} />
          ))}
        </ul>
      )}
    </div>
  );
}
