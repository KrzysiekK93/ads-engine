import { z } from "zod";
import { demoBrief } from "@/lib/demo";
import { writeBrief } from "@/lib/pipeline";
import { handler } from "@/lib/route";
import { BrandKitSchema, CompetitorReportSchema } from "@/lib/schemas";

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
  dataSource: z.enum(["simulated", "imported"]).default("simulated"),
  competitors: CompetitorReportSchema.optional(),
});

export const POST = handler(Body, async (input, access) => {
  if (!access.llm) return { brief: demoBrief() };
  return { brief: await writeBrief(input) };
});
