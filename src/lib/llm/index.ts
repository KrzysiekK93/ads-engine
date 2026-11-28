import "server-only";
import type { z } from "zod";
import { llmProvider } from "../config";
import { ANTHROPIC_MODEL, generateObjectAnthropic } from "./anthropic";
import { GEMINI_MODEL, generateObjectGemini } from "./gemini";
import type { GenerateObjectOptions } from "./types";

export { ModelRefusalError, usage } from "./types";

/**
 * The one door every pipeline step goes through: prompt in, typed object out.
 * Swapping providers is a config change, not a code change.
 */
export function generateObject<S extends z.ZodType>(opts: GenerateObjectOptions<S>): Promise<z.infer<S>> {
  const provider = opts.provider ?? llmProvider();
  return provider === "gemini" ? generateObjectGemini(opts) : generateObjectAnthropic(opts);
}

export function modelLabel(provider = llmProvider()): string {
  if (provider === "gemini") return `Gemini · ${GEMINI_MODEL}`;
  if (provider === "anthropic") return `Claude · ${ANTHROPIC_MODEL}`;
  return "demo fixtures";
}
