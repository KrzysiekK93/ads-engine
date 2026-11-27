import "server-only";

/**
 * Demo mode serves canned fixtures so the whole flow can be clicked through
 * without API keys (e.g. by a reviewer who just cloned the repo).
 */
export const config = {
  hasClaude: Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
  hasElevenLabs: Boolean(process.env.ELEVENLABS_API_KEY),
  forceDemo: process.env.DEMO_MODE === "1",
};

export const claudeEnabled = () => config.hasClaude && !config.forceDemo;
export const elevenLabsEnabled = () => config.hasElevenLabs && !config.forceDemo;
