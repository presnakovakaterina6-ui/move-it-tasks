"use client";

import { useState } from "react";

export function Section({
  title,
  count,
  collapsible = false,
  defaultOpen = true,
  accent = false,
  children,
}: {
  title: string;
  count?: number;
  collapsible?: boolean;
  defaultOpen?: boolean;
  accent?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const heading = (
    <span className="flex items-center gap-2">
      {accent && <span className="dot" aria-hidden="true" />}
      <span className="label-caps text-ink">{title}</span>
      {count != null && <span className="mono text-[12px] text-ink-soft">[{String(count).padStart(2, "0")}]</span>}
    </span>
  );
  return (
    <section className="flex flex-col gap-3">
      {collapsible ? (
        <h2>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="flex min-h-11 w-full items-center justify-between gap-2 border-b border-line text-left"
          >
            {heading}
            <span className="mono text-[12px] text-ink-soft">{open ? "свернуть" : "показать"}</span>
          </button>
        </h2>
      ) : (
        <h2 className="flex min-h-11 items-center border-b border-line">{heading}</h2>
      )}
      {(!collapsible || open) && <div className="flex flex-col gap-3">{children}</div>}
    </section>
  );
}
