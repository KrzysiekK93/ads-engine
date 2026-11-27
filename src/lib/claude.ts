import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

export const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic();
  return client;
}

export class ModelRefusalError extends Error {}

/**
 * One structured call to Claude: system + user prompt in, a validated object out.
 *
 * - Structured outputs guarantee the shape, Zod gives us the type.
 * - Server-side fallbacks re-run the request on another model if a safety
 *   classifier declines it, so a false positive doesn't break the pipeline.
 */
export async function generateObject<S extends z.ZodType>(opts: {
  schema: S;
  system: string;
  prompt: string;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
}): Promise<z.infer<S>> {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: opts.maxTokens ?? 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: opts.system,
    messages: [{ role: "user", content: opts.prompt }],
    output_config: {
      effort: opts.effort ?? "medium",
      format: betaZodOutputFormat(opts.schema),
    },
  });

  if (response.stop_reason === "refusal") {
    throw new ModelRefusalError(
      `Model declined the request (${response.stop_details?.category ?? "unknown"})`,
    );
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("Model output was cut off at max_tokens");
  }
  if (!response.parsed_output) {
    throw new Error("Model returned output that did not match the schema");
  }
  return response.parsed_output as z.infer<S>;
}
