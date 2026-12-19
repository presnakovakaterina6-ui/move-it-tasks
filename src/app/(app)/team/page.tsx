import { TeamBoard } from "@/components/tasks/TeamBoard";
import { TaskStoreProvider } from "@/components/tasks/store";
import { toPublic } from "@/lib/team";
import { requireAdmin } from "@/server/auth";
import { timezone, todayLocal } from "@/server/config";
import { publicTeam } from "@/server/page-data";
import { listBlocks, listTasks } from "@/server/tasks";

export default async function TeamPage() {
  const person = await requireAdmin();
  const [tasks, blocks] = await Promise.all([listTasks(), listBlocks()]);
  return (
    <TaskStoreProvider initialTasks={tasks} viewer={toPublic(person)} team={publicTeam()} today={todayLocal()} tz={timezone()} blocks={blocks}>
      <TeamBoard />
    </TaskStoreProvider>
  );
}
