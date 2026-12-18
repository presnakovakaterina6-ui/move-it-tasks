import { HotBoard } from "@/components/tasks/HotBoard";
import { TaskStoreProvider } from "@/components/tasks/store";
import { toPublic } from "@/lib/team";
import { requireAdmin } from "@/server/auth";
import { timezone, todayLocal } from "@/server/config";
import { publicTeam } from "@/server/page-data";
import { listTasks } from "@/server/tasks";

export default async function HotPage() {
  const person = await requireAdmin();
  const tasks = await listTasks();
  return (
    <TaskStoreProvider initialTasks={tasks} viewer={toPublic(person)} team={publicTeam()} today={todayLocal()} tz={timezone()}>
      <HotBoard />
    </TaskStoreProvider>
  );
}
