import type { z } from "zod";

export interface GenerateObjectOptions<S extends z.ZodType> {
  schema: S;
  system: string;
  prompt: string;
  /** How hard the model should think. Mapped per provider; ignored where unsupported. */
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
}

export class ModelRefusalError extends Error {}
