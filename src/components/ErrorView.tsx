"use client";

import { useEffect } from "react";

/** Ошибка сегмента: человеческая фраза и «Повторить». Код ошибки — только в консоль. */
export function ErrorView({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[ui]", error.digest ?? "", error.message);
  }, [error]);
  const known = error.message && /[а-яё]/i.test(error.message) && !error.digest;
  return (
    <div className="flex flex-col items-start gap-4 py-12" role="alert">
      <p className="serif text-3xl leading-tight">Не получилось загрузить.</p>
      <p className="max-w-prose text-ink-soft">
        {known ? error.message : "Notion не ответил или ответил с ошибкой. Данные в Notion в порядке — попробуйте ещё раз."}
      </p>
      <button type="button" className="btn btn-primary" onClick={() => reset()}>
        Повторить
      </button>
    </div>
  );
}
