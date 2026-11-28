import type { AdVariantDraft, JudgeScore } from "./schemas";

export type MarketCode = "en-US" | "pl-PL" | "de-DE" | "es-ES" | "fr-FR";

export interface Market {
  code: MarketCode;
  label: string;
  language: string;
  flag: string;
  /** Free-text cultural notes fed to the copywriter. */
  notes: string;
}

export type Duration = 15 | 30;

export interface CheckResult {
  id: string;
  label: string;
  pass: boolean;
  detail: string;
}

export interface Evaluation {
  checks: CheckResult[];
  judge: JudgeScore | null;
  /** 0-1, combined score used as the prior for the performance simulation. */
  score: number;
}

export interface AdVariant extends AdVariantDraft {
  id: string;
  market: MarketCode;
  duration: Duration;
  evaluation?: Evaluation;
  /** Length of the generated voice-over, measured in the browser. */
  measuredSeconds?: number;
}

/** One step of the competitor research agent, as shown in the UI trace. */
export interface AgentStep {
  action: "fetch_page" | "finish";
  url?: string;
  reasoning: string;
  /** What the tool returned, as shown to the agent (trimmed) or the error. */
  observation: string;
  ok: boolean;
}
