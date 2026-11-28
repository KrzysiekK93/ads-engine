import { z } from "zod";
import { researchCompetitors } from "@/lib/agent/competitors";
import { demoCompetitors } from "@/lib/demo";
import { handler } from "@/lib/route";
import { BrandKitSchema } from "@/lib/schemas";

export const maxDuration = 300;

const Body = z.object({
  brand: BrandKitSchema,
  urls: z.array(z.string().url()).min(1).max(3),
});

/** Run the competitor research agent; returns the report and the agent's step trace. */
export const POST = handler(Body, async ({ brand, urls }, access) => {
  if (!access.llm) return demoCompetitors();
  return researchCompetitors(brand, urls);
});
