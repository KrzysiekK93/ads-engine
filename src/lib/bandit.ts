/**
 * Thompson-sampling budget allocation over ad variants, plus a market
 * simulator so the learning loop can be shown without a live ad account.
 *
 * Pure and seeded: same inputs -> same results, which keeps it testable.
 */

export interface Arm {
  id: string;
  market: string;
  /** Prior quality signal (0-1) from the evals. */
  score: number;
}

export interface ArmStats {
  id: string;
  market: string;
  impressions: number;
  clicks: number;
  trueCtr: number;
  /** Share of the market's impressions per simulated day. */
  shareByDay: number[];
  probBest: number;
}

export interface SimulationResult {
  /** "imported" = real delivery data from a CSV; no daily split, no hidden CTR. */
  source: "simulated" | "imported";
  days: number;
  arms: ArmStats[];
  /** Clicks we got vs. clicks an even split would have got. */
  liftVsEvenSplit: Record<string, number>;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;

function normal(rng: Rng) {
  const u = 1 - rng();
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Marsaglia–Tsang gamma sampler (shape >= 1, which always holds for Beta(1+a, 1+b)). */
function gamma(shape: number, rng: Rng): number {
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      x = normal(rng);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rng();
    if (u < 1 - 0.0331 * x ** 4) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

export function sampleBeta(a: number, b: number, rng: Rng) {
  const x = gamma(a, rng);
  const y = gamma(b, rng);
  return x / (x + y);
}

function binomial(n: number, p: number, rng: Rng) {
  // Normal approximation is fine at these volumes; clamp to a valid count.
  const mean = n * p;
  const sd = Math.sqrt(n * p * (1 - p));
  return Math.max(0, Math.min(n, Math.round(mean + sd * normal(rng))));
}

/**
 * Hidden "true" CTR for a variant. Better-scored variants tend to do better,
 * but with plenty of noise: evals are a prior, not the truth.
 */
export function trueCtrFor(score: number, rng: Rng, baseCtr = 0.012) {
  const quality = 0.6 + 0.8 * score;
  const noise = Math.exp(0.35 * normal(rng));
  return baseCtr * quality * noise;
}

/** Probability each arm has the highest CTR, by Monte Carlo over Beta posteriors. */
export function probBest(
  arms: { id: string; impressions: number; clicks: number }[],
  rng: Rng,
  draws = 2000,
): Map<string, number> {
  const wins = new Map(arms.map((s) => [s.id, 0]));
  if (arms.length === 0) return wins;
  for (let i = 0; i < draws; i++) {
    let best = arms[0];
    let bestDraw = -1;
    for (const s of arms) {
      const d = sampleBeta(1 + s.clicks, 1 + Math.max(0, s.impressions - s.clicks), rng);
      if (d > bestDraw) {
        bestDraw = d;
        best = s;
      }
    }
    wins.set(best.id, (wins.get(best.id) ?? 0) + 1);
  }
  for (const [id, n] of wins) wins.set(id, n / draws);
  return wins;
}

export function simulate(
  arms: Arm[],
  opts: { days?: number; dailyImpressions?: number; batch?: number; seed?: number } = {},
): SimulationResult {
  const { days = 7, dailyImpressions = 5000, batch = 250, seed = 42 } = opts;
  const rng = mulberry32(seed);

  const stats: ArmStats[] = arms.map((arm) => ({
    id: arm.id,
    market: arm.market,
    impressions: 0,
    clicks: 0,
    trueCtr: trueCtrFor(arm.score, rng),
    shareByDay: [],
    probBest: 0,
  }));

  const markets = [...new Set(arms.map((a) => a.market))];
  const liftVsEvenSplit: Record<string, number> = {};

  for (const market of markets) {
    const marketArms = stats.filter((s) => s.market === market);
    if (marketArms.length === 0) continue;

    for (let day = 0; day < days; day++) {
      const todays = new Map(marketArms.map((s) => [s.id, 0]));
      for (let served = 0; served < dailyImpressions; served += batch) {
        // Thompson sampling: each batch goes to the arm with the highest posterior draw.
        let best = marketArms[0];
        let bestDraw = -1;
        for (const s of marketArms) {
          const draw = sampleBeta(1 + s.clicks, 1 + s.impressions - s.clicks, rng);
          if (draw > bestDraw) {
            bestDraw = draw;
            best = s;
          }
        }
        best.impressions += batch;
        best.clicks += binomial(batch, best.trueCtr, rng);
        todays.set(best.id, (todays.get(best.id) ?? 0) + batch);
      }
      for (const s of marketArms) s.shareByDay.push((todays.get(s.id) ?? 0) / dailyImpressions);
    }

    const pBest = probBest(marketArms, rng);
    for (const s of marketArms) s.probBest = pBest.get(s.id) ?? 0;

    const total = days * dailyImpressions;
    const evenClicks = marketArms.reduce((sum, s) => sum + (total / marketArms.length) * s.trueCtr, 0);
    const gotClicks = marketArms.reduce((sum, s) => sum + s.clicks, 0);
    liftVsEvenSplit[market] = evenClicks > 0 ? gotClicks / evenClicks - 1 : 0;
  }

  return { source: "simulated", days, arms: stats, liftVsEvenSplit };
}
