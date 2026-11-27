import "server-only";
import { generateObject } from "./llm";
import { MARKETS, WORDS_PER_SECOND } from "./markets";
import {
  BrandKitSchema,
  BriefSchema,
  JudgeBatchSchema,
  VariantSetSchema,
  VoicePickSchema,
  type BrandKit,
  type JudgeScore,
  type WeeklyBrief,
} from "./schemas";
import type { AdVariant, Duration, MarketCode } from "./types";

const MAX_SOURCE_CHARS = 60_000;

/** Fetch a page and reduce it to readable text for brand extraction. */
export async function fetchPageText(url: string): Promise<string> {
  const parsed = new URL(url);
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Only http(s) URLs are supported");

  const res = await fetch(parsed, {
    headers: { "user-agent": "ads-engine-demo/0.1" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Could not fetch ${url} (${res.status})`);
  const html = await res.text();

  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export async function extractBrandKit(source: string): Promise<BrandKit> {
  const truncated = source.length > MAX_SOURCE_CHARS;
  const text = truncated ? source.slice(0, MAX_SOURCE_CHARS) : source;

  return generateObject({
    schema: BrandKitSchema,
    effort: "medium",
    system:
      "You are a brand strategist at a performance marketing agency. You turn messy source material " +
      "(landing pages, brand books, notes) into a tight brand kit that copywriters and voice directors can follow. " +
      "Only state what the source supports; where it is silent, make the most conservative reasonable inference.",
    prompt:
      `Build a brand kit from this source material.${truncated ? " (The source was long; you are seeing the first part.)" : ""}\n\n` +
      `<source>\n${text}\n</source>`,
  });
}

export async function generateVariants(opts: {
  brand: BrandKit;
  market: MarketCode;
  duration: Duration;
  count: number;
}): Promise<AdVariant[]> {
  const { brand, market, duration, count } = opts;
  const m = MARKETS[market];
  const targetWords = Math.round(duration * WORDS_PER_SECOND[market] * 0.9);

  const result = await generateObject({
    schema: VariantSetSchema,
    effort: "high",
    system:
      `You are a senior performance copywriter native to ${m.label}, writing audio/video ad voice-overs in ${m.language}. ` +
      "You write for the ear: short sentences, no parentheses, no URLs, numbers written the way they are spoken. " +
      "You never translate English copy; you write for the local audience from the brand kit.",
    prompt:
      `<brand_kit>\n${JSON.stringify(brand, null, 2)}\n</brand_kit>\n\n` +
      `<market>\n${m.label} (${m.language}). ${m.notes}\n</market>\n\n` +
      `Write ${count} distinct ${duration}-second voice-over scripts, each about ${targetWords} words ` +
      `(the voice reads ~${WORDS_PER_SECOND[market]} words/second in ${m.language}). ` +
      "Each variant must use a different creative angle. Say the brand name out loud at least once. " +
      "End with a short CTA, and copy it into `cta` exactly as written in the script. " +
      "Respect every item in dontSay.",
  });

  return result.variants.slice(0, count).map((v, i) => ({
    ...v,
    id: `${market}-${duration}-${i + 1}-${Math.random().toString(36).slice(2, 7)}`,
    market,
    duration,
  }));
}

/**
 * Judge every variant of one market in a single call: one request per market
 * instead of one per script (matters on rate-limited free tiers), and the
 * judge scores more consistently when it sees the alternatives side by side.
 */
export async function judgeMarket(
  brand: BrandKit,
  market: MarketCode,
  variants: AdVariant[],
): Promise<Map<string, JudgeScore>> {
  const m = MARKETS[market];
  const result = await generateObject({
    schema: JudgeBatchSchema,
    effort: "low",
    maxTokens: 8000,
    system:
      `You are a strict creative director reviewing ad scripts for ${m.label}. ` +
      "You score honestly: 3 is competent, 5 is rare. You are fluent in " +
      `${m.language} and notice translated-sounding copy immediately. Score each script on its own merits.`,
    prompt:
      `<brand_kit>\n${JSON.stringify(brand, null, 2)}\n</brand_kit>\n\n` +
      variants
        .map(
          (v) =>
            `<script id="${v.id}" duration="${v.duration}s" angle="${v.angle}">\n${v.script}\n</script>`,
        )
        .join("\n\n") +
      "\n\nScore every script. Return one entry per script, with its id copied exactly.",
  });

  const known = new Set(variants.map((v) => v.id));
  return new Map(
    result.scores.filter((s) => known.has(s.id)).map(({ id, ...score }) => [id, score]),
  );
}

export async function pickVoice(
  brand: BrandKit,
  voices: { voiceId: string; name: string; description: string }[],
) {
  return generateObject({
    schema: VoicePickSchema,
    effort: "low",
    maxTokens: 2000,
    system: "You are a voice director casting voice-over talent for ads.",
    prompt:
      `Voice brief: ${brand.voiceBrief}\nBrand tone: ${brand.tone.join(", ")}\n\n` +
      `<voices>\n${voices.map((v) => `${v.voiceId} | ${v.name} | ${v.description}`).join("\n")}\n</voices>\n\n` +
      "Pick the single best voiceId from the list. The ads run in several languages, so prefer voices that suit multilingual delivery.",
  });
}

export interface BriefInput {
  brand: BrandKit;
  results: {
    market: MarketCode;
    angle: string;
    hook: string;
    evalScore: number;
    impressions: number;
    clicks: number;
    probBest: number;
  }[];
  liftVsEvenSplit: Record<string, number>;
}

export async function writeBrief(input: BriefInput): Promise<WeeklyBrief> {
  return generateObject({
    schema: BriefSchema,
    effort: "high",
    system:
      "You are the analyst behind an AI ads engine. You write the weekly brief a busy growth lead reads in two minutes. " +
      "Be specific, cite numbers, separate signal from noise (low-volume differences are not wins), and say when the " +
      "offline eval score disagreed with live performance.",
    prompt:
      `<brand>${input.brand.brandName}: ${input.brand.product}</brand>\n\n` +
      `<results>\n${JSON.stringify(input.results, null, 2)}\n</results>\n\n` +
      `<budget_allocation_lift_vs_even_split>\n${JSON.stringify(input.liftVsEvenSplit)}\n</budget_allocation_lift_vs_even_split>\n\n` +
      "Write this week's brief.",
  });
}
