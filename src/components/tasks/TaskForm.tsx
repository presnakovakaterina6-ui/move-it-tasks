"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { formatDayShort } from "@/lib/dates";
import { DESCRIPTION_MAX, TASK_TYPE, TITLE_MAX, type Task, type TaskType } from "@/lib/model";
import { useTaskStore, type TaskDraft } from "./store";

function draftFrom(task: Task | null, viewerName: string): TaskDraft {
  return {
    code: task?.code ?? "",
    title: task?.title ?? "",
    type: task?.type ?? TASK_TYPE.doIt,
    block: task?.block ?? "",
    assignee: task ? (task.assignee ?? "") : viewerName,
    due: task?.due ?? "",
    description: task?.description ?? "",
  };
}

/**
 * Форма задачи: создание (task = null) и правка. Только для Ксении и Кати.
 * При правке срок и ответственный меняются тоже здесь — история пишется в комментарии.
 */
export function TaskForm({ task, onDone, onCancel }: { task: Task | null; onDone: (task: Task) => void; onCancel: () => void }) {
  const { team, viewer, blocks, saveTask } = useTaskStore();
  const [draft, setDraft] = useState<TaskDraft>(() => draftFrom(task, viewer.name));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const uid = useId();

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const set = useCallback(<K extends keyof TaskDraft>(key: K, value: TaskDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
  }, []);

  const people = team.map((p) => p.name);
  if (draft.assignee && !people.includes(draft.assignee)) people.push(draft.assignee);

  const submit = async () => {
    if (!draft.title.trim()) {
      setError("Напишите название задачи");
      titleRef.current?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await saveTask(task?.id ?? null, draft);
      onDone(saved);
    } catch (e) {
      setError(`${(e as Error).message.replace(/\.$/, "")}. Введённое осталось в форме`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-5"
      aria-label={task ? "Правка задачи" : "Новая задача"}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onCancel();
        }
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          void submit();
        }
      }}
    >
      <label className="flex flex-col gap-1.5">
        <span className="label-caps">Задача</span>
        <textarea
          ref={titleRef}
          className="field serif min-h-20 resize-y text-[22px] leading-tight"
          maxLength={TITLE_MAX}
          required
          value={draft.title}
          placeholder="Что сделать — одной фразой"
          onChange={(e) => set("title", e.target.value.replace(/\n/g, " "))}
        />
      </label>

      <div className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="label-caps">Код</span>
          <input
            className="field mono"
            value={draft.code}
            maxLength={6}
            placeholder={task ? "без кода" : "сам"}
            onChange={(e) => set("code", e.target.value)}
            aria-describedby={`${uid}-code`}
          />
          <span id={`${uid}-code`} className="text-[12px] text-ink-soft">
            {task ? "например Т14" : "пусто — следующий"}
          </span>
        </label>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="label-caps mb-1.5">Тип</legend>
          <div className="flex gap-2">
            {([TASK_TYPE.doIt, TASK_TYPE.decide] as TaskType[]).map((t) => (
              <label key={t} className={`btn min-w-0 flex-1 cursor-pointer px-2 ${draft.type === t ? "btn-primary" : ""}`}>
                <input type="radio" name={`${uid}-type`} className="sr-only" checked={draft.type === t} onChange={() => set("type", t)} />
                {t}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="label-caps">Кто</span>
          <select className="field" value={draft.assignee} onChange={(e) => set("assignee", e.target.value)}>
            <option value="">— не назначено —</option>
            {people.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label-caps">Срок</span>
          <span className="flex items-center gap-2">
            <input type="date" className="field mono" value={draft.due} onChange={(e) => set("due", e.target.value)} />
            <span className="mono w-10 shrink-0 text-[13px] text-ink-soft">{draft.due ? formatDayShort(draft.due).slice(0, 2) : ""}</span>
          </span>
        </label>
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="label-caps">Блок</span>
        <input
          className="field"
          list={`${uid}-blocks`}
          value={draft.block}
          maxLength={80}
          placeholder="выберите или напишите новый"
          onChange={(e) => set("block", e.target.value)}
        />
        <datalist id={`${uid}-blocks`}>
          {blocks.map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="label-caps">Описание</span>
        <textarea
          className="field min-h-28 resize-y"
          maxLength={DESCRIPTION_MAX}
          value={draft.description}
          placeholder={"Зачем, как понять, что готово.\nБлокирует: Т06, Т07"}
          onChange={(e) => set("description", e.target.value)}
        />
      </label>

      {error && (
        <p role="alert" className="flex gap-2 text-[14px]">
          <span className="dot mt-[7px]" aria-hidden="true" />
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        <button type="button" className="btn btn-quiet" onClick={onCancel} disabled={saving}>
          Отмена
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Сохраняем…" : task ? "Сохранить" : "Создать задачу"}
        </button>
      </div>
    </form>
  );
}

/** Кнопка «+ Задача» — только для Ксении и Кати. */
export function NewTaskButton({ className = "" }: { className?: string }) {
  const { viewer, setCreating } = useTaskStore();
  if (viewer.role !== "admin") return null;
  return (
    <button type="button" className={`btn btn-primary ${className}`} onClick={() => setCreating(true)}>
      + Задача
    </button>
  );
}

/** Лист «Новая задача»: на мобильном снизу, на десктопе — справа. */
export function TaskCreator() {
  const { creating, setCreating, select, scope, viewer } = useTaskStore();
  const close = useCallback(() => setCreating(false), [setCreating]);

  useEffect(() => {
    if (!creating) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [creating, close]);

  if (!creating) return null;
  return (
    <>
      <div className="fixed inset-0 z-40 bg-ink/20" aria-hidden="true" onClick={close} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Новая задача"
        className="sheet-enter fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto border-t border-line bg-paper-raised px-5 pt-3 pb-10 lg:inset-y-0 lg:left-auto lg:right-0 lg:max-h-none lg:w-[520px] lg:border-t-0 lg:border-l lg:px-8 lg:pt-8"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line lg:hidden" aria-hidden="true" />
        <div className="mb-6 flex items-start justify-between gap-4">
          <h2 className="serif text-[34px] leading-none font-medium">новая задача</h2>
          <button type="button" className="btn btn-quiet -mr-2" onClick={close}>
            Закрыть
          </button>
        </div>
        <TaskForm
          task={null}
          onCancel={close}
          onDone={(task) => {
            close();
            // Открываем новую задачу, если она есть на этом экране.
            if (scope === "all" || task.assignee === viewer.name) select(task.id);
          }}
        />
      </aside>
    </>
  );
}
