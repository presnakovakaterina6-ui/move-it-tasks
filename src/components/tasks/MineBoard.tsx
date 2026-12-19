"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDayShort } from "@/lib/dates";
import { counter } from "@/lib/format";
import { STATUS, type Task } from "@/lib/model";
import { groupMine, weekProgress } from "@/lib/tasks-view";
import { BracketFrame, EmptyBrackets } from "../Brackets";
import { Section } from "./Section";
import { TaskCard } from "./TaskCard";
import { NewTaskButton } from "./TaskForm";
import { TaskPanel } from "./TaskPanel";
import { useTaskStore } from "./store";

function Header({ open, done, total, today }: { open: number; done: number; total: number; today: string }) {
  const allDone = open === 0 && total > 0;
  return (
    <header className="flex flex-col gap-4 pt-6 pb-2 lg:pt-10">
      {allDone ? (
        <div className="flex justify-center">
          <BracketFrame className="h-28 lg:h-40" innerClassName="px-6">
            <span className="serif text-[52px] leading-none lg:text-[88px]">всё</span>
          </BracketFrame>
        </div>
      ) : (
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <span className="serif text-[46px] leading-none font-medium lg:text-[88px]">сделать</span>
            <BracketFrame className="h-20 lg:h-32" innerClassName="min-w-14 lg:min-w-20">
              <span className="serif text-[40px] leading-none lg:text-[72px]" aria-label={`осталось ${open}`}>
                {open}
              </span>
            </BracketFrame>
          </div>
          <div className="flex items-center justify-end gap-3">
            <BracketFrame className="h-20 lg:h-32" innerClassName="min-w-14 lg:min-w-20">
              <span className="serif text-[40px] leading-none lg:text-[72px]" aria-label={`закрыто за неделю ${done}`}>
                {done}
              </span>
            </BracketFrame>
            <span className="serif text-[46px] leading-none font-medium lg:text-[88px]">готово</span>
          </div>
        </div>
      )}
      <div className="mono flex items-center justify-between gap-3 text-[13px] text-ink-soft">
        <span>
          <span className="text-ink">{counter(done, total)}</span> за неделю
        </span>
        <span className="flex items-center gap-4">
          <NewTaskButton />
          <span>{formatDayShort(today)}</span>
        </span>
      </div>
    </header>
  );
}

/** Клавиши на десктопе: j/k — следующая/предыдущая, d — «Сделано», c — комментарий, Esc — закрыть. */
function useKeyboard(order: Task[]) {
  const { selectedId, select, changeStatus, viewer } = useTaskStore();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const idx = order.findIndex((t) => t.id === selectedId);
      const go = (i: number) => {
        const t = order[Math.max(0, Math.min(order.length - 1, i))];
        if (!t) return;
        select(t.id);
        document.querySelector(`[data-task-id="${t.id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      };
      if (e.key === "j") {
        e.preventDefault();
        go(idx + 1);
      } else if (e.key === "k") {
        e.preventDefault();
        go(idx <= 0 ? 0 : idx - 1);
      } else if (e.key === "d" && selectedId) {
        const t = order[idx];
        if (t && t.status !== STATUS.done && t.status !== STATUS.review && (t.assignee === viewer.name || viewer.role === "admin")) {
          e.preventDefault();
          void changeStatus(t.id, STATUS.review);
        }
      } else if (e.key === "c" && selectedId) {
        e.preventDefault();
        select(selectedId, { focusComment: true });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [order, selectedId, select, changeStatus, viewer]);
}

export function MineBoard() {
  const { tasks, today, tz } = useTaskStore();
  const g = useMemo(() => groupMine(tasks, today, tz), [tasks, today, tz]);
  const progress = useMemo(() => weekProgress(tasks, today), [tasks, today]);
  const [openLater, setOpenLater] = useState(false);

  const order = useMemo(
    () => [...g.decisions, ...g.overdue, ...g.soon, ...g.week, ...(openLater ? g.later : []), ...g.review],
    [g, openLater],
  );
  useKeyboard(order);

  const nothingThisWeek = g.decisions.length + g.overdue.length + g.soon.length + g.week.length === 0;

  return (
    <div className="flex flex-col gap-8">
      <Header open={progress.open} done={progress.doneThisWeek} total={progress.totalThisWeek} today={today} />
      <div className="lg:grid lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)] lg:gap-10">
      <div className="flex flex-col gap-8 pb-8">

        {g.decisions.length > 0 && (
          <Section title="Ждут твоего решения" count={g.decisions.length}>
            {g.decisions.map((t) => (
              <TaskCard key={t.id} task={t} />
            ))}
          </Section>
        )}
        {g.overdue.length > 0 && (
          <Section title="Просрочено" count={g.overdue.length} accent>
            {g.overdue.map((t) => (
              <TaskCard key={t.id} task={t} />
            ))}
          </Section>
        )}
        {g.soon.length > 0 && (
          <Section title="Сегодня и завтра" count={g.soon.length}>
            {g.soon.map((t) => (
              <TaskCard key={t.id} task={t} />
            ))}
          </Section>
        )}
        {g.week.length > 0 && (
          <Section title="На этой неделе" count={g.week.length}>
            {g.week.map((t) => (
              <TaskCard key={t.id} task={t} />
            ))}
          </Section>
        )}
        {nothingThisWeek && !(progress.open === 0 && progress.totalThisWeek > 0) && <EmptyBrackets text="На эту неделю задач нет" />}
        {g.later.length > 0 && (
          <LaterSection count={g.later.length} onToggle={setOpenLater}>
            {g.later.map((t) => (
              <TaskCard key={t.id} task={t} />
            ))}
          </LaterSection>
        )}
        {g.noDue.length > 0 && (
          <Section title="Без срока" count={g.noDue.length} collapsible defaultOpen={false}>
            {g.noDue.map((t) => (
              <TaskCard key={t.id} task={t} />
            ))}
          </Section>
        )}
        {g.review.length > 0 && (
          <Section title="На проверке" count={g.review.length}>
            {g.review.map((t) => (
              <TaskCard key={t.id} task={t} muted compact />
            ))}
          </Section>
        )}
        {g.doneRecent.length > 0 && (
          <Section title="Готово за 7 дней" count={g.doneRecent.length} collapsible defaultOpen={false}>
            {g.doneRecent.map((t) => (
              <TaskCard key={t.id} task={t} compact />
            ))}
          </Section>
        )}
        <p className="mono hidden text-[12px] text-ink-soft lg:block">j / k — по задачам · d — сделано · c — комментарий · Esc — закрыть</p>
      </div>
      <TaskPanel />
      </div>
    </div>
  );
}

function LaterSection({ count, onToggle, children }: { count: number; onToggle: (open: boolean) => void; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="flex flex-col gap-3">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
            onToggle(!open);
          }}
          className="flex min-h-11 w-full items-center justify-between gap-2 border-b border-line text-left"
        >
          <span className="flex items-center gap-2">
            <span className="label-caps text-ink">Позже</span>
            <span className="mono text-[12px] text-ink-soft">[{String(count).padStart(2, "0")}]</span>
          </span>
          <span className="mono text-[12px] text-ink-soft">{open ? "свернуть" : "показать"}</span>
        </button>
      </h2>
      {open && <div className="flex flex-col gap-3">{children}</div>}
    </section>
  );
}
