import { UserFacingError } from "@/lib/errors";
import type { Task } from "@/lib/mapping";
import type { Person } from "@/lib/team";
import { getTask } from "./tasks";

export function isOwnTask(person: Person, task: Task): boolean {
  return task.assignee != null && task.assignee === person.notionName;
}

/**
 * Задача для этого человека. member получает только свои — на чужие тот же ответ, что и на несуществующие,
 * чтобы ни один ответ API не выдавал задачи других людей.
 */
export async function loadTaskFor(person: Person, id: string): Promise<Task> {
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) throw new UserFacingError("not_found", "Такой задачи нет", 404);
  const task = await getTask(id);
  if (person.role !== "admin" && !isOwnTask(person, task)) {
    throw new UserFacingError("not_found", "Такой задачи нет", 404);
  }
  return task;
}
