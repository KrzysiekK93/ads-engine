import { z } from "zod";

/** Everything the engine knows about a brand. Extracted once, reused by every later step. */
export const BrandKitSchema = z.object({
  brandName: z.string(),
  product: z.string().describe("One sentence: what is being sold"),
  audience: z.string().describe("Who the ads are for, as specific as the source allows"),
  valueProps: z.array(z.string()).describe("3-5 concrete benefits, most important first"),
  tone: z.array(z.string()).describe("3-5 adjectives describing the brand voice"),
  doSay: z.array(z.string()).describe("Phrases, claims or themes the brand leans on"),
  dontSay: z.array(z.string()).describe("Claims, words or styles the brand must avoid"),
  voiceBrief: z
    .string()
    .describe("What the ideal voice-over sounds like: gender-neutral description of age, energy, accent, pacing"),
  musicBrief: z.string().describe("A short prompt for a background music bed matching the brand"),
});
export type BrandKit = z.infer<typeof BrandKitSchema>;

export const AdVariantSchema = z.object({
  angle: z.string().describe("Short label for the creative angle, e.g. 'pain point', 'social proof'"),
  hook: z.string().describe("The first sentence of the script, written to stop the scroll"),
  script: z.string().describe("The full voice-over script, including the hook and the CTA, in the market's language"),
  cta: z.string().describe("The call to action exactly as it appears in the script"),
  rationale: z.string().describe("One sentence, in English: why this should work in this market"),
});
export type AdVariantDraft = z.infer<typeof AdVariantSchema>;

export const VariantSetSchema = z.object({
  variants: z.array(AdVariantSchema),
});

export const JudgeSchema = z.object({
  brandFit: z.number().describe("Integer 1-5: does it sound like the brand and respect dontSay?"),
  hookStrength: z.number().describe("Integer 1-5: would the first sentence stop someone scrolling?"),
  localization: z.number().describe("Integer 1-5: does it read as written natively for this market, not translated?"),
  notes: z.string().describe("One or two sentences in English on the biggest weakness"),
});
export type JudgeScore = z.infer<typeof JudgeSchema>;

export const JudgeBatchSchema = z.object({
  scores: z.array(JudgeSchema.extend({ id: z.string().describe("The script id, copied exactly") })),
});

export const VoicePickSchema = z.object({
  voiceId: z.string(),
  reason: z.string(),
});

export const BriefSchema = z.object({
  headline: z.string().describe("One sentence summary of the week"),
  winners: z.array(z.string()).describe("What won in each market and why, one bullet per market"),
  learnings: z.array(z.string()).describe("Cross-market patterns worth acting on"),
  nextExperiments: z.array(z.string()).describe("3 concrete experiments for next week, each with a hypothesis"),
});
export type WeeklyBrief = z.infer<typeof BriefSchema>;

/** One decision of the research agent: read another page, or stop. */
export const AgentStepSchema = z.object({
  reasoning: z.string().describe("One sentence: what you know so far and what is still missing"),
  action: z.enum(["fetch_page", "finish"]),
  url: z.string().describe("For fetch_page: a URL from the allowed list or from links you have seen. Empty for finish."),
});

export const CompetitorReportSchema = z.object({
  competitors: z.array(
    z.object({
      name: z.string(),
      url: z.string(),
      positioning: z.string().describe("One sentence: how they pitch themselves"),
      angles: z.array(z.string()).describe("Creative angles and hooks they lean on"),
      claims: z.array(z.string()).describe("Concrete claims, offers or prices, quoted or close to it"),
    }),
  ),
  whitespace: z
    .array(z.string())
    .describe("Angles nobody here is using that fit our brand kit, each with one line of why"),
  sources: z.array(z.string()).describe("URLs of the pages the findings are based on"),
});
export type CompetitorReport = z.infer<typeof CompetitorReportSchema>;
