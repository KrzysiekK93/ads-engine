import { WORDS_PER_SECOND } from "./markets";
import type { BrandKit, JudgeScore } from "./schemas";
import type { AdVariant, CheckResult } from "./types";

/** Count words the way a voice actor would read them (numbers count as words). */
export function wordCount(text: string): number {
  return text.trim().split(/\s+/u).filter(Boolean).length;
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Seconds of voice-over the script should take, from the per-language speaking rate. */
export function estimateSeconds(variant: Pick<AdVariant, "script" | "market">): number {
  return wordCount(variant.script) / WORDS_PER_SECOND[variant.market];
}

const fitsSlot = (seconds: number, slot: number) => seconds >= slot * 0.7 && seconds <= slot * 1.1;

/**
 * Cheap, deterministic checks that run on every variant before anything is
 * spent on audio. They catch the failures an LLM judge is bad at noticing
 * (length, exact phrases) and cost nothing.
 */
export function runChecks(
  variant: Pick<AdVariant, "script" | "hook" | "cta" | "market" | "duration">,
  brand: Pick<BrandKit, "brandName" | "dontSay">,
): CheckResult[] {
  const words = wordCount(variant.script);
  const estSeconds = estimateSeconds(variant);
  const fits = fitsSlot(estSeconds, variant.duration);

  const hookWords = wordCount(variant.hook);
  const script = normalize(variant.script);

  const ctaPresent = script.includes(normalize(variant.cta));
  const brandPresent = script.includes(normalize(brand.brandName));

  // Only short phrases are checkable by substring; long "don't" rules are left to the judge.
  const banned = brand.dontSay
    .filter((p) => wordCount(p) <= 4)
    .filter((p) => normalize(p).length > 2 && script.includes(normalize(p)));

  return [
    {
      id: "duration",
      label: `Fits ${variant.duration}s`,
      pass: fits,
      detail: `${words} words ≈ ${estSeconds.toFixed(1)}s of voice-over`,
    },
    {
      id: "hook",
      label: "Hook ≤ 3s",
      pass: hookWords <= 12,
      detail: `${hookWords} words in the hook`,
    },
    {
      id: "cta",
      label: "CTA in script",
      pass: ctaPresent,
      detail: ctaPresent ? `"${variant.cta}"` : `CTA "${variant.cta}" not found verbatim`,
    },
    {
      id: "brand",
      label: "Brand named",
      pass: brandPresent,
      detail: brandPresent ? brand.brandName : `"${brand.brandName}" never said out loud`,
    },
    {
      id: "dontSay",
      label: "No banned phrases",
      pass: banned.length === 0,
      detail: banned.length ? `Uses: ${banned.join(", ")}` : "Clean",
    },
  ];
}

/** Combine rule checks (40%) and the LLM judge (60%) into a 0-1 score. */
export function combineScore(checks: CheckResult[], judge: JudgeScore | null): number {
  const rule = checks.filter((c) => c.pass).length / checks.length;
  if (!judge) return rule;
  const clamp = (n: number) => Math.min(5, Math.max(1, n));
  const j = (clamp(judge.brandFit) + clamp(judge.hookStrength) + clamp(judge.localization) - 3) / 12;
  return Math.round((0.4 * rule + 0.6 * j) * 100) / 100;
}

/**
 * The check that replaces the estimate once real audio exists: the measured
 * length of the generated voice-over against the slot.
 */
export function audioDurationCheck(
  variant: Pick<AdVariant, "script" | "market" | "duration">,
  measuredSeconds: number,
): CheckResult {
  const est = estimateSeconds(variant);
  const error = est > 0 ? measuredSeconds / est - 1 : 0;
  return {
    id: "audio",
    label: `Audio ${measuredSeconds.toFixed(1)}s`,
    pass: fitsSlot(measuredSeconds, variant.duration),
    detail: `Measured ${measuredSeconds.toFixed(1)}s vs. ${est.toFixed(1)}s estimated (${error >= 0 ? "+" : ""}${Math.round(error * 100)}%)`,
  };
}

/** Add or replace the measured-audio check and recompute the score. */
export function withMeasuredAudio<V extends Pick<AdVariant, "script" | "market" | "duration" | "evaluation">>(
  variant: V,
  measuredSeconds: number,
): V {
  if (!variant.evaluation) return variant;
  const checks = [
    ...variant.evaluation.checks.filter((c) => c.id !== "audio"),
    audioDurationCheck(variant, measuredSeconds),
  ];
  return {
    ...variant,
    evaluation: { ...variant.evaluation, checks, score: combineScore(checks, variant.evaluation.judge) },
  };
}

export interface RateCalibration {
  market: AdVariant["market"];
  samples: number;
  /** Measured / estimated duration, averaged. Above 1 means the voice is slower than assumed. */
  ratio: number;
  assumedWps: number;
  suggestedWps: number;
}

/**
 * Compare measured audio with the word-rate estimate per market. This is the
 * feedback that should tune WORDS_PER_SECOND, and with it the copywriter's
 * word budget, for a given voice.
 */
export function calibrateSpeakingRate(
  samples: { script: string; market: AdVariant["market"]; measuredSeconds: number }[],
): RateCalibration[] {
  const byMarket = new Map<AdVariant["market"], number[]>();
  for (const s of samples) {
    const est = estimateSeconds(s);
    if (est <= 0 || s.measuredSeconds <= 0) continue;
    byMarket.set(s.market, [...(byMarket.get(s.market) ?? []), s.measuredSeconds / est]);
  }
  return [...byMarket].map(([market, ratios]) => {
    const ratio = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    const assumedWps = WORDS_PER_SECOND[market];
    return {
      market,
      samples: ratios.length,
      ratio,
      assumedWps,
      suggestedWps: Math.round((assumedWps / ratio) * 100) / 100,
    };
  });
}
