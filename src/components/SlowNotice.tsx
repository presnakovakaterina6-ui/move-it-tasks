"use client";

import { useEffect, useState } from "react";

/** Если загрузка дольше 8 секунд — спокойная подсказка. */
export function SlowNotice({ afterMs = 8000 }: { afterMs?: number }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), afterMs);
    return () => clearTimeout(t);
  }, [afterMs]);
  if (!slow) return null;
  return (
    <p className="text-ink-soft" role="status">
      Сервер отвечает медленно, ждём…
    </p>
  );
}
