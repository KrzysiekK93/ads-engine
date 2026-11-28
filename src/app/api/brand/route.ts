import { z } from "zod";
import { DEMO_BRAND } from "@/lib/demo";
import { extractBrandKit } from "@/lib/pipeline";
import { handler } from "@/lib/route";
import { fetchPage } from "@/lib/web";

export const maxDuration = 120;

const Body = z
  .object({ url: z.string().url().optional(), text: z.string().max(200_000).optional() })
  .refine((b) => b.url || b.text, "Provide a URL or brand text");

export const POST = handler(Body, async ({ url, text }, access) => {
  if (!access.llm) return { brand: DEMO_BRAND, demo: true };

  const parts: string[] = [];
  if (url) parts.push(`Page: ${url}\n${(await fetchPage(url)).text}`);
  if (text) parts.push(`Notes / brand book:\n${text}`);
  return { brand: await extractBrandKit(parts.join("\n\n---\n\n")), demo: false };
});
