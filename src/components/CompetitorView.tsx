import type { CompetitorReport } from "@/lib/schemas";
import type { AgentStep } from "@/lib/types";

export function CompetitorView({ report, steps }: { report: CompetitorReport; steps: AgentStep[] }) {
  return (
    <div className="grid gap-4 text-sm">
      <details className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-950">
        <summary className="cursor-pointer font-medium">
          🕵️ Agent trace: {steps.filter((s) => s.action === "fetch_page").length} page reads, {steps.length} steps
        </summary>
        <ol className="mt-2 space-y-2">
          {steps.map((s, i) => (
            <li key={i} className="text-xs">
              <span className={s.ok ? "text-emerald-600" : "text-rose-600"}>{s.ok ? "✓" : "✗"}</span>{" "}
              <code>{s.action}</code> {s.url && <span className="break-all text-zinc-500">{s.url}</span>}
              <div className="text-zinc-600 dark:text-zinc-400">{s.reasoning}</div>
              {!s.ok && <div className="text-rose-600">{s.observation}</div>}
            </li>
          ))}
        </ol>
      </details>

      <div className="grid gap-3 md:grid-cols-2">
        {report.competitors.map((c) => (
          <div key={c.url} className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="font-semibold">{c.name}</div>
            <p className="text-zinc-600 dark:text-zinc-400">{c.positioning}</p>
            <p className="mt-2 text-xs">
              <b>Angles:</b> {c.angles.join(" · ")}
            </p>
            <p className="text-xs">
              <b>Claims:</b> {c.claims.join(" · ")}
            </p>
          </div>
        ))}
      </div>

      <div>
        <h3 className="mb-1 font-semibold">🎯 Whitespace for us</h3>
        <ul className="list-disc space-y-1 pl-5 text-zinc-700 dark:text-zinc-300">
          {report.whitespace.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
