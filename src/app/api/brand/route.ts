import { z } from "zod";
import { DEMO_BRAND } from "@/lib/demo";
import { extractBrandKit } from "@/lib/pipeline";
import { BadRequestError, handler } from "@/lib/route";
import { fetchPage } from "@/lib/web";

export const maxDuration = 120;

// Inputs are only required on the live path: demo mode ignores them, so an
// empty or half-typed form must still load the demo brand.
const Body = z.object({
  url: z.string().max(2000).optional(),
  text: z.string().max(200_000).optional(),
});

/** Accept "brand.com" as well as full URLs; reject anything that isn't one. */
function normalizeUrl(input: string): string {
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : `https://${input}`;
  try {
    return new URL(candidate).toString();
  } catch {
    throw new BadRequestError(`"${input}" is not a valid URL`);
  }
}

export const POST = handler(Body, async (body, access) => {
  if (!access.llm) return { brand: DEMO_BRAND, demo: true };

  const url = body.url?.trim();
  const text = body.text?.trim();
  if (!url && !text) throw new BadRequestError("Provide a URL or brand text");

  const parts: string[] = [];
  if (url) {
    const normalized = normalizeUrl(url);
    parts.push(`Page: ${normalized}\n${(await fetchPage(normalized)).text}`);
  }
  if (text) parts.push(`Notes / brand book:\n${text}`);
  return { brand: await extractBrandKit(parts.join("\n\n---\n\n")), demo: false };
});
