import "server-only";

export type LlmProvider = "anthropic" | "gemini" | "demo";

const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
const hasGemini = Boolean(process.env.GEMINI_API_KEY);
const forceDemo = process.env.DEMO_MODE === "1";

/**
 * Which LLM runs the pipeline. LLM_PROVIDER picks explicitly; otherwise the
 * first provider with a key wins. Demo mode serves canned fixtures so the
 * whole flow can be clicked through without keys (e.g. by a reviewer).
 */
export function llmProvider(): LlmProvider {
  if (forceDemo) return "demo";
  const wanted = process.env.LLM_PROVIDER;
  if (wanted === "gemini") return hasGemini ? "gemini" : "demo";
  if (wanted === "anthropic") return hasAnthropic ? "anthropic" : "demo";
  if (hasAnthropic) return "anthropic";
  if (hasGemini) return "gemini";
  return "demo";
}

export const llmEnabled = () => llmProvider() !== "demo";
export const elevenLabsEnabled = () => Boolean(process.env.ELEVENLABS_API_KEY) && !forceDemo;
