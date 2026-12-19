import { UserFacingError } from "@/lib/errors";
import type { Task } from "@/lib/model";
import type { Person } from "@/lib/team";
import { getTask, isTaskId } from "./tasks";

export function isOwnTask(person: Person, task: Task): boolean {
  return task.assignee != null && task.assignee === person.name;
}

/**
 * Задача для этого человека. member получает только свои — на чужие тот же ответ, что и на несуществующие,
 * чтобы ни один ответ API не выдавал задачи других людей.
 */
export async function loadTaskFor(person: Person, id: string): Promise<Task> {
  if (!isTaskId(id)) throw new UserFacingError("not_found", "Такой задачи нет", 404);
  const task = await getTask(id);
  if (person.role !== "admin" && !isOwnTask(person, task)) {
    throw new UserFacingError("not_found", "Такой задачи нет", 404);
  }
  return task;
}
