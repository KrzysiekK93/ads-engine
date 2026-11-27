import "server-only";
import type { z } from "zod";
import { llmProvider } from "../config";
import { ANTHROPIC_MODEL, generateObjectAnthropic } from "./anthropic";
import { GEMINI_MODEL, generateObjectGemini } from "./gemini";
import type { GenerateObjectOptions } from "./types";

export { ModelRefusalError } from "./types";

/**
 * The one door every pipeline step goes through: prompt in, typed object out.
 * Swapping providers is a config change, not a code change.
 */
export function generateObject<S extends z.ZodType>(opts: GenerateObjectOptions<S>): Promise<z.infer<S>> {
  return llmProvider() === "gemini" ? generateObjectGemini(opts) : generateObjectAnthropic(opts);
}

export function modelLabel(): string {
  const provider = llmProvider();
  if (provider === "gemini") return `Gemini · ${GEMINI_MODEL}`;
  if (provider === "anthropic") return `Claude · ${ANTHROPIC_MODEL}`;
  return "demo fixtures";
}
