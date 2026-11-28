import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { ElevenLabsError } from "@elevenlabs/elevenlabs-js";
import { ApiError as GeminiApiError } from "@google/genai";
import { NextResponse } from "next/server";
import { z } from "zod";
import { RateLimitedError, resolveAccess, rateLimit, type Access } from "./guard";
import { ModelRefusalError } from "./llm";
import { UnsafeUrlError } from "./web";

/** A request that is well-formed JSON but can't be served; mapped to a 400 with its message. */
export class BadRequestError extends Error {}

/**
 * Wrap a route handler: resolve what this request may use (live models only
 * with the access code, when one is set), rate-limit live requests, validate
 * the body, and map known errors to clean JSON.
 */
export function handler<S extends z.ZodType>(
  schema: S,
  fn: (body: z.infer<S>, access: Access) => Promise<unknown>,
) {
  return async (req: Request) => {
    try {
      const access = resolveAccess(req);
      if (access.llm || access.elevenlabs) rateLimit(req);
      const body = schema.parse(await req.json());
      const result = await fn(body, access);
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
  if (err instanceof RateLimitedError) return json(429, err.message);
  if (err instanceof UnsafeUrlError || err instanceof BadRequestError) return json(400, err.message);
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
