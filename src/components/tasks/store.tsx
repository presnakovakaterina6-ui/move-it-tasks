"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, apiRequest } from "@/lib/client-api";
import type { Task, TaskStatus } from "@/lib/mapping";
import type { PublicPerson } from "@/lib/team";

export interface TaskError {
  message: string;
  retry?: () => void;
  health?: boolean;
}

interface FieldsPatch {
  due?: string | null;
  assignee?: string;
}

interface TaskStoreValue {
  tasks: Task[];
  viewer: PublicPerson;
  team: PublicPerson[];
  today: string;
  tz: string;
  pending: Record<string, string | undefined>;
  errors: Record<string, TaskError | undefined>;
  selectedId: string | null;
  selected: Task | null;
  /** Увеличивается, когда нужно поставить фокус в поле комментария. */
  commentFocusTick: number;
  /** Увеличивается после записи, которая добавила комментарий в Notion (лента перечитывается). */
  commentsVersion: number;
  select: (id: string | null, opts?: { focusComment?: boolean }) => void;
  changeStatus: (id: string, to: TaskStatus, comment?: string) => Promise<boolean>;
  updateFields: (id: string, patch: FieldsPatch) => Promise<boolean>;
  dismissError: (id: string) => void;
}

const Ctx = createContext<TaskStoreValue | null>(null);

export function useTaskStore(): TaskStoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTaskStore вне TaskStoreProvider");
  return v;
}

function isRetryable(e: unknown): boolean {
  if (!(e instanceof ApiError)) return true;
  return e.status === 0 || e.status === 409 || e.status >= 500;
}

export function TaskStoreProvider({
  initialTasks,
  viewer,
  team,
  today,
  tz,
  initialSelectedId = null,
  standalone = false,
  children,
}: {
  initialTasks: Task[];
  viewer: PublicPerson;
  team: PublicPerson[];
  today: string;
  tz: string;
  initialSelectedId?: string | null;
  /** Страница /task/[id]: адрес уже правильный, history не трогаем. */
  standalone?: boolean;
  children: React.ReactNode;
}) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [pending, setPending] = useState<Record<string, string | undefined>>({});
  const [errors, setErrors] = useState<Record<string, TaskError | undefined>>({});
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [commentFocusTick, setCommentFocusTick] = useState(0);
  const [commentsVersion, setCommentsVersion] = useState(0);
  const pushedRef = useRef(false);
  // Повтор после ошибки вызывает актуальную версию действия.
  const actionsRef = useRef<{
    changeStatus?: (id: string, to: TaskStatus, comment?: string) => Promise<boolean>;
    updateFields?: (id: string, patch: FieldsPatch) => Promise<boolean>;
  }>({});
  const basePathRef = useRef<string>("/");

  // Новые данные с сервера (после перехода или refresh) — заменяют локальные.
  const [prevInitial, setPrevInitial] = useState(initialTasks);
  if (prevInitial !== initialTasks) {
    setPrevInitial(initialTasks);
    setTasks(initialTasks);
  }

  useEffect(() => {
    if (standalone) return;
    basePathRef.current = window.location.pathname.startsWith("/task/") ? "/" : window.location.pathname;
    const onPop = () => {
      if (!window.location.pathname.startsWith("/task/")) {
        pushedRef.current = false;
        setSelectedId(null);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [standalone]);

  const select = useCallback(
    (id: string | null, opts?: { focusComment?: boolean }) => {
      setSelectedId(id);
      if (opts?.focusComment) setCommentFocusTick((n) => n + 1);
      if (standalone) return;
      if (id) {
        const url = `/task/${id}`;
        if (pushedRef.current) window.history.replaceState(null, "", url);
        else window.history.pushState(null, "", url);
        pushedRef.current = true;
      } else if (pushedRef.current) {
        pushedRef.current = false;
        window.history.replaceState(null, "", basePathRef.current);
      }
    },
    [standalone],
  );

  const setTaskError = useCallback((id: string, err: TaskError | undefined) => {
    setErrors((prev) => ({ ...prev, [id]: err }));
  }, []);

  const dismissError = useCallback((id: string) => setTaskError(id, undefined), [setTaskError]);

  const replaceTask = useCallback((task: Task) => {
    setTasks((prev) => prev.map((t) => (t.id === task.id ? task : t)));
  }, []);

  const changeStatus = useCallback(
    async (id: string, to: TaskStatus, comment?: string): Promise<boolean> => {
      let before: Task | undefined;
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          before = t;
          return { ...t, status: to, statusRaw: to };
        }),
      );
      setPending((p) => ({ ...p, [id]: "сохраняем" }));
      setTaskError(id, undefined);
      try {
        const { task } = await apiRequest<{ task: Task }>(`/api/tasks/${id}/status`, {
          method: "PATCH",
          json: { status: to, comment: comment || undefined },
        });
        replaceTask(task);
        if (comment) setCommentsVersion((n) => n + 1);
        return true;
      } catch (e) {
        if (before) {
          const prevTask = before;
          setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status: prevTask.status, statusRaw: prevTask.statusRaw } : t)));
        }
        const retryable = isRetryable(e);
        const msg = e instanceof Error ? e.message : "Что-то пошло не так";
        setTaskError(id, {
          message: `Не получилось сохранить отметку. ${msg.replace(/\.$/, "")}.${retryable ? " Отметка не потерялась — нажми «Повторить»" : ""}`,
          retry: retryable ? () => void actionsRef.current.changeStatus?.(id, to, comment) : undefined,
          health: e instanceof ApiError && e.health,
        });
        return false;
      } finally {
        setPending((p) => ({ ...p, [id]: undefined }));
      }
    },
    [replaceTask, setTaskError],
  );

  const updateFields = useCallback(
    async (id: string, patch: FieldsPatch): Promise<boolean> => {
      let before: Task | undefined;
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          before = t;
          return { ...t, ...(patch.due !== undefined ? { due: patch.due } : {}), ...(patch.assignee ? { assignee: patch.assignee } : {}) };
        }),
      );
      setPending((p) => ({ ...p, [id]: "сохраняем" }));
      setTaskError(id, undefined);
      try {
        const { task } = await apiRequest<{ task: Task }>(`/api/tasks/${id}`, { method: "PATCH", json: patch });
        replaceTask(task);
        setCommentsVersion((n) => n + 1);
        return true;
      } catch (e) {
        if (before) {
          const prevTask = before;
          setTasks((prev) => prev.map((t) => (t.id === id ? prevTask : t)));
        }
        const retryable = isRetryable(e);
        setTaskError(id, {
          message: `Не получилось сохранить. ${e instanceof Error ? e.message.replace(/\.$/, "") : "Что-то пошло не так"}.`,
          retry: retryable ? () => void actionsRef.current.updateFields?.(id, patch) : undefined,
          health: e instanceof ApiError && e.health,
        });
        return false;
      } finally {
        setPending((p) => ({ ...p, [id]: undefined }));
      }
    },
    [replaceTask, setTaskError],
  );

  useEffect(() => {
    actionsRef.current = { changeStatus, updateFields };
  }, [changeStatus, updateFields]);

  const selected = useMemo(() => tasks.find((t) => t.id === selectedId) ?? null, [tasks, selectedId]);

  const value: TaskStoreValue = {
    tasks,
    viewer,
    team,
    today,
    tz,
    pending,
    errors,
    selectedId,
    selected,
    commentFocusTick,
    commentsVersion,
    select,
    changeStatus,
    updateFields,
    dismissError,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
