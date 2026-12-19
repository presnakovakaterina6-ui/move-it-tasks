import { MineBoard } from "@/components/tasks/MineBoard";
import { TaskStoreProvider } from "@/components/tasks/store";
import { toPublic } from "@/lib/team";
import { requirePerson } from "@/server/auth";
import { timezone, todayLocal } from "@/server/config";
import { publicTeam } from "@/server/page-data";
import { listBlocks, listTasks } from "@/server/tasks";

export default async function MinePage() {
  const person = await requirePerson();
  const [tasks, blocks] = await Promise.all([listTasks(person.name), person.role === "admin" ? listBlocks() : Promise.resolve([])]);
  return (
    <TaskStoreProvider initialTasks={tasks} viewer={toPublic(person)} team={publicTeam()} today={todayLocal()} tz={timezone()} scope="mine" blocks={blocks}>
      <h1 className="sr-only">Мои задачи</h1>
      <MineBoard />
    </TaskStoreProvider>
  );
}
