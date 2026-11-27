import { z } from "zod";
import { claudeEnabled, elevenLabsEnabled } from "@/lib/config";
import { listVoices } from "@/lib/elevenlabs";
import { pickVoice } from "@/lib/pipeline";
import { handler } from "@/lib/route";
import { BrandKitSchema } from "@/lib/schemas";

export const maxDuration = 60;

/** Cast a voice for the brand: list the account's ElevenLabs voices, let Claude pick one. */
export const POST = handler(z.object({ brand: BrandKitSchema }), async ({ brand }) => {
  if (!elevenLabsEnabled()) return { voices: [], pick: null };

  const voices = await listVoices();
  if (voices.length === 0) return { voices, pick: null };

  let pick = { voiceId: voices[0].voiceId, reason: "First available voice" };
  if (claudeEnabled()) {
    const chosen = await pickVoice(brand, voices);
    if (voices.some((v) => v.voiceId === chosen.voiceId)) pick = chosen;
  }
  return { voices, pick };
});
