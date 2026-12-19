import { GoalsEditor } from "@/components/admin/GoalsEditor";
import { requireAdmin } from "@/server/auth";
import { todayLocal } from "@/server/config";
import { listGoals } from "@/server/metrics";

export default async function GoalsPage() {
  await requireAdmin();
  const goals = await listGoals();
  return (
    <div className="flex max-w-3xl flex-col gap-8 pt-6 pb-8 lg:pt-10">
      <header className="flex flex-col gap-3">
        <h1 className="serif text-[46px] leading-none font-medium lg:text-[80px]">цели месяца</h1>
        <p className="text-[15px] text-ink-soft">
          По этим целям экран «Цифры» строит план-факт. Неделя попадает в период, если её понедельник внутри дат.
        </p>
      </header>
      <GoalsEditor goals={goals} today={todayLocal()} />
    </div>
  );
}
