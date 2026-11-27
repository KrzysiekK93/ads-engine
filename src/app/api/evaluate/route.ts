import { z } from "zod";
import { combineScore, runChecks } from "@/lib/checks";
import { llmEnabled } from "@/lib/config";
import { demoJudge } from "@/lib/demo";
import { judgeMarket } from "@/lib/pipeline";
import { handler } from "@/lib/route";
import { AdVariantSchema, BrandKitSchema, type JudgeScore } from "@/lib/schemas";
import type { AdVariant, Evaluation } from "@/lib/types";

export const maxDuration = 300;

const VariantBody = AdVariantSchema.extend({
  id: z.string(),
  market: z.enum(["en-US", "pl-PL", "de-DE", "es-ES", "fr-FR"]),
  duration: z.union([z.literal(15), z.literal(30)]),
});

const Body = z.object({ brand: BrandKitSchema, variants: z.array(VariantBody).min(1).max(25) });

export const POST = handler(Body, async ({ brand, variants }) => {
  const judges = new Map<string, JudgeScore>();

  if (llmEnabled()) {
    const markets = [...new Set(variants.map((v) => v.market))];
    await Promise.all(
      markets.map(async (market) => {
        try {
          const scores = await judgeMarket(brand, market, variants.filter((v) => v.market === market));
          for (const [id, score] of scores) judges.set(id, score);
        } catch (err) {
          // A failed judge shouldn't sink the batch; rule checks still stand.
          console.error(`Judge failed for ${market}`, err);
        }
      }),
    );
  } else {
    for (const v of variants) judges.set(v.id, demoJudge(v));
  }

  const evaluations: Record<string, Evaluation> = {};
  for (const v of variants as AdVariant[]) {
    const checks = runChecks(v, brand);
    const judge = judges.get(v.id) ?? null;
    evaluations[v.id] = { checks, judge, score: combineScore(checks, judge) };
  }
  return { evaluations };
});
