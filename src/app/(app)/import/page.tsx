import { ImportTasks } from "@/components/admin/ImportTasks";
import { requireAdmin } from "@/server/auth";

export default async function ImportPage() {
  await requireAdmin();
  return (
    <div className="flex max-w-4xl flex-col gap-8 pt-6 pb-8 lg:pt-10">
      <header className="flex flex-col gap-3">
        <h1 className="serif text-[46px] leading-none font-medium lg:text-[80px]">импорт задач</h1>
        <div className="flex flex-col gap-2 text-[15px] text-ink-soft">
          <p>
            Из Notion: откройте базу задач → «•••» справа сверху → Export → формат «Markdown &amp; CSV» → Export. Скачается
            zip-архив: распакуйте его и выберите здесь файл <span className="mono text-[13px]">.csv</span> (если их два —
            тот, что заканчивается на <span className="mono text-[13px]">_all.csv</span>).
          </p>
          <p>
            Подходит и своя таблица в markdown с колонками «Задача | Статус | Тип | Блок | Кто | Срок | Комментарий». Сначала
            дашборд покажет, что создастся и что обновится, — в базе ничего не меняется, пока не нажмёте «Импортировать».
            Повторный импорт того же файла дублей не создаёт.
          </p>
        </div>
      </header>
      <ImportTasks />
    </div>
  );
}
