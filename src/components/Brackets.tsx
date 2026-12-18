/** Тонкие скобки любой высоты — главный мотив интерфейса. */
export function Paren({ side, className = "" }: { side: "left" | "right"; className?: string }) {
  const d = side === "left" ? "M11 1 Q 1 50 11 99" : "M1 1 Q 11 50 1 99";
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 12 100"
      preserveAspectRatio="none"
      className={`w-3 shrink-0 self-stretch text-ink ${className}`}
    >
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function BracketFrame({
  children,
  className = "",
  innerClassName = "",
}: {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
}) {
  return (
    <span className={`inline-flex items-stretch ${className}`}>
      <Paren side="left" />
      <span className={`flex flex-col items-center justify-center px-3 ${innerClassName}`}>{children}</span>
      <Paren side="right" />
    </span>
  );
}

/** Пустое состояние: «( )» по центру и одна строка под ним. */
export function EmptyBrackets({ text, inner }: { text: string; inner?: string }) {
  return (
    <div className="flex flex-col items-center gap-4 py-14 text-center">
      <BracketFrame innerClassName="h-20 min-w-12">
        {inner ? <span className="serif text-3xl">{inner}</span> : <span className="sr-only">пусто</span>}
      </BracketFrame>
      <p className="text-ink-soft">{text}</p>
    </div>
  );
}
