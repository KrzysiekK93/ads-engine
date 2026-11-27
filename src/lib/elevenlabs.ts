import "server-only";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";

export const TTS_MODEL = process.env.ELEVENLABS_TTS_MODEL ?? "eleven_multilingual_v2";

let client: ElevenLabsClient | null = null;
function getClient() {
  client ??= new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY });
  return client;
}

async function streamToBuffer(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const chunks: Uint8Array[] = [];
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function listVoices() {
  const res = await getClient().voices.search({ pageSize: 50 });
  return res.voices.map((v) => ({
    voiceId: v.voiceId,
    name: v.name ?? v.voiceId,
    description: [v.description, ...Object.values(v.labels ?? {})].filter(Boolean).join(", "),
    previewUrl: v.previewUrl,
  }));
}

export async function synthesize(text: string, voiceId: string): Promise<Buffer> {
  const stream = await getClient().textToSpeech.convert(voiceId, {
    text,
    modelId: TTS_MODEL,
    outputFormat: "mp3_44100_128",
  });
  return streamToBuffer(stream);
}

export async function composeMusicBed(prompt: string, seconds: number): Promise<Buffer> {
  const stream = await getClient().music.compose({
    prompt: `${prompt}. Instrumental background bed for a voice-over ad, no vocals.`,
    musicLengthMs: Math.round(seconds * 1000),
  });
  return streamToBuffer(stream);
}
