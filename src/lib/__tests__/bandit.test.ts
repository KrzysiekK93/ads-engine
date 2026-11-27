import { describe, expect, it } from "vitest";
import { mulberry32, sampleBeta, simulate } from "../bandit";

describe("sampleBeta", () => {
  it("has the right mean", () => {
    const rng = mulberry32(1);
    const n = 20_000;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += sampleBeta(3, 7, rng);
    expect(sum / n).toBeCloseTo(0.3, 2);
  });
});

describe("simulate", () => {
  const arms = [
    { id: "a", market: "pl-PL", score: 0.2 },
    { id: "b", market: "pl-PL", score: 0.5 },
    { id: "c", market: "pl-PL", score: 0.9 },
    { id: "d", market: "de-DE", score: 0.5 },
  ];

  it("is deterministic for a seed", () => {
    expect(simulate(arms, { seed: 7 })).toEqual(simulate(arms, { seed: 7 }));
  });

  it("spends every impression and keeps markets separate", () => {
    const res = simulate(arms, { days: 5, dailyImpressions: 1000, batch: 100 });
    const pl = res.arms.filter((a) => a.market === "pl-PL");
    expect(pl.reduce((s, a) => s + a.impressions, 0)).toBe(5000);
    expect(res.arms.find((a) => a.id === "d")!.impressions).toBe(5000);
    for (const a of res.arms) {
      expect(a.shareByDay).toHaveLength(5);
    }
  });

  it("shifts budget towards the arm with the highest true CTR", () => {
    let converged = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const res = simulate(arms.slice(0, 3), { seed, days: 7 });
      const best = [...res.arms].sort((x, y) => y.trueCtr - x.trueCtr)[0];
      const lastDay = best.shareByDay[best.shareByDay.length - 1];
      if (lastDay >= 0.5) converged++;
    }
    // Thompson sampling should find the winner in the large majority of runs.
    expect(converged).toBeGreaterThanOrEqual(15);
  });

  it("beats an even split on average", () => {
    let total = 0;
    for (let seed = 1; seed <= 20; seed++) total += simulate(arms.slice(0, 3), { seed }).liftVsEvenSplit["pl-PL"];
    expect(total / 20).toBeGreaterThan(0);
  });
});
