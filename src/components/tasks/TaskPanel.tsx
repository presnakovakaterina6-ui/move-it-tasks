"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/client-api";
import { formatDayShort, zonedDate } from "@/lib/dates";
import { COMMENT_MAX, type Task } from "@/lib/model";
import { overdueHint } from "@/lib/tasks-view";
import { DueLabel, TaskActions, TaskErrorLine } from "./TaskCard";
import { TaskCreator, TaskForm } from "./TaskForm";
import { useTaskStore } from "./store";

interface CommentItem {
  id: string;
  author: string;
  text: string;
  createdTime: string;
  /** локальный, ещё не сохранён */
  sending?: boolean;
}


function commentTime(iso: string, TZ: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = formatDayShort(zonedDate(d, TZ));
  const time = new Intl.DateTimeFormat("ru-RU", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(d);
  return `${day} ${time}`;
}

function Comments({ task }: { task: Task }) {
  const { viewer, today, tz, commentFocusTick, commentsVersion } = useTaskStore();
  const [items, setItems] = useState<CommentItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let alive = true;
    apiRequest<{ comments: CommentItem[] }>(`/api/tasks/${task.id}/comments`)
      .then((r) => {
        if (!alive) return;
        setItems(r.comments);
        setLoadError(null);
      })
      .catch((e: Error) => {
        if (alive) setLoadError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [task.id, commentsVersion, reloadTick]);

  useEffect(() => {
    if (commentFocusTick > 0) inputRef.current?.focus();
  }, [commentFocusTick, task.id]);

  const send = useCallback(async () => {
    const body = text.trim();
    if (!body) return;
    const tempId = `tmp-${Date.now()}`;
    setItems((prev) => [
      ...(prev ?? []),
      { id: tempId, author: viewer.name, text: body, createdTime: new Date().toISOString(), sending: true },
    ]);
    setText("");
    setSendError(null);
    try {
      const { comment } = await apiRequest<{ comment: CommentItem }>(`/api/tasks/${task.id}/comments`, {
        method: "POST",
        json: { text: body },
      });
      setItems((prev) => (prev ?? []).map((c) => (c.id === tempId ? comment : c)));
    } catch (e) {
      setItems((prev) => (prev ?? []).filter((c) => c.id !== tempId));
      setText(body);
      setSendError(`Не получилось отправить. ${(e as Error).message.replace(/\.$/, "")}. Текст остался в поле — нажми «Отправить» ещё раз`);
    }
  }, [task.id, text, viewer.name]);

  const hint = overdueHint(task, today);

  return (
    <section aria-label="Комментарии" className="flex flex-col gap-4">
      <h3 className="label-caps">Комментарии</h3>
      {loadError && (
        <div role="alert" className="flex flex-col items-start gap-2 text-[14px]">
          <p>Комментарии не загрузились. {loadError}</p>
          <button type="button" className="btn" onClick={() => setReloadTick((n) => n + 1)}>
            Повторить
          </button>
        </div>
      )}
      {items == null && !loadError && (
        <div className="flex flex-col gap-3" aria-busy="true">
          <div className="skeleton-line w-3/4" />
          <div className="skeleton-line w-1/2" />
        </div>
      )}
      {items && items.length === 0 && <p className="text-[14px] text-ink-soft">Комментариев пока нет</p>}
      {items && items.length > 0 && (
        <ol className="flex flex-col gap-4">
          {items.map((c) => (
            <li key={c.id} className="flex flex-col gap-1 border-l border-line pl-3">
              <p className="flex items-baseline gap-2 text-[13px]">
                <span className="font-medium">{c.author}</span>
                <span className="mono text-[12px] text-ink-soft">{c.sending ? "сохраняем…" : commentTime(c.createdTime, tz)}</span>
              </p>
              <p className="text-[15px] whitespace-pre-line">{c.text}</p>
            </li>
          ))}
        </ol>
      )}
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label htmlFor={`comment-${task.id}`} className="sr-only">
          Новый комментарий
        </label>
        <textarea
          id={`comment-${task.id}`}
          ref={inputRef}
          className="field min-h-24 resize-y"
          maxLength={COMMENT_MAX}
          value={text}
          placeholder={hint ?? "Комментарий для команды"}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="mono text-[12px] text-ink-soft">
            {text.length} / {COMMENT_MAX}
          </span>
          <button type="submit" className="btn btn-primary" disabled={!text.trim()}>
            Отправить
          </button>
        </div>
        {sendError && (
          <p role="alert" className="flex gap-2 text-[14px]">
            <span className="dot mt-[7px]" aria-hidden="true" />
            {sendError}
          </p>
        )}
      </form>
    </section>
  );
}

function AdminFields({ task }: { task: Task }) {
  const { team, updateFields, pending } = useTaskStore();
  const busy = Boolean(pending[task.id]);
  const people = team.map((p) => p.name);
  if (task.assignee && !people.includes(task.assignee)) people.push(task.assignee);
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <label className="flex flex-col gap-1.5">
        <span className="label-caps">Срок</span>
        <span className="flex items-center gap-2">
          <input
            type="date"
            className="field mono"
            value={task.due ?? ""}
            disabled={busy}
            onChange={(e) => void updateFields(task.id, { due: e.target.value || null })}
          />
          <span className="mono w-10 shrink-0 text-[13px] text-ink-soft">{task.due ? formatDayShort(task.due).slice(0, 2) : ""}</span>
        </span>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="label-caps">Кто</span>
        <select
          className="field"
          value={task.assignee ?? ""}
          disabled={busy}
          onChange={(e) => void updateFields(task.id, { assignee: e.target.value || null })}
        >
          <option value="">— не назначено —</option>
          {people.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function DeleteTask({ task }: { task: Task }) {
  const { removeTask } = useTaskStore();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!confirm) {
    return (
      <button type="button" className="btn btn-quiet" onClick={() => setConfirm(true)}>
        Удалить
      </button>
    );
  }
  return (
    <div role="alertdialog" aria-label="Удалить задачу?" className="flex flex-col gap-2">
      <p className="text-[14px]">Удалить «{task.title}»? Задача пропадёт у всех.</p>
      <div className="flex gap-2">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          autoFocus
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await removeTask(task.id);
            } catch (e) {
              setError(`Не получилось удалить. ${(e as Error).message}`);
              setBusy(false);
            }
          }}
        >
          {busy ? "Удаляем…" : "Да, удалить"}
        </button>
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setConfirm(false)}>
          Отмена
        </button>
      </div>
      {error && (
        <p role="alert" className="flex gap-2 text-[14px]">
          <span className="dot mt-[7px]" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

export function TaskDetails({ task, onClose }: { task: Task; onClose?: () => void }) {
  const { viewer, today } = useTaskStore();
  const isAdmin = viewer.role === "admin";
  const [editing, setEditing] = useState(false);
  const [prevId, setPrevId] = useState(task.id);
  if (prevId !== task.id) {
    setPrevId(task.id);
    setEditing(false);
  }

  if (editing) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex items-start justify-between gap-4">
          <h2 className="serif text-[34px] leading-none font-medium">правка</h2>
          <p className="mono text-[12px] text-ink-soft">{task.code ? `[${task.code}]` : ""}</p>
        </div>
        <TaskForm task={task} onCancel={() => setEditing(false)} onDone={() => setEditing(false)} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <p className="mono text-[12px] text-ink-soft">
            {task.code ? `[${task.code}]` : ""} {task.status}
          </p>
          <h2 className="serif text-[28px] leading-tight font-semibold lg:text-[34px]">{task.title}</h2>
        </div>
        {onClose && (
          <button type="button" className="btn btn-quiet -mr-2 shrink-0" onClick={onClose} aria-label="Закрыть задачу">
            Закрыть
          </button>
        )}
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[15px]">
        <dt className="label-caps self-center">Срок</dt>
        <dd>
          <DueLabel task={task} today={today} />
        </dd>
        <dt className="label-caps self-center">Кто</dt>
        <dd>{task.assignee ?? "—"}</dd>
        <dt className="label-caps self-center">Тип</dt>
        <dd>{task.type ?? "—"}</dd>
        <dt className="label-caps self-center">Блок</dt>
        <dd>{task.block ?? "—"}</dd>
      </dl>

      {isAdmin && <AdminFields task={task} />}

      <TaskActions task={task} inPanel />
      <TaskErrorLine id={task.id} />

      {task.description && (
        <section className="flex flex-col gap-2">
          <h3 className="label-caps">Описание</h3>
          <p className="text-[15px] whitespace-pre-line">{task.description}</p>
        </section>
      )}

      <Comments key={task.id} task={task} />

      {isAdmin && (
        <div className="flex flex-wrap items-start gap-2 border-t border-line pt-4">
          <button type="button" className="btn" onClick={() => setEditing(true)}>
            Править
          </button>
          <DeleteTask key={task.id} task={task} />
        </div>
      )}
    </div>
  );
}

/** Страница /task/[id]: задача из хранилища, чтобы правка сразу была видна. */
export function StandaloneTask() {
  const { selected } = useTaskStore();
  if (!selected) return <p className="text-ink-soft">Задачу удалили</p>;
  return <TaskDetails task={selected} />;
}

/**
 * Открытая задача: на мобильном — лист снизу, на десктопе — правая панель.
 * Рендерится в правой колонке сетки (lg) и поверх экрана (мобильный).
 */
export function TaskPanel({
  variant = "column",
  emptyText = "Выбери задачу слева — здесь откроются детали и комментарии",
}: {
  /** column — правая колонка сетки на десктопе («Мои»); drawer — выезжает справа поверх экрана («Горит», «Команда»). */
  variant?: "column" | "drawer";
  emptyText?: string;
}) {
  const { selected, select, creating } = useTaskStore();
  const close = useCallback(() => select(null), [select]);

  useEffect(() => {
    if (!selected || creating) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, close, creating]);

  if (!selected) {
    if (variant === "drawer") return <TaskCreator />;
    return (
      <>
      <TaskCreator />
      <aside className="hidden lg:block">
        <div className="sticky top-6 flex min-h-64 items-center justify-center border border-dashed border-line p-8 text-center text-ink-soft">
          {emptyText}
        </div>
      </aside>
      </>
    );
  }

  const desktop =
    variant === "column"
      ? "lg:sticky lg:top-6 lg:z-auto lg:max-h-[calc(100dvh-3rem)] lg:min-h-0 lg:border lg:px-8 lg:pt-8"
      : "lg:inset-y-0 lg:left-auto lg:right-0 lg:max-h-none lg:w-[520px] lg:border-t-0 lg:border-l lg:px-8 lg:pt-8";

  return (
    <>
      <TaskCreator />
      <div
        className={`fixed inset-0 z-40 bg-ink/20 ${variant === "column" ? "lg:hidden" : ""}`}
        aria-hidden="true"
        onClick={close}
      />
      <aside
        role="dialog"
        aria-modal={variant === "drawer" ? "true" : undefined}
        aria-label={selected.title}
        className={`sheet-enter fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] min-h-[50dvh] overflow-y-auto border-t border-line bg-paper-raised px-5 pt-3 pb-10 ${desktop}`}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line lg:hidden" aria-hidden="true" />
        <TaskDetails task={selected} onClose={close} />
      </aside>
    </>
  );
}
