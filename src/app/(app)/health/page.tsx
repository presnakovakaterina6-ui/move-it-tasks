import { RefreshButton } from "@/components/RefreshButton";
import { requireAdmin } from "@/server/auth";
import { runHealthChecks } from "@/server/health";

export default async function HealthPage() {
  await requireAdmin();
  const checks = await runHealthChecks();
  const bad = checks.filter((c) => !c.ok).length;
  return (
    <div className="flex max-w-3xl flex-col gap-8 pt-6 pb-8 lg:pt-10">
      <header className="flex flex-col gap-3">
        <h1 className="serif text-[46px] leading-none font-medium lg:text-[80px]">состояние</h1>
        <p className="mono text-[13px] text-ink-soft">
          {bad === 0 ? `всё в порядке · проверок ${checks.length}` : `нужно поправить: ${bad} · проверок ${checks.length}`}
        </p>
      </header>
      <ul className="flex flex-col divide-y divide-line border-y border-line">
        {checks.map((c, i) => (
          <li key={i} className="flex gap-3 py-3">
            {c.ok ? (
              <span className="mono w-5 shrink-0 text-ink-soft" aria-label="в порядке">
                ✓
              </span>
            ) : (
              <span className="flex w-5 shrink-0 justify-center pt-[7px]" aria-label="нужно поправить">
                <span className="dot" />
              </span>
            )}
            <div className="flex flex-col gap-0.5">
              <span className={c.ok ? "" : "font-medium"}>{c.label}</span>
              {c.hint && <span className="text-[14px] text-ink-soft">{c.hint}</span>}
            </div>
          </li>
        ))}
      </ul>
      <RefreshButton>Проверить ещё раз</RefreshButton>
    </div>
  );
}
