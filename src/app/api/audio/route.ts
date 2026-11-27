import { z } from "zod";
import { elevenLabsEnabled } from "@/lib/config";
import { synthesize } from "@/lib/elevenlabs";
import { handler } from "@/lib/route";

export const maxDuration = 120;

const Body = z.object({ text: z.string().min(1).max(2000), voiceId: z.string().min(1) });

/** Voice-over for one script, returned as MP3 bytes. */
export const POST = handler(Body, async ({ text, voiceId }) => {
  if (!elevenLabsEnabled()) {
    return Response.json({ error: "ELEVENLABS_API_KEY is not set" }, { status: 400 });
  }
  const audio = await synthesize(text, voiceId);
  return new Response(new Uint8Array(audio), {
    headers: { "content-type": "audio/mpeg", "cache-control": "no-store" },
  });
});
