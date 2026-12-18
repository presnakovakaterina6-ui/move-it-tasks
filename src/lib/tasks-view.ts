/**
 * Чистые функции группировки задач для экранов «Мои», «Горит», «Команда».
 * Работают и на сервере, и в браузере (после оптимистичной отметки карточка сразу переезжает в нужный блок).
 */
import { addDays, diffDays, mondayOf, notionDateToLocal, sundayOf } from "./dates";
import { parseBlockers, STATUS, TASK_TYPE, type Task } from "./mapping";

/** Открытая задача — ещё не сдана: не «Готово» и не «Проверить». */
export function isOpen(t: Task): boolean {
  return t.status !== STATUS.done && t.status !== STATUS.review;
}

export function isDecision(t: Task): boolean {
  return t.type === TASK_TYPE.decide;
}

export function isOverdue(t: Task, today: string): boolean {
  return isOpen(t) && t.due != null && t.due < today;
}

function codeNumber(t: Task): number {
  return t.code ? Number(t.code.slice(1)) : Number.MAX_SAFE_INTEGER;
}

/** По сроку (без срока — в конце), затем «Решить» выше «Сделать», затем по коду. */
export function compareTasks(a: Task, b: Task): number {
  if (a.due !== b.due) {
    if (a.due == null) return 1;
    if (b.due == null) return -1;
    return a.due < b.due ? -1 : 1;
  }
  const da = isDecision(a) ? 0 : 1;
  const db = isDecision(b) ? 0 : 1;
  if (da !== db) return da - db;
  const ca = codeNumber(a);
  const cb = codeNumber(b);
  if (ca !== cb) return ca - cb;
  return a.title.localeCompare(b.title, "ru");
}

export function sortTasks(tasks: readonly Task[]): Task[] {
  return [...tasks].sort(compareTasks);
}

export interface MineGroups {
  decisions: Task[];
  overdue: Task[];
  soon: Task[];
  week: Task[];
  later: Task[];
  noDue: Task[];
  review: Task[];
  doneRecent: Task[];
}

/** Задача закрыта в последние 7 дней (по дате последнего изменения в Notion). */
export function isDoneRecently(t: Task, today: string, tz?: string): boolean {
  if (t.status !== STATUS.done) return false;
  const edited = notionDateToLocal(t.lastEdited, tz);
  if (!edited) return false;
  return diffDays(today, edited) <= 6;
}

export function groupMine(tasks: readonly Task[], today: string, tz?: string): MineGroups {
  const tomorrow = addDays(today, 1);
  const sunday = sundayOf(today);
  const g: MineGroups = { decisions: [], overdue: [], soon: [], week: [], later: [], noDue: [], review: [], doneRecent: [] };
  for (const t of tasks) {
    if (t.status === STATUS.review) {
      g.review.push(t);
      continue;
    }
    if (t.status === STATUS.done) {
      if (isDoneRecently(t, today, tz)) g.doneRecent.push(t);
      continue;
    }
    if (isDecision(t)) g.decisions.push(t);
    else if (t.due == null) g.noDue.push(t);
    else if (t.due < today) g.overdue.push(t);
    else if (t.due <= tomorrow) g.soon.push(t);
    else if (t.due <= sunday) g.week.push(t);
    else g.later.push(t);
  }
  for (const key of Object.keys(g) as (keyof MineGroups)[]) g[key] = sortTasks(g[key]);
  return g;
}

export interface WeekProgress {
  /** Открытых задач всего — число в «( сделать )». */
  open: number;
  /** Сдано из задач со сроком на этой неделе — число в «( готово )». */
  doneThisWeek: number;
  totalThisWeek: number;
}

export function weekProgress(tasks: readonly Task[], today: string): WeekProgress {
  const monday = mondayOf(today);
  const sunday = sundayOf(today);
  let open = 0;
  let total = 0;
  let done = 0;
  for (const t of tasks) {
    if (isOpen(t)) open++;
    if (t.due && t.due >= monday && t.due <= sunday) {
      total++;
      if (!isOpen(t)) done++;
    }
  }
  return { open, doneThisWeek: done, totalThisWeek: total };
}

export interface PersonGroup {
  person: string;
  tasks: Task[];
}

/** Группировка по ответственному. `first` — имена, которые идут первыми (например, Катя для решений). */
export function groupByPerson(tasks: readonly Task[], first: readonly string[] = []): PersonGroup[] {
  const map = new Map<string, Task[]>();
  for (const t of tasks) {
    const key = t.assignee ?? "Без ответственного";
    const list = map.get(key) ?? [];
    list.push(t);
    map.set(key, list);
  }
  const rank = (name: string) => {
    const i = first.indexOf(name);
    return i === -1 ? first.length : i;
  };
  return [...map.entries()]
    .map(([person, list]) => ({ person, tasks: sortTasks(list) }))
    .sort((a, b) => rank(a.person) - rank(b.person) || a.person.localeCompare(b.person, "ru"));
}

export interface BlockerItem {
  task: Task;
  blocks: string[];
}

export interface HotGroups {
  overdue: PersonGroup[];
  soon: Task[];
  decisions: PersonGroup[];
  review: Task[];
  blockers: BlockerItem[];
  summary: { overdue: number; soon: number; decisions: number; review: number };
}

export function groupHot(tasks: readonly Task[], today: string, decisionOwnersFirst: readonly string[] = []): HotGroups {
  const tomorrow = addDays(today, 1);
  const horizon = addDays(today, 7);
  const overdue = tasks.filter((t) => isOverdue(t, today));
  const soon = tasks.filter((t) => isOpen(t) && t.due != null && t.due >= today && t.due <= tomorrow);
  const decisions = tasks.filter((t) => isDecision(t) && isOpen(t));
  const review = tasks.filter((t) => t.status === STATUS.review);
  const blockers = sortTasks(
    tasks.filter((t) => t.status !== STATUS.done && t.due != null && t.due <= horizon && parseBlockers(t.comment).length > 0),
  ).map((task) => ({ task, blocks: parseBlockers(task.comment) }));
  return {
    overdue: groupByPerson(overdue),
    soon: sortTasks(soon),
    decisions: groupByPerson(decisions, decisionOwnersFirst),
    review: sortTasks(review),
    blockers,
    summary: { overdue: overdue.length, soon: soon.length, decisions: decisions.length, review: review.length },
  };
}

export interface TeamDay {
  date: string;
  tasks: Task[];
  /** Задач, которые ещё не «Готово», в этот день (без учёта фильтров). */
  load: number;
  overloaded: boolean;
}

export interface TeamColumn {
  person: string;
  overdue: number;
  days: TeamDay[];
}

export const OVERLOAD_THRESHOLD = 3;

export function buildTeam(
  allTasks: readonly Task[],
  visibleTasks: readonly Task[],
  people: readonly string[],
  today: string,
  days = 14,
): TeamColumn[] {
  const dates = Array.from({ length: days }, (_, i) => addDays(today, i));
  return people.map((person) => {
    const mine = allTasks.filter((t) => t.assignee === person);
    const visible = visibleTasks.filter((t) => t.assignee === person);
    return {
      person,
      overdue: mine.filter((t) => isOverdue(t, today)).length,
      days: dates.map((date) => {
        const load = mine.filter((t) => t.due === date && t.status !== STATUS.done).length;
        return {
          date,
          tasks: sortTasks(visible.filter((t) => t.due === date)),
          load,
          overloaded: load > OVERLOAD_THRESHOLD,
        };
      }),
    };
  });
}

/** Подсказка в поле комментария у просроченной задачи. */
export function overdueHint(t: Task, today: string): string | null {
  if (!isOverdue(t, today) || !t.due) return null;
  const days = diffDays(today, t.due);
  if (days === 1) return "Срок был вчера. Что мешает?";
  const [, m, d] = t.due.split("-");
  return `Срок был ${d}.${m}. Что мешает?`;
}
