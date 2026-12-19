"use client";

import Link from "next/link";
import { useState } from "react";
import { apiRequest } from "@/lib/client-api";
import { plural } from "@/lib/format";
import type { ImportProblem } from "@/lib/import-parser";

interface PlanItem {
  line: number;
  action: "create" | "update" | "same";
  code: string | null;
  title: string;
  changes: string[];
}

interface Preview {
  format: "markdown" | "csv";
  errors: ImportProblem[];
  warnings: ImportProblem[];
  plan: PlanItem[];
}

interface Done extends Preview {
  created: number;
  updated: number;
  same: number;
}

const ACTION_RU: Record<PlanItem["action"], string> = { create: "новая", update: "обновится", same: "без изменений" };

function Problems({ title, items }: { title: string; items: ImportProblem[] }) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="label-caps">{title}</h2>
      <ul className="flex flex-col gap-1.5 text-[14px]">
        {items.map((p, i) => (
          <li key={i} className="flex gap-2">
            <span className="mono shrink-0 text-ink-soft">стр. {p.line}</span>
            <span>
              {p.reason}
              <span className="block truncate text-[12px] text-ink-soft">{p.text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ImportTasks() {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = async (body: string) => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setPreview(await apiRequest<Preview>("/api/import", { method: "POST", json: { text: body, dryRun: true } }));
    } catch (e) {
      setPreview(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await apiRequest<Done>("/api/import", { method: "POST", json: { text, dryRun: false } });
      setDone(r);
      setPreview(null);
    } catch (e) {
      setError(`Не получилось импортировать. ${(e as Error).message}. Можно нажать ещё раз — дублей не будет`);
    } finally {
      setBusy(false);
    }
  };

  const toWrite = preview ? preview.plan.filter((p) => p.action !== "same").length : 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <label className="btn self-start">
          <input
            type="file"
            accept=".csv,.md,.markdown,.txt,text/csv,text/markdown,text/plain"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const body = await f.text();
              setFileName(f.name);
              setText(body);
              await check(body);
              e.target.value = "";
            }}
          />
          Выбрать файл…
        </label>
        {fileName && <p className="mono text-[13px] text-ink-soft">{fileName}</p>}
        <label className="flex flex-col gap-1.5">
          <span className="label-caps">или вставьте таблицу</span>
          <textarea
            className="field mono min-h-40 resize-y text-[13px]"
            value={text}
            placeholder={"| Задача | Статус | Тип | Блок | Кто | Срок | Комментарий |\n|---|---|---|---|---|---|---|\n| Т01 · Прислать список групп | Не начато | Сделать | Цифры и цели | Люба | Пн 21.12 | |"}
            onChange={(e) => {
              setText(e.target.value);
              setFileName(null);
              setPreview(null);
              setDone(null);
            }}
          />
        </label>
        <button type="button" className="btn self-start" disabled={busy || !text.trim()} onClick={() => void check(text)}>
          {busy && !preview ? "Проверяем…" : "Проверить"}
        </button>
      </div>

      {error && (
        <p role="alert" className="flex gap-2 text-[14px]">
          <span className="dot mt-[7px]" aria-hidden="true" />
          {error}
        </p>
      )}

      {done && (
        <section className="card flex flex-col gap-3 p-5" role="status">
          <h2 className="serif text-[28px] leading-tight font-semibold">Готово</h2>
          <p className="text-[15px]">
            Создано {done.created}, обновлено {done.updated}, без изменений {done.same}.
            {done.errors.length > 0 && ` Пропущено строк с ошибками: ${done.errors.length}.`}
          </p>
          <Link href="/team" className="btn btn-primary self-start">
            Открыть «Команду»
          </Link>
        </section>
      )}

      {preview && (
        <div className="flex flex-col gap-6">
          <p className="mono text-[13px] text-ink-soft">
            {preview.format === "csv" ? "CSV" : "markdown"} · строк задач {preview.plan.length} · новых{" "}
            {preview.plan.filter((p) => p.action === "create").length} · обновится{" "}
            {preview.plan.filter((p) => p.action === "update").length} · ошибок {preview.errors.length}
          </p>
          <Problems title="Не разобрались — эти строки пропустим" items={preview.errors} />
          <Problems title="Обратите внимание" items={preview.warnings} />
          {preview.plan.length > 0 && (
            <ul className="flex flex-col divide-y divide-line border-y border-line">
              {preview.plan.map((p) => (
                <li key={p.line} className="flex flex-col gap-0.5 py-2.5">
                  <span className="flex items-baseline gap-2">
                    <span className={`mono w-28 shrink-0 text-[12px] ${p.action === "same" ? "text-ink-soft" : ""}`}>{ACTION_RU[p.action]}</span>
                    <span className="text-[15px]">
                      {p.code && <span className="mono text-[13px] text-ink-soft">{p.code} · </span>}
                      {p.title}
                    </span>
                  </span>
                  {p.changes.length > 0 && <span className="pl-30 text-[13px] text-ink-soft">{p.changes.join(" · ")}</span>}
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="btn btn-primary self-start" disabled={busy || toWrite === 0} onClick={() => void apply()}>
            {busy ? "Импортируем…" : toWrite === 0 ? "Всё уже в базе" : `Импортировать ${toWrite} ${plural(toWrite, "задачу", "задачи", "задач")}`}
          </button>
        </div>
      )}
    </div>
  );
}
