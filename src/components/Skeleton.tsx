import { SlowNotice } from "./SlowNotice";

/** Скелетон строк тонкими линиями, без спиннеров. */
export function Skeleton({ rows = 6, title = true }: { rows?: number; title?: boolean }) {
  return (
    <div aria-busy="true" aria-label="Загружаем" className="flex flex-col gap-8 py-6">
      {title && (
        <div className="flex flex-col gap-3">
          <div className="skeleton-line w-2/3" />
          <div className="skeleton-line w-1/3" />
        </div>
      )}
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex flex-col gap-3">
          <div className="skeleton-line" style={{ width: `${88 - ((i * 13) % 30)}%` }} />
          <div className="skeleton-line w-1/4" />
        </div>
      ))}
      <SlowNotice />
    </div>
  );
}
