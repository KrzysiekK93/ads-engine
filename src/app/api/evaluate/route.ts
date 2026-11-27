import { z } from "zod";
import { combineScore, runChecks } from "@/lib/checks";
import { claudeEnabled } from "@/lib/config";
import { demoJudge } from "@/lib/demo";
import { judgeVariant } from "@/lib/pipeline";
import { handler } from "@/lib/route";
import { AdVariantSchema, BrandKitSchema } from "@/lib/schemas";
import type { AdVariant, Evaluation } from "@/lib/types";

export const maxDuration = 300;

const VariantBody = AdVariantSchema.extend({
  id: z.string(),
  market: z.enum(["en-US", "pl-PL", "de-DE", "es-ES", "fr-FR"]),
  duration: z.union([z.literal(15), z.literal(30)]),
});

const Body = z.object({ brand: BrandKitSchema, variants: z.array(VariantBody).min(1).max(25) });

export const POST = handler(Body, async ({ brand, variants }) => {
  const evaluations: Record<string, Evaluation> = {};

  await Promise.all(
    variants.map(async (v: AdVariant) => {
      const checks = runChecks(v, brand);
      let judge = null;
      try {
        judge = claudeEnabled() ? await judgeVariant(brand, v) : demoJudge(v);
      } catch (err) {
        // A failed judge shouldn't sink the batch; rule checks still stand.
        console.error(`Judge failed for ${v.id}`, err);
      }
      evaluations[v.id] = { checks, judge, score: combineScore(checks, judge) };
    }),
  );

  return { evaluations };
});
