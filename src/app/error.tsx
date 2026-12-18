"use client";

import { ErrorView } from "@/components/ErrorView";

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-4">
      <ErrorView error={error} reset={reset} />
    </main>
  );
}
