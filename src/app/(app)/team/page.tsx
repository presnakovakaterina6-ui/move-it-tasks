import { TeamBoard } from "@/components/tasks/TeamBoard";
import { TaskStoreProvider } from "@/components/tasks/store";
import { TASK_PROP } from "@/lib/mapping";
import { toPublic } from "@/lib/team";
import { requireAdmin } from "@/server/auth";
import { timezone, todayLocal } from "@/server/config";
import { publicTeam } from "@/server/page-data";
import { loadSchema } from "@/server/schema";
import { listTasks } from "@/server/tasks";

export default async function TeamPage() {
  const person = await requireAdmin();
  const [tasks, schema] = await Promise.all([listTasks(), loadSchema("tasks")]);
  const blocks = schema.properties[TASK_PROP.block]?.options ?? [];
  return (
    <TaskStoreProvider initialTasks={tasks} viewer={toPublic(person)} team={publicTeam()} today={todayLocal()} tz={timezone()}>
      <TeamBoard blocks={blocks} />
    </TaskStoreProvider>
  );
}
