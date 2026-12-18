"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

export function LoginForm({ names }: { names: string[] }) {
  const router = useRouter();
  const [name, setName] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pinRef = useRef<HTMLInputElement>(null);

  async function submit(value: string) {
    if (!name || value.length !== 4 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, pin: value }),
      });
      if (res.ok) {
        router.replace("/");
        router.refresh();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "PIN не подошёл");
      setPin("");
      pinRef.current?.focus();
    } catch {
      setError("Нет связи с сервером. Проверьте интернет и попробуйте ещё раз");
    } finally {
      setBusy(false);
    }
  }

  if (!name) {
    return (
      <div className="flex flex-col gap-4">
        <p className="label-caps text-center">Кто ты</p>
        <ul className="flex flex-col gap-2">
          {names.map((n) => (
            <li key={n}>
              <button
                type="button"
                className="btn serif min-h-14 w-full text-[24px] font-medium"
                onClick={() => {
                  setName(n);
                  setError(null);
                }}
              >
                {n}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col items-center gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(pin);
      }}
    >
      <p className="serif text-[32px] leading-none">{name}</p>
      <label htmlFor="pin" className="label-caps">
        PIN — 4 цифры
      </label>
      <input
        id="pin"
        ref={pinRef}
        className="field mono w-48 text-center text-[28px] tracking-[0.5em]"
        type="password"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={4}
        autoFocus
        value={pin}
        disabled={busy}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "pin-error" : undefined}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, "").slice(0, 4);
          setPin(v);
          if (v.length === 4) void submit(v);
        }}
      />
      <p id="pin-error" role="alert" className="min-h-6 text-center">
        {error}
      </p>
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={pin.length !== 4 || busy}>
          {busy ? "Входим…" : "Войти"}
        </button>
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => {
            setName(null);
            setPin("");
            setError(null);
          }}
        >
          Другое имя
        </button>
      </div>
    </form>
  );
}
