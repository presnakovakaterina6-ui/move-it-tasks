"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function RefreshButton({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" className="btn self-start" disabled={pending} onClick={() => start(() => router.refresh())}>
      {pending ? "Проверяем…" : children}
    </button>
  );
}
