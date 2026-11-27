import type { ReactNode } from "react";

export function Section(props: {
  step: number;
  title: string;
  subtitle: string;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <section
      className={`rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm transition-opacity dark:border-zinc-800 dark:bg-zinc-900 ${
        props.disabled ? "pointer-events-none opacity-40" : ""
      }`}
    >
      <header className="mb-5 flex items-baseline gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900">
          {props.step}
        </span>
        <div>
          <h2 className="text-lg font-semibold">{props.title}</h2>
          <p className="text-sm text-zinc-500">{props.subtitle}</p>
        </div>
      </header>
      {props.children}
    </section>
  );
}

export function Button(props: {
  onClick: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "ghost";
  children: ReactNode;
}) {
  const base =
    "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50";
  const styles =
    props.variant === "ghost"
      ? "border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
      : "bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200";
  return (
    <button className={`${base} ${styles}`} onClick={props.onClick} disabled={props.disabled || props.loading}>
      {props.loading && <Spinner />}
      {props.children}
    </button>
  );
}

export function Spinner() {
  return <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />;
}

export function Chip({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "bad" }) {
  const tones = {
    neutral: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
    good: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    bad: "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  };
  return <span className={`inline-block rounded-md px-2 py-0.5 text-xs ${tones[tone]}`}>{children}</span>;
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-950 dark:text-rose-300">
      {message}
    </p>
  );
}
