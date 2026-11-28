import type { SimulationResult } from "@/lib/bandit";
import { MARKETS } from "@/lib/markets";
import type { AdVariant, MarketCode } from "@/lib/types";

const PALETTE = ["#2563eb", "#f59e0b", "#10b981", "#e11d48", "#8b5cf6"];

export function SimulationView({ sim, variants }: { sim: SimulationResult; variants: AdVariant[] }) {
  const byId = new Map(variants.map((v) => [v.id, v]));
  const markets = [...new Set(sim.arms.map((a) => a.market))] as MarketCode[];

  return (
    <div className="grid gap-6">
      {markets.map((market) => {
        const arms = sim.arms.filter((a) => a.market === market);
        const lift = sim.liftVsEvenSplit[market] ?? 0;
        return (
          <div key={market} className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-semibold">
                {MARKETS[market].flag} {MARKETS[market].label}
              </h3>
              <span className="text-sm text-zinc-500">
                {sim.source === "imported" ? "Observed vs. an even split (est.)" : "Budget allocation vs. even split"}:{" "}
                <b className={lift >= 0 ? "text-emerald-600" : "text-rose-600"}>
                  {lift >= 0 ? "+" : ""}
                  {(lift * 100).toFixed(1)}% clicks
                </b>
              </span>
            </div>

            {sim.source === "simulated" && <ShareChart arms={arms} days={sim.days} />}

            <div className="overflow-x-auto">
              <table className="mt-3 w-full text-left text-sm">
                <thead className="text-xs uppercase text-zinc-500">
                  <tr>
                    <th className="py-1 pr-3">Variant</th>
                    <th className="py-1 pr-3 text-right">Eval</th>
                    <th className="py-1 pr-3 text-right">Impr.</th>
                    <th className="py-1 pr-3 text-right">CTR</th>
                    <th className="py-1 text-right">P(best)</th>
                  </tr>
                </thead>
                <tbody>
                  {arms.map((a, i) => {
                    const v = byId.get(a.id);
                    const ctr = a.impressions ? (a.clicks / a.impressions) * 100 : 0;
                    return (
                      <tr key={a.id} className="border-t border-zinc-100 dark:border-zinc-800">
                        <td className="py-1.5 pr-3">
                          <span
                            className="mr-2 inline-block h-2.5 w-2.5 rounded-sm"
                            style={{ background: PALETTE[i % PALETTE.length] }}
                          />
                          {v?.angle ?? a.id}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {v?.evaluation ? Math.round(v.evaluation.score * 100) : "–"}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{a.impressions.toLocaleString()}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{ctr.toFixed(2)}%</td>
                        <td className="py-1.5 text-right tabular-nums font-medium">{Math.round(a.probBest * 100)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Stacked bars: share of each day's impressions per variant. Shows the bandit converging. */
function ShareChart({ arms, days }: { arms: SimulationResult["arms"]; days: number }) {
  const w = 100 / days;
  return (
    <div>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-28 w-full" role="img" aria-label="Daily impression share per variant">
        {Array.from({ length: days }, (_, d) => {
          let y = 0;
          return arms.map((a, i) => {
            const h = (a.shareByDay[d] ?? 0) * 40;
            const rect = (
              <rect
                key={`${d}-${a.id}`}
                x={d * w + 0.6}
                y={y}
                width={w - 1.2}
                height={h}
                fill={PALETTE[i % PALETTE.length]}
              >
                <title>{`Day ${d + 1}: ${Math.round((a.shareByDay[d] ?? 0) * 100)}%`}</title>
              </rect>
            );
            y += h;
            return rect;
          });
        })}
      </svg>
      <div className="flex justify-between text-xs text-zinc-500">
        <span>Day 1</span>
        <span>Daily impression share</span>
        <span>Day {days}</span>
      </div>
    </div>
  );
}
