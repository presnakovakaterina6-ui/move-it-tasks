"use client";

import { useMemo, useState } from "react";
import { formatDayShort } from "@/lib/dates";
import { tasksWord } from "@/lib/format";
import { ALL_STATUSES, STATUS, type TaskStatus } from "@/lib/model";
import { buildTeam } from "@/lib/tasks-view";
import { NewTaskButton } from "./TaskForm";
import { TaskPanel } from "./TaskPanel";
import { useTaskStore } from "./store";

type StatusFilter = "open" | TaskStatus | "all";

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-11 rounded-[2px] border px-3 text-[14px] whitespace-nowrap ${
        active ? "border-ink bg-ink text-paper-raised" : "border-line text-ink-soft hover:border-ink-soft hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

export function TeamBoard() {
  const { tasks, today, team, select, blocks: allBlocks } = useTaskStore();
  // В фильтре — только блоки, в которых есть задачи.
  const blocks = useMemo(() => allBlocks.filter((b) => tasks.some((t) => t.block === b)), [allBlocks, tasks]);
  const [block, setBlock] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>("open");

  const people = useMemo(() => team.map((p) => p.name), [team]);
  const visible = useMemo(
    () =>
      tasks.filter((t) => {
        if (block && t.block !== block) return false;
        if (status === "open") return t.status !== STATUS.done;
        if (status === "all") return true;
        return t.status === status;
      }),
    [tasks, block, status],
  );
  const columns = useMemo(() => buildTeam(tasks, visible, people, today), [tasks, visible, people, today]);

  return (
    <div className="flex flex-col gap-6 pt-6 pb-8 lg:pt-10">
      <header className="flex flex-col gap-3">
        <div className="flex items-end justify-between gap-4">
          <h1 className="serif text-[46px] leading-none font-medium lg:text-[80px]">команда</h1>
          <NewTaskButton className="mb-1" />
        </div>
        <p className="mono text-[13px] text-ink-soft">две недели вперёд · больше трёх задач в день — подсвечено</p>
      </header>

      <div className="flex flex-col gap-3">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Фильтр по блоку">
          <Chip active={block === null} onClick={() => setBlock(null)}>
            Все блоки
          </Chip>
          {blocks.map((b) => (
            <Chip key={b} active={block === b} onClick={() => setBlock(block === b ? null : b)}>
              {b}
            </Chip>
          ))}
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Фильтр по статусу">
          <Chip active={status === "open"} onClick={() => setStatus("open")}>
            Не закрытые
          </Chip>
          {ALL_STATUSES.map((s) => (
            <Chip key={s} active={status === s} onClick={() => setStatus(s)}>
              {s}
            </Chip>
          ))}
          <Chip active={status === "all"} onClick={() => setStatus("all")}>
            Все
          </Chip>
        </div>
      </div>

      <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 lg:mx-0 lg:snap-none lg:px-0">
        {columns.map((col) => (
          <section
            key={col.person}
            aria-label={col.person}
            className="flex w-[calc(100vw-2rem)] shrink-0 snap-start flex-col gap-3 lg:w-auto lg:min-w-[260px] lg:flex-1"
          >
            <h2 className="flex items-baseline justify-between border-b border-ink pb-2">
              <span className="serif text-[26px] leading-none font-semibold">{col.person}</span>
              {col.overdue > 0 && (
                <span className="mono inline-flex items-center gap-1.5 text-[12px]">
                  <span className="dot" aria-hidden="true" />
                  просрочено {col.overdue}
                </span>
              )}
            </h2>
            <ol className="flex flex-col">
              {col.days.map((day) => (
                <li key={day.date} className="flex flex-col gap-1 border-b border-line py-2">
                  <p className="flex items-center gap-2">
                    {day.overloaded && <span className="dot" aria-hidden="true" />}
                    <span className={`mono text-[12px] ${day.date === today ? "text-ink" : "text-ink-soft"}`}>
                      {formatDayShort(day.date)}
                      {day.date === today ? " · сегодня" : ""}
                    </span>
                    {day.overloaded && <span className="text-[12px]">{tasksWord(day.load)} — разнести?</span>}
                  </p>
                  {day.tasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => select(t.id)}
                      className="flex min-h-11 items-baseline gap-2 py-1 text-left hover:underline hover:decoration-1 hover:underline-offset-4"
                    >
                      <span className="mono w-9 shrink-0 text-[12px] text-ink-soft">{t.code ?? ""}</span>
                      <span className={`serif text-[17px] leading-snug ${t.status === STATUS.done ? "text-done-text" : ""}`}>
                        {t.title}
                        {t.status === STATUS.review && <span className="mono ml-1 text-[11px] text-ink-soft"> · проверить</span>}
                      </span>
                    </button>
                  ))}
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
      <TaskPanel variant="drawer" />
    </div>
  );
}
