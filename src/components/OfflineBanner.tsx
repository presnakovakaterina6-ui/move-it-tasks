"use client";

import { useSyncExternalStore } from "react";

function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function OfflineBanner() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  if (online) return null;
  return (
    <div role="status" className="sticky top-0 z-50 flex items-center gap-2 border-b border-line bg-paper-raised px-4 py-2 text-sm">
      <span className="dot" aria-hidden="true" />
      Нет интернета. Отметки не сохранятся, пока связь не вернётся
    </div>
  );
}
