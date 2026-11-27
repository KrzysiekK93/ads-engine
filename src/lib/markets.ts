import type { Market, MarketCode } from "./types";

export const MARKETS: Record<MarketCode, Market> = {
  "en-US": {
    code: "en-US",
    label: "United States",
    language: "English (US)",
    flag: "🇺🇸",
    notes: "Direct, benefit-first, energetic. Comfortable with bold claims if they are backed up.",
  },
  "pl-PL": {
    code: "pl-PL",
    label: "Poland",
    language: "Polish",
    flag: "🇵🇱",
    notes:
      "Audiences are sceptical of hype and US-style superlatives. Concrete value, price and practicality win. Informal 'ty' is standard in consumer ads.",
  },
  "de-DE": {
    code: "de-DE",
    label: "Germany",
    language: "German",
    flag: "🇩🇪",
    notes:
      "Precision and trust signals (data, privacy, quality) beat excitement. Avoid exaggeration; 'du' is common for consumer tech, 'Sie' for B2B.",
  },
  "es-ES": {
    code: "es-ES",
    label: "Spain",
    language: "Spanish (Spain)",
    flag: "🇪🇸",
    notes: "Warm, social, humorous. Use Castilian Spanish, not Latin American phrasing.",
  },
  "fr-FR": {
    code: "fr-FR",
    label: "France",
    language: "French",
    flag: "🇫🇷",
    notes: "Elegant and clever over loud. Anglicisms are fine in tech but should not dominate.",
  },
};

export const DEFAULT_MARKETS: MarketCode[] = ["en-US", "pl-PL", "de-DE"];

/**
 * Rough speaking rate for voice-over, in words per second.
 * German and Polish words are longer, so fewer fit in the same time.
 */
export const WORDS_PER_SECOND: Record<MarketCode, number> = {
  "en-US": 2.5,
  "pl-PL": 2.1,
  "de-DE": 2.1,
  "es-ES": 2.6,
  "fr-FR": 2.5,
};
