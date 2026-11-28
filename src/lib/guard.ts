import "server-only";
import { timingSafeEqual } from "node:crypto";
import { elevenLabsEnabled, llmEnabled } from "./config";

/** What a given request may use. Without the access code, a public deployment serves demo fixtures. */
export interface Access {
  llm: boolean;
  elevenlabs: boolean;
  /** Keys exist on the server, but this request didn't unlock them. */
  locked: boolean;
}

function codeMatches(given: string, expected: string) {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function resolveAccess(req: Request): Access {
  const expected = process.env.ACCESS_CODE;
  const unlocked = !expected || codeMatches(req.headers.get("x-access-code") ?? "", expected);
  const llm = llmEnabled();
  const elevenlabs = elevenLabsEnabled();
  return { llm: llm && unlocked, elevenlabs: elevenlabs && unlocked, locked: !unlocked && (llm || elevenlabs) };
}

export class RateLimitedError extends Error {}

const hits = new Map<string, number[]>();
const WINDOW_MS = 60 * 60 * 1000;

/**
 * Sliding-window limit on paid (live) requests per client IP. In-memory, so on
 * serverless it is per instance: a speed bump, not a budget. The real budget
 * is the spend cap on each provider account.
 */
export function rateLimit(req: Request, limit = Number(process.env.RATE_LIMIT_PER_HOUR ?? 60)) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= limit) {
    throw new RateLimitedError(`Rate limit reached (${limit} live requests per hour). Try again later.`);
  }
  recent.push(now);
  hits.set(ip, recent);
}
