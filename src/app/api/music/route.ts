import { z } from "zod";
import { elevenLabsEnabled } from "@/lib/config";
import { composeMusicBed } from "@/lib/elevenlabs";
import { handler } from "@/lib/route";

export const maxDuration = 180;

const Body = z.object({ prompt: z.string().min(1).max(1000), seconds: z.number().min(5).max(60) });

/** One background music bed per campaign; the browser mixes it under each voice-over. */
export const POST = handler(Body, async ({ prompt, seconds }) => {
  if (!elevenLabsEnabled()) {
    return Response.json({ error: "ELEVENLABS_API_KEY is not set" }, { status: 400 });
  }
  const audio = await composeMusicBed(prompt, seconds);
  return new Response(new Uint8Array(audio), {
    headers: { "content-type": "audio/mpeg", "cache-control": "no-store" },
  });
});
