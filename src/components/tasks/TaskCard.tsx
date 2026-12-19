"use client";

import Link from "next/link";
import { useState } from "react";
import { formatDayShort } from "@/lib/dates";
import { STATUS, type Task } from "@/lib/model";
import { isOverdue } from "@/lib/tasks-view";
import { cardActions, type CardAction } from "./actions";
import { useTaskStore } from "./store";

export function DueLabel({ task, today }: { task: Task; today: string }) {
  if (!task.due) return <span className="mono text-[13px] text-ink-soft">без срока</span>;
  if (isOverdue(task, today)) {
    return (
      <span className="mono inline-flex items-center gap-2 text-[13px] text-ink">
        <span className="dot" aria-hidden="true" />
        <span>было {formatDayShort(task.due)}</span>
        <span className="sr-only">(срок прошёл)</span>
      </span>
    );
  }
  return <span className="mono text-[13px] text-ink">{formatDayShort(task.due)}</span>;
}

export function TaskMeta({ task, showAssignee }: { task: Task; showAssignee?: boolean }) {
  const parts = [task.block, task.type ? task.type.toLowerCase() : null, showAssignee ? task.assignee : null].filter(Boolean);
  if (parts.length === 0) return null;
  return <p className="text-[13px] text-ink-soft">{parts.join(" · ")}</p>;
}

export function TaskErrorLine({ id }: { id: string }) {
  const { errors, dismissError, viewer } = useTaskStore();
  const err = errors[id];
  if (!err) return null;
  return (
    <div role="alert" className="flex flex-col gap-2 border-t border-line pt-3 text-[14px]">
      <p className="flex gap-2">
        <span className="dot mt-[7px]" aria-hidden="true" />
        <span>{err.message}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {err.retry && (
          <button type="button" className="btn" onClick={() => err.retry?.()}>
            Повторить
          </button>
        )}
        {err.health && viewer.role === "admin" && (
          <Link href="/health" className="btn btn-quiet">
            Проверить систему
          </Link>
        )}
        <button type="button" className="btn btn-quiet" onClick={() => dismissError(id)}>
          Скрыть
        </button>
      </div>
    </div>
  );
}

function ReturnForm({ onSubmit, onCancel }: { onSubmit: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onSubmit(text.trim());
      }}
    >
      <label className="label-caps" htmlFor="return-reason">
        Почему возвращаем
      </label>
      <textarea
        id="return-reason"
        className="field min-h-20"
        maxLength={2000}
        value={text}
        autoFocus
        onChange={(e) => setText(e.target.value)}
        placeholder="Что поправить, чтобы было готово"
      />
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={!text.trim()}>
          Вернуть
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Отмена
        </button>
      </div>
    </form>
  );
}

export function TaskActions({ task, inPanel = false }: { task: Task; inPanel?: boolean }) {
  const { viewer, changeStatus, select, pending } = useTaskStore();
  const [returning, setReturning] = useState<CardAction | null>(null);
  const actions = cardActions(task, viewer);
  const busy = pending[task.id];

  if (returning) {
    return (
      <ReturnForm
        onCancel={() => setReturning(null)}
        onSubmit={(text) => {
          setReturning(null);
          void changeStatus(task.id, returning.to, text);
        }}
      />
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.map((a) => (
        <button
          key={a.key}
          type="button"
          className={`btn ${a.primary ? "btn-primary" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            if (a.needsComment) setReturning(a);
            else void changeStatus(task.id, a.to);
          }}
        >
          {a.label}
        </button>
      ))}
      {!inPanel && (
        <button
          type="button"
          className="btn btn-quiet"
          onClick={(e) => {
            e.stopPropagation();
            select(task.id, { focusComment: true });
          }}
        >
          Комментарий
        </button>
      )}
      {busy && (
        <span className="ml-1 inline-flex items-center gap-1.5 text-[13px] text-ink-soft" role="status">
          <span className="dot dot-soft h-1.5 w-1.5" aria-hidden="true" />
          {busy}
        </span>
      )}
    </div>
  );
}

export function TaskCard({
  task,
  showAssignee = false,
  muted = false,
  compact = false,
}: {
  task: Task;
  showAssignee?: boolean;
  muted?: boolean;
  compact?: boolean;
}) {
  const { today, select, selectedId } = useTaskStore();
  const [expanded, setExpanded] = useState(false);
  const done = task.status === STATUS.done;
  const isSelected = selectedId === task.id;
  const tone = done || muted ? "text-done-text" : "text-ink";

  return (
    <article
      data-task-id={task.id}
      aria-current={isSelected ? "true" : undefined}
      className={`card flex flex-col gap-3 p-4 transition-colors ${isSelected ? "border-ink" : ""}`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="mono text-[12px] text-ink-soft">{task.code ? `[${task.code}]` : ""}</span>
        <DueLabel task={task} today={today} />
      </div>
      <h3 className={`serif text-[21px] leading-tight font-semibold ${tone}`}>
        <button type="button" className="text-left hover:underline hover:decoration-1 hover:underline-offset-4" onClick={() => select(task.id)}>
          {task.title}
        </button>
      </h3>
      <TaskMeta task={task} showAssignee={showAssignee} />
      {!compact && task.description && (
        <button
          type="button"
          className={`text-left text-[14px] whitespace-pre-line text-ink-soft ${expanded ? "" : "line-clamp-2"}`}
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          {task.description}
        </button>
      )}
      <TaskActions task={task} />
      <TaskErrorLine id={task.id} />
    </article>
  );
}
