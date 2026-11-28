/**
 * Offline eval: the same brand kits x markets through copywriting + judging,
 * reported as one comparable table per provider/model.
 *
 *   pnpm eval                                  # all cases, en-US/pl-PL/de-DE
 *   pnpm eval --cases=2 --markets=pl-PL        # a quick smoke run
 *   LLM_PROVIDER=gemini pnpm eval --judge=anthropic   # cross-model judge
 *
 * Writes evals/results/<provider>-<date>.{json,md}.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { combineScore, estimateSeconds, runChecks } from "../src/lib/checks";
import { llmProvider } from "../src/lib/config";
import { modelLabel, usage } from "../src/lib/llm";
import { generateVariants, judgeMarket } from "../src/lib/pipeline";
import type { AdVariant, MarketCode } from "../src/lib/types";
import { CASES } from "./cases";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v = "true"] = a.replace(/^--/, "").split("=");
    return [k, v];
  }),
);

const markets = (args.markets ?? "en-US,pl-PL,de-DE").split(",") as MarketCode[];
const cases = CASES.slice(0, Number(args.cases ?? CASES.length));
const count = Number(args.count ?? 3);
const duration = Number(args.duration ?? 15) as 15 | 30;
const judgeProvider = args.judge as "anthropic" | "gemini" | undefined;

interface Row {
  caseId: string;
  market: MarketCode;
  variantId: string;
  angle: string;
  estSeconds: number;
  checks: Record<string, boolean>;
  judge: { brandFit: number; hookStrength: number; localization: number } | null;
  score: number;
}

/** Provider errors can be kilobytes of JSON; keep the status and the first sentence. */
function shortError(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  const message = text.match(/"message":"([^"]+)/)?.[1] ?? text;
  return message.split(/(?<=\.)\s|\\n/)[0].slice(0, 200);
}

const isQuotaError = (err: unknown) => /\b429\b|RESOURCE_EXHAUSTED|rate limit|quota/i.test(String(err instanceof Error ? err.message : err));

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const pct = (x: number) => (Number.isNaN(x) ? "–" : `${Math.round(x * 100)}%`);
const fmt = (x: number, d = 2) => (Number.isNaN(x) ? "–" : x.toFixed(d));

async function main() {
  const provider = llmProvider();
  if (provider === "demo") {
    console.error("No LLM key found. Set GEMINI_API_KEY or ANTHROPIC_API_KEY in .env.");
    process.exit(1);
  }
  const label = modelLabel(provider);
  const judgeLabel = modelLabel(judgeProvider ?? provider);
  console.log(`Eval: ${label} writes, ${judgeLabel} judges. ${cases.length} brands x ${markets.length} markets x ${count} variants.\n`);

  const rows: Row[] = [];
  const failures: string[] = [];
  const started = Date.now();
  const latencies: number[] = [];

  let quotaHit = false;
  outer: for (const { id, brand } of cases) {
    for (const market of markets) {
      if (quotaHit) break outer;
      const t0 = Date.now();
      try {
        const variants: AdVariant[] = await generateVariants({ brand, market, duration, count });
        const judges = await judgeMarket(brand, market, variants, judgeProvider).catch((err) => {
          failures.push(`${id}/${market} judge: ${shortError(err)}`);
          return new Map();
        });
        for (const v of variants) {
          const checks = runChecks(v, brand);
          const judge = judges.get(v.id) ?? null;
          rows.push({
            caseId: id,
            market,
            variantId: v.id,
            angle: v.angle,
            estSeconds: Math.round(estimateSeconds(v) * 10) / 10,
            checks: Object.fromEntries(checks.map((c) => [c.id, c.pass])),
            judge: judge && { brandFit: judge.brandFit, hookStrength: judge.hookStrength, localization: judge.localization },
            score: combineScore(checks, judge),
          });
        }
        latencies.push(Date.now() - t0);
        console.log(`  ✓ ${id} ${market} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
      } catch (err) {
        failures.push(`${id}/${market}: ${shortError(err)}`);
        console.log(`  ✗ ${id} ${market}: ${shortError(err)}`);
        if (isQuotaError(err)) {
          quotaHit = true;
          console.log("\nProvider quota or rate limit reached; stopping the run. Free tiers: try --cases=2 --markets=pl-PL,de-DE.");
        }
      }
    }
  }

  const checkIds = ["duration", "hook", "cta", "brand", "dontSay"];
  const byMarket = (m: MarketCode) => rows.filter((r) => r.market === m);
  const summarize = (rs: Row[]) => ({
    n: rs.length,
    checks: Object.fromEntries(checkIds.map((c) => [c, mean(rs.map((r) => (r.checks[c] ? 1 : 0)))])),
    allChecks: mean(rs.map((r) => (checkIds.every((c) => r.checks[c]) ? 1 : 0))),
    brandFit: mean(rs.flatMap((r) => (r.judge ? [r.judge.brandFit] : []))),
    hookStrength: mean(rs.flatMap((r) => (r.judge ? [r.judge.hookStrength] : []))),
    localization: mean(rs.flatMap((r) => (r.judge ? [r.judge.localization] : []))),
    score: mean(rs.map((r) => r.score)),
  });

  if (rows.length === 0) {
    console.error("\nNo variants were scored, so no results were written.");
    process.exit(1);
  }

  const overall = summarize(rows);
  const perMarket = Object.fromEntries(markets.map((m) => [m, summarize(byMarket(m))]));
  const elapsed = (Date.now() - started) / 1000;
  const groups = cases.length * markets.length;

  const table = [
    `| | n | Fits slot | Hook ≤3s | CTA | Brand | No banned | All checks | Brand fit | Hook | Local | Score |`,
    `|---|---|---|---|---|---|---|---|---|---|---|---|`,
    ...[...markets.map((m) => [m, perMarket[m]] as const), ["**all**", overall] as const].map(
      ([name, s]) =>
        `| ${name} | ${s.n} | ${checkIds.map((c) => pct(s.checks[c])).join(" | ")} | ${pct(s.allChecks)} | ${fmt(s.brandFit, 1)} | ${fmt(s.hookStrength, 1)} | ${fmt(s.localization, 1)} | ${fmt(s.score)} |`,
    ),
  ].join("\n");

  const md = [
    `## ${label}${judgeProvider ? ` (judged by ${judgeLabel})` : ""}`,
    "",
    `${new Date().toISOString().slice(0, 10)} · ${cases.length} brands × ${markets.length} markets × ${count} variants · ${duration}s spots`,
    "",
    table,
    "",
    `- LLM calls: ${usage.calls} · tokens in/out: ${usage.inputTokens.toLocaleString()} / ${usage.outputTokens.toLocaleString()}`,
    `- Wall time: ${elapsed.toFixed(0)}s · median per brand×market: ${fmt(median(latencies) / 1000, 0)}s`,
    `- Failed groups: ${failures.length}/${groups}${quotaHit ? " (stopped early: provider quota)" : ""}${failures.length ? `\n${failures.map((f) => `  - ${f}`).join("\n")}` : ""}`,
    "",
  ].join("\n");

  mkdirSync("evals/results", { recursive: true });
  const stem = `evals/results/${provider}-${new Date().toISOString().slice(0, 10)}`;
  writeFileSync(`${stem}.md`, md);
  writeFileSync(
    `${stem}.json`,
    JSON.stringify({ label, judge: judgeLabel, args, overall, perMarket, usage, elapsedSeconds: elapsed, failures, rows }, null, 2),
  );

  console.log(`\n${md}\nSaved ${stem}.md and .json`);
}

function median(xs: number[]) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
