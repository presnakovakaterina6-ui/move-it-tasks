"use client";

import { useMemo } from "react";
import { formatDayShort } from "@/lib/dates";
import { groupHot } from "@/lib/tasks-view";
import { EmptyBrackets } from "../Brackets";
import { Section } from "./Section";
import { DueLabel, TaskCard } from "./TaskCard";
import { NewTaskButton } from "./TaskForm";
import { TaskPanel } from "./TaskPanel";
import { useTaskStore } from "./store";

export function HotBoard() {
  const { tasks, today, viewer, team, select } = useTaskStore();
  // Решения: сначала admin-ы кроме смотрящего (то есть Катя для Ксении), потом остальные.
  const ownersFirst = useMemo(
    () => team.filter((p) => p.role === "admin" && p.name !== viewer.name).map((p) => p.name),
    [team, viewer],
  );
  const h = useMemo(() => groupHot(tasks, today, ownersFirst), [tasks, today, ownersFirst]);
  const s = h.summary;
  const nothing = s.overdue + s.soon + s.decisions + s.review === 0 && h.blockers.length === 0;

  return (
    <div className="flex flex-col gap-8 pt-6 pb-8 lg:pt-10">
      <header className="flex flex-col gap-3">
        <div className="flex items-end justify-between gap-4">
          <h1 className="serif text-[46px] leading-none font-medium lg:text-[80px]">что горит</h1>
          <NewTaskButton className="mb-1" />
        </div>
        <p className="mono text-[13px] text-ink-soft">
          просрочено {s.overdue} · сегодня-завтра {s.soon} · решений ждём {s.decisions} · на проверке {s.review}
        </p>
      </header>

      {nothing ? (
        <EmptyBrackets text="Ничего не горит" />
      ) : (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
          <div className="flex flex-col gap-8">
            {h.overdue.length > 0 && (
              <Section title="Просрочено" count={s.overdue} accent>
                {h.overdue.map((g) => (
                  <div key={g.person} className="flex flex-col gap-3">
                    <p className="text-[14px] font-medium">{g.person}</p>
                    {g.tasks.map((t) => (
                      <TaskCard key={t.id} task={t} compact />
                    ))}
                  </div>
                ))}
              </Section>
            )}
            {h.soon.length > 0 && (
              <Section title="Срок сегодня и завтра" count={s.soon}>
                {h.soon.map((t) => (
                  <TaskCard key={t.id} task={t} showAssignee compact />
                ))}
              </Section>
            )}
            {h.decisions.length > 0 && (
              <Section title="Решения, которых ждём" count={s.decisions}>
                {h.decisions.map((g) => (
                  <div key={g.person} className="flex flex-col gap-2">
                    <p className="text-[14px] font-medium">{g.person}</p>
                    <ul className="flex flex-col divide-y divide-line border-y border-line">
                      {g.tasks.map((t) => (
                        <li key={t.id}>
                          <button
                            type="button"
                            onClick={() => select(t.id)}
                            className="flex min-h-12 w-full items-baseline justify-between gap-3 py-2 text-left"
                          >
                            <span className="flex items-baseline gap-2">
                              <span className="mono text-[12px] text-ink-soft">{t.code ?? ""}</span>
                              <span className="serif text-[19px] leading-snug">{t.title}</span>
                            </span>
                            <DueLabel task={t} today={today} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </Section>
            )}
          </div>
          <div className="mt-8 flex flex-col gap-8 lg:mt-0">
            <Section title="На проверке" count={s.review}>
              {h.review.length === 0 ? (
                <p className="py-4 text-ink-soft">Проверять нечего</p>
              ) : (
                h.review.map((t) => <TaskCard key={t.id} task={t} showAssignee compact />)
              )}
            </Section>
            {h.blockers.length > 0 && (
              <Section title="Что сдвинется" count={h.blockers.length}>
                <ul className="flex flex-col divide-y divide-line border-y border-line">
                  {h.blockers.map(({ task, blocks }) => (
                    <li key={task.id}>
                      <button type="button" onClick={() => select(task.id)} className="flex w-full flex-col gap-1 py-3 text-left">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="serif text-[19px] leading-snug">
                            <span className="mono mr-2 text-[12px] text-ink-soft">{task.code ?? ""}</span>
                            {task.title}
                          </span>
                          <span className="mono text-[13px] whitespace-nowrap">{task.due ? formatDayShort(task.due) : ""}</span>
                        </span>
                        <span className="mono text-[12px] text-ink-soft">
                          {task.assignee ?? "—"} · держит {blocks.join(", ")}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>
        </div>
      )}
      <TaskPanel variant="drawer" />
    </div>
  );
}
