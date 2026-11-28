import "server-only";
import { FinishReason, GoogleGenAI, ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { ModelRefusalError, recordUsage, type GenerateObjectOptions } from "./types";

export const GEMINI_MODEL = process.env.GEMINI_MODEL ?? "gemini-3.8-flash";

/**
 * Gemini thinks a lot by default, which on the free tier means minutes per
 * call. Map our effort one notch lower: the heavy lifting here is copywriting,
 * not reasoning.
 */
const THINKING: Record<NonNullable<GenerateObjectOptions<z.ZodType>["effort"]>, ThinkingLevel> = {
  low: ThinkingLevel.MINIMAL,
  medium: ThinkingLevel.LOW,
  high: ThinkingLevel.MEDIUM,
};

let client: GoogleGenAI | null = null;
function getClient() {
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

/**
 * Same contract as the Claude path: JSON constrained by the Zod schema,
 * then validated with Zod, because the response is only as good as the parse.
 */
export async function generateObjectGemini<S extends z.ZodType>(opts: GenerateObjectOptions<S>): Promise<z.infer<S>> {
  const jsonSchema = z.toJSONSchema(opts.schema) as Record<string, unknown>;
  delete jsonSchema.$schema; // Gemini's schema subset doesn't accept the meta-schema key

  const response = await getClient().models.generateContent({
    model: GEMINI_MODEL,
    contents: opts.prompt,
    config: {
      systemInstruction: opts.system,
      responseMimeType: "application/json",
      responseJsonSchema: jsonSchema,
      maxOutputTokens: opts.maxTokens ?? 16000,
      thinkingConfig: { thinkingLevel: THINKING[opts.effort ?? "medium"] },
    },
  });

  const meta = response.usageMetadata;
  recordUsage(meta?.promptTokenCount, (meta?.candidatesTokenCount ?? 0) + (meta?.thoughtsTokenCount ?? 0));

  if (response.promptFeedback?.blockReason) {
    throw new ModelRefusalError(`Gemini blocked the prompt (${response.promptFeedback.blockReason})`);
  }
  const finish = response.candidates?.[0]?.finishReason;
  if (finish === FinishReason.SAFETY || finish === FinishReason.PROHIBITED_CONTENT) {
    throw new ModelRefusalError(`Gemini declined the request (${finish})`);
  }
  if (finish === FinishReason.MAX_TOKENS) {
    throw new Error("Model output was cut off at max_tokens");
  }

  const text = response.text;
  if (!text) throw new Error("Gemini returned an empty response");

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Gemini returned invalid JSON");
  }
  const parsed = opts.schema.safeParse(data);
  if (!parsed.success) throw new Error("Model returned output that did not match the schema");
  return parsed.data;
}
