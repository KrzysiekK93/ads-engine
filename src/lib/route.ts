import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { ElevenLabsError } from "@elevenlabs/elevenlabs-js";
import { ApiError as GeminiApiError } from "@google/genai";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ModelRefusalError } from "./llm";

/** Wrap a route handler: validate the body, map known errors to clean JSON. */
export function handler<S extends z.ZodType>(
  schema: S,
  fn: (body: z.infer<S>) => Promise<unknown>,
) {
  return async (req: Request) => {
    try {
      const body = schema.parse(await req.json());
      const result = await fn(body);
      return result instanceof Response ? result : NextResponse.json(result);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export function errorResponse(err: unknown) {
  console.error(err);
  if (err instanceof z.ZodError) return json(400, "Invalid request", err.issues);
  if (err instanceof ModelRefusalError) return json(422, err.message);
  if (err instanceof Anthropic.AuthenticationError) return json(401, "Anthropic API key is invalid");
  if (err instanceof Anthropic.RateLimitError) return json(429, "Anthropic rate limit hit, try again shortly");
  if (err instanceof Anthropic.APIError) return json(502, `Anthropic API error ${err.status}: ${err.message}`);
  if (err instanceof GeminiApiError) {
    if (err.status === 429) return json(429, "Gemini quota hit (the free tier has low daily limits), try again later");
    if (err.status === 400 || err.status === 403) return json(401, `Gemini rejected the request: ${err.message}`);
    return json(502, `Gemini API error ${err.status}: ${err.message}`);
  }
  if (err instanceof ElevenLabsError) {
    const detail = (err.body as { detail?: { message?: string; status?: string } } | undefined)?.detail;
    if (detail?.status === "missing_permissions") {
      return json(401, `ElevenLabs key is missing a permission: ${detail.message} Enable it in ElevenLabs → Developers → API keys.`);
    }
    if (err.statusCode === 401) return json(401, `ElevenLabs API key was rejected: ${detail?.message ?? err.message}`);
    if (err.statusCode === 429) return json(429, "ElevenLabs quota or rate limit hit, try again later");
    return json(502, `ElevenLabs API error ${err.statusCode}: ${detail?.message ?? err.message}`);
  }
  return json(500, err instanceof Error ? err.message : "Unknown error");
}

function json(status: number, error: string, details?: unknown) {
  return NextResponse.json({ error, details }, { status });
}
