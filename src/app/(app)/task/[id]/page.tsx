import Link from "next/link";
import { notFound } from "next/navigation";
import { TaskDetails } from "@/components/tasks/TaskPanel";
import { TaskStoreProvider } from "@/components/tasks/store";
import { UserFacingError } from "@/lib/errors";
import { toPublic } from "@/lib/team";
import { requirePerson } from "@/server/auth";
import { timezone, todayLocal } from "@/server/config";
import { publicTeam } from "@/server/page-data";
import { loadTaskFor } from "@/server/task-access";

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const person = await requirePerson();
  const { id } = await params;
  let task;
  try {
    task = await loadTaskFor(person, id);
  } catch (err) {
    if (err instanceof UserFacingError && err.kind === "not_found") notFound();
    throw err;
  }
  return (
    <TaskStoreProvider
      initialTasks={[task]}
      viewer={toPublic(person)}
      team={publicTeam()}
      today={todayLocal()}
      tz={timezone()}
      initialSelectedId={task.id}
      standalone
    >
      <div className="mx-auto flex max-w-2xl flex-col gap-6 py-6 lg:py-10">
        <Link href="/" className="text-[14px] text-ink-soft hover:text-ink">
          ← к моим задачам
        </Link>
        <div className="card p-5 lg:p-8">
          <TaskDetails task={task} />
        </div>
      </div>
    </TaskStoreProvider>
  );
}
