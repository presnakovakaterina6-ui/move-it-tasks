"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiRequest } from "@/lib/client-api";
import { formatWeekShort } from "@/lib/dates";
import { metricWarnings, type WeekMetrics } from "@/lib/metrics";

const FIELDS = [
  { key: "leads", label: "Заявки в Direct" },
  { key: "booked", label: "Записи на пробное" },
  { key: "arrived", label: "Пришли на пробное" },
  { key: "bought", label: "Купили абонемент" },
  { key: "revenue", label: "Выручка с новых, ₾" },
  { key: "adSpend", label: "Расход на рекламу, ₾" },
] as const;

type Key = (typeof FIELDS)[number]["key"] | "reach";

function toNum(v: string): number | null {
  const t = v.replace(/\s/g, "");
  if (t === "") return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 0 ? n : NaN;
}

export function MetricsForm({
  weekStart,
  initial,
  buttonLabel = "Внести цифры за прошлую неделю",
  quiet = false,
}: {
  weekStart: string;
  initial: WeekMetrics | null;
  buttonLabel?: string;
  quiet?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<Key, string>>(() => {
    const v = {} as Record<Key, string>;
    for (const f of FIELDS) v[f.key] = initial?.[f.key] != null ? String(initial[f.key]) : "";
    v.reach = initial?.reach != null ? String(initial.reach) : "";
    return v;
  });
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nums = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, toNum(v)])) as Record<Key, number | null>;
  const invalid = Object.values(nums).some((n) => n != null && Number.isNaN(n));
  const warnings = invalid ? [] : metricWarnings({ booked: nums.booked, arrived: nums.arrived, bought: nums.bought });
  const filled = FIELDS.filter((f) => nums[f.key] != null).length;

  if (!open) {
    return (
      <button type="button" className={`btn ${quiet ? "btn-quiet" : "btn-primary"} self-start`} onClick={() => setOpen(true)}>
        {buttonLabel}
      </button>
    );
  }

  return (
    <form
      className="card flex flex-col gap-5 p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (invalid) return;
        setSaving(true);
        setError(null);
        try {
          await apiRequest(`/api/metrics/week`, { method: "PUT", json: { weekStart, ...nums, comment } });
          setOpen(false);
          router.refresh();
        } catch (err) {
          setError(`Не получилось сохранить. ${(err as Error).message.replace(/\.$/, "")}. Цифры остались в форме — нажми «Сохранить» ещё раз`);
        } finally {
          setSaving(false);
        }
      }}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="serif text-[26px] leading-tight font-semibold">Цифры за {formatWeekShort(weekStart)}</h2>
        <span className="mono text-[12px] text-ink-soft">[{String(filled).padStart(2, "0")} / 06]</span>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-1.5">
            <span className="text-[14px]">{f.label}</span>
            <input
              className="field mono"
              inputMode="numeric"
              pattern="[0-9 ]*"
              autoComplete="off"
              value={values[f.key]}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              aria-invalid={Number.isNaN(nums[f.key] as number)}
            />
          </label>
        ))}
        <label className="flex flex-col gap-1.5">
          <span className="text-[14px] text-ink-soft">Охваты — необязательно</span>
          <input
            className="field mono"
            inputMode="numeric"
            pattern="[0-9 ]*"
            autoComplete="off"
            value={values.reach}
            onChange={(e) => setValues((v) => ({ ...v, reach: e.target.value }))}
          />
        </label>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-[14px] text-ink-soft">Комментарий</span>
        <textarea className="field min-h-20" maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} />
      </label>
      {invalid && <p className="text-[14px]">Нужны целые числа без минуса — например, 12 или 3 000.</p>}
      {warnings.map((w) => (
        <p key={w} className="flex gap-2 text-[14px]">
          <span className="dot mt-[7px]" aria-hidden="true" />
          {w}
        </p>
      ))}
      {error && (
        <p role="alert" className="flex gap-2 text-[14px]">
          <span className="dot mt-[7px]" aria-hidden="true" />
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={saving || invalid}>
          {saving ? "Сохраняем…" : "Сохранить"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>
          Отмена
        </button>
      </div>
    </form>
  );
}
