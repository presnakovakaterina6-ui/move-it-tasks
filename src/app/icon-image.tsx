import { ImageResponse } from "next/og";

/** Иконка приложения: коралловая точка в скобках на «бумаге». */
export function appIcon(size: number, padded = false) {
  const inset = padded ? size * 0.12 : 0;
  const s = size - inset * 2;
  return new ImageResponse(
    (
      <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", background: "#f5f2eb" }}>
        <svg width={s} height={s} viewBox="0 0 64 64">
          <path d="M22 12 Q 9 32 22 52" fill="none" stroke="#1a1917" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M42 12 Q 55 32 42 52" fill="none" stroke="#1a1917" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="32" cy="32" r="7" fill="#e2583e" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
