import type { z } from "zod";

export interface GenerateObjectOptions<S extends z.ZodType> {
  schema: S;
  system: string;
  prompt: string;
  /** How hard the model should think. Mapped per provider; ignored where unsupported. */
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
  /** Override the configured provider for this call (e.g. a cross-model judge in evals). */
  provider?: "anthropic" | "gemini";
}

export class ModelRefusalError extends Error {}

/** Running token totals for this process. The eval runner reads them to report cost per run. */
export const usage = { calls: 0, inputTokens: 0, outputTokens: 0 };

export function recordUsage(inputTokens = 0, outputTokens = 0) {
  usage.calls += 1;
  usage.inputTokens += inputTokens;
  usage.outputTokens += outputTokens;
}
