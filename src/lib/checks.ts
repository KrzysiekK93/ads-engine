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
  const estSeconds = words / WORDS_PER_SECOND[variant.market];
  const fits = estSeconds >= variant.duration * 0.7 && estSeconds <= variant.duration * 1.1;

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
