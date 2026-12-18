"use client";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  console.error("[ui:global]", error.digest ?? "", error.message);
  return (
    <html lang="ru">
      <body style={{ background: "#f5f2eb", color: "#1a1917", fontFamily: "system-ui, sans-serif", padding: 24 }}>
        <p style={{ fontSize: 28, fontFamily: "Georgia, serif" }}>Не получилось открыть страницу.</p>
        <p style={{ color: "#6e6a62" }}>Данные в Notion в порядке. Попробуйте ещё раз.</p>
        <button type="button" onClick={() => reset()} style={{ minHeight: 44, padding: "0 16px", border: "1px solid #1a1917", background: "#1a1917", color: "#fbf9f4" }}>
          Повторить
        </button>
      </body>
    </html>
  );
}
