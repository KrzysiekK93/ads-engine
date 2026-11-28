import "server-only";
import { generateObject } from "../llm";
import { AgentStepSchema, CompetitorReportSchema, type BrandKit, type CompetitorReport } from "../schemas";
import type { AgentStep } from "../types";
import { fetchPage } from "../web";

/**
 * A small research agent. Unlike the rest of the pipeline, the path here is
 * not known up front: which pages are worth reading (pricing? a product
 * page? the homepage only?) depends on what the agent finds. So the model
 * chooses each step, and the code owns the loop, the tool and the limits.
 *
 * Tool calls are typed JSON decisions through the same generateObject door
 * as every other step, so the agent runs on Claude or Gemini unchanged.
 */

const MAX_STEPS = 6;
const PAGE_CHARS = 5_000;

export async function researchCompetitors(
  brand: BrandKit,
  competitorUrls: string[],
): Promise<{ report: CompetitorReport; steps: AgentStep[] }> {
  // Guardrail: the agent may only read the competitor sites it was given.
  const allowedHosts = new Set(competitorUrls.map((u) => new URL(u).hostname));
  const visited = new Set<string>();
  const pages: { url: string; title: string; text: string }[] = [];
  const steps: AgentStep[] = [];

  for (let i = 0; i < MAX_STEPS; i++) {
    const history = steps
      .map((s, n) => `Step ${n + 1}: ${s.action} ${s.url ?? ""}\nReasoning: ${s.reasoning}\nResult: ${s.observation}`)
      .join("\n\n");

    const decision = await generateObject({
      schema: AgentStepSchema,
      effort: "low",
      maxTokens: 2000,
      system:
        "You are a competitive-intelligence researcher for a performance marketing team. You read competitor " +
        "websites to learn how they position themselves, which angles their ads and pages use, and which concrete " +
        "claims, offers and prices they make. Read the pages most likely to reveal this (homepage, pricing, product). " +
        `You have at most ${MAX_STEPS} steps; finish as soon as you have enough for every competitor.`,
      prompt:
        `<our_brand>${brand.brandName}: ${brand.product}. Audience: ${brand.audience}</our_brand>\n\n` +
        `<competitors>\n${competitorUrls.join("\n")}\n</competitors>\n\n` +
        `<history>\n${history || "Nothing read yet."}\n</history>\n\n` +
        `Steps left: ${MAX_STEPS - i}. Already read: ${[...visited].join(", ") || "none"}.\n` +
        "Choose the next action. fetch_page returns the page text and its same-site links.",
    });

    if (decision.action === "finish") {
      steps.push({ action: "finish", reasoning: decision.reasoning, observation: "Done researching.", ok: true });
      break;
    }

    const url = decision.url.trim();
    const step: AgentStep = { action: "fetch_page", url, reasoning: decision.reasoning, observation: "", ok: false };
    steps.push(step);

    let host: string;
    try {
      host = new URL(url).hostname;
    } catch {
      step.observation = "Error: not a valid absolute URL.";
      continue;
    }
    if (!allowedHosts.has(host)) {
      step.observation = `Error: ${host} is not one of the competitor sites. Only read the sites listed.`;
      continue;
    }
    if (visited.has(url)) {
      step.observation = "Error: already read this page. Pick a different one or finish.";
      continue;
    }

    try {
      const page = await fetchPage(url);
      visited.add(url);
      pages.push({ url: page.url, title: page.title, text: page.text.slice(0, PAGE_CHARS) });
      step.ok = true;
      step.observation =
        `"${page.title}", ${page.text.length.toLocaleString()} chars. Opening: ${page.text.slice(0, 300)}…\n` +
        `Links: ${page.links.slice(0, 25).join(" ")}`;
    } catch (err) {
      step.observation = `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  if (pages.length === 0) throw new Error("The research agent could not read any competitor page.");

  // Synthesis is a separate, non-agentic call over everything retrieved.
  const report = await generateObject({
    schema: CompetitorReportSchema,
    effort: "medium",
    system:
      "You are a competitive-intelligence analyst. Only report what the pages support; quote claims and prices " +
      "closely. Whitespace means angles that fit OUR brand kit and that the competitors are not using.",
    prompt:
      `<our_brand_kit>\n${JSON.stringify(brand, null, 2)}\n</our_brand_kit>\n\n` +
      pages.map((p) => `<page url="${p.url}" title="${p.title}">\n${p.text}\n</page>`).join("\n\n") +
      "\n\nWrite the competitor report. List the URLs you relied on in sources.",
  });

  return { report, steps };
}
