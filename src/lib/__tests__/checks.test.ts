import { describe, expect, it } from "vitest";
import { audioDurationCheck, calibrateSpeakingRate, combineScore, runChecks, wordCount } from "../checks";

const brand = { brandName: "Brewly", dontSay: ["guaranteed", "cheap", "never claim it is the best coffee in the world"] };

const byId = (checks: ReturnType<typeof runChecks>) => Object.fromEntries(checks.map((c) => [c.id, c.pass]));

describe("runChecks", () => {
  const good = {
    market: "en-US" as const,
    duration: 15 as const,
    hook: "Your daily latte costs you over a thousand dollars a year.",
    script:
      "Your daily latte costs you over a thousand dollars a year. Brewly sends freshly roasted beans to your door for less than a dollar a cup. Same café taste, your kitchen. Try Brewly today.",
    cta: "Try Brewly today.",
  };

  it("passes a well-formed script", () => {
    expect(byId(runChecks(good, brand))).toEqual({ duration: true, hook: true, cta: true, brand: true, dontSay: true });
  });

  it("flags banned phrases regardless of case and accents", () => {
    const res = byId(runChecks({ ...good, script: good.script + " Freshness GUARANTEED!" }, brand));
    expect(res.dontSay).toBe(false);
  });

  it("flags scripts too long for the slot", () => {
    const long = { ...good, script: Array(80).fill("word").join(" ") + " Brewly. Try Brewly today." };
    expect(byId(runChecks(long, brand)).duration).toBe(false);
  });

  it("matches the CTA despite punctuation differences", () => {
    expect(byId(runChecks({ ...good, cta: "try brewly today" }, brand)).cta).toBe(true);
  });

  it("matches the brand name in Polish copy with diacritics around it", () => {
    const pl = {
      market: "pl-PL" as const,
      duration: 15 as const,
      hook: "Kawa z półki często ma kilka miesięcy.",
      script: "Kawa z półki często ma kilka miesięcy. W Brewly palimy ją po zamówieniu i wysyłamy w dwa dni. Poczujesz różnicę od pierwszej filiżanki. Zamów Brewly.",
      cta: "Zamów Brewly.",
    };
    expect(byId(runChecks(pl, brand))).toMatchObject({ brand: true, cta: true, duration: true });
  });
});

describe("combineScore", () => {
  it("is 1 for perfect checks and judge", () => {
    const checks = [{ id: "x", label: "", pass: true, detail: "" }];
    expect(combineScore(checks, { brandFit: 5, hookStrength: 5, localization: 5, notes: "" })).toBe(1);
  });
  it("falls back to rule checks without a judge", () => {
    const checks = [
      { id: "x", label: "", pass: true, detail: "" },
      { id: "y", label: "", pass: false, detail: "" },
    ];
    expect(combineScore(checks, null)).toBe(0.5);
  });
});

describe("wordCount", () => {
  it("counts words", () => expect(wordCount("  one two\nthree ")).toBe(3));
});

describe("measured audio", () => {
  const v = {
    script: Array(30).fill("słowo").join(" "), // 30 words at 2.1 w/s ≈ 14.3s
    market: "pl-PL" as const,
    duration: 15 as const,
  };

  it("fails a clip that overruns the slot even when the estimate fit", () => {
    const check = audioDurationCheck(v, 17.5);
    expect(check.pass).toBe(false);
    expect(check.detail).toMatch(/\+23%/);
  });

  it("suggests a slower words-per-second rate when the voice reads slower than assumed", () => {
    const [cal] = calibrateSpeakingRate([{ ...v, measuredSeconds: 15.7 }]);
    expect(cal.ratio).toBeCloseTo(1.1, 2);
    expect(cal.suggestedWps).toBeCloseTo(1.91, 2);
  });
});
