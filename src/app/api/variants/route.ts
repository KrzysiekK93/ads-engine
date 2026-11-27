import { z } from "zod";
import { claudeEnabled } from "@/lib/config";
import { demoVariants } from "@/lib/demo";
import { MARKETS } from "@/lib/markets";
import { generateVariants } from "@/lib/pipeline";
import { handler } from "@/lib/route";
import { BrandKitSchema } from "@/lib/schemas";
import type { MarketCode } from "@/lib/types";

export const maxDuration = 300;

const Body = z.object({
  brand: BrandKitSchema,
  markets: z.array(z.enum(Object.keys(MARKETS) as [MarketCode, ...MarketCode[]])).min(1).max(5),
  duration: z.union([z.literal(15), z.literal(30)]),
  count: z.number().int().min(1).max(5),
});

export const POST = handler(Body, async ({ brand, markets, duration, count }) => {
  if (!claudeEnabled()) {
    return { variants: markets.flatMap((m) => demoVariants(m, duration, count)) };
  }
  // One copywriter call per market, in parallel.
  const perMarket = await Promise.all(
    markets.map((market) => generateVariants({ brand, market, duration, count })),
  );
  return { variants: perMarket.flat() };
});
