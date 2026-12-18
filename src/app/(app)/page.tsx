import { MineBoard } from "@/components/tasks/MineBoard";
import { TaskStoreProvider } from "@/components/tasks/store";
import { toPublic } from "@/lib/team";
import { requirePerson } from "@/server/auth";
import { timezone, todayLocal } from "@/server/config";
import { publicTeam } from "@/server/page-data";
import { listTasks } from "@/server/tasks";

export default async function MinePage() {
  const person = await requirePerson();
  const tasks = await listTasks(person.notionName);
  return (
    <TaskStoreProvider initialTasks={tasks} viewer={toPublic(person)} team={publicTeam()} today={todayLocal()} tz={timezone()}>
      <h1 className="sr-only">Мои задачи</h1>
      <MineBoard />
    </TaskStoreProvider>
  );
}
