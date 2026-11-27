import { z } from "zod";
import { claudeEnabled } from "@/lib/config";
import { demoBrief } from "@/lib/demo";
import { writeBrief } from "@/lib/pipeline";
import { handler } from "@/lib/route";
import { BrandKitSchema } from "@/lib/schemas";

export const maxDuration = 180;

const Body = z.object({
  brand: BrandKitSchema,
  results: z.array(
    z.object({
      market: z.enum(["en-US", "pl-PL", "de-DE", "es-ES", "fr-FR"]),
      angle: z.string(),
      hook: z.string(),
      evalScore: z.number(),
      impressions: z.number(),
      clicks: z.number(),
      probBest: z.number(),
    }),
  ),
  liftVsEvenSplit: z.record(z.string(), z.number()),
});

export const POST = handler(Body, async (input) => {
  if (!claudeEnabled()) return { brief: demoBrief() };
  return { brief: await writeBrief(input) };
});
