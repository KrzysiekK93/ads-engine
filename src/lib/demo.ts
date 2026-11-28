import type { BrandKit, CompetitorReport, JudgeScore, WeeklyBrief } from "./schemas";
import type { AdVariant, AgentStep, Duration, MarketCode } from "./types";

/**
 * Fixtures for demo mode (no API keys). A fictional brand, so nothing here
 * pretends to be a real company's ads.
 */
export const DEMO_BRAND: BrandKit = {
  brandName: "Brewly",
  product: "A specialty-coffee subscription that roasts to order and ships beans within 48 hours of roasting.",
  audience: "Urban 25-40 year olds who already buy café coffee daily and are curious about brewing better at home.",
  valueProps: [
    "Beans roasted to order, at your door within 48 hours",
    "Cheaper per cup than a daily café habit",
    "Pause, skip or swap origins any time in the app",
    "Brew guides matched to your grinder and method",
  ],
  tone: ["warm", "knowledgeable", "unpretentious", "a little playful"],
  doSay: ["freshly roasted", "your morning, upgraded", "skip anytime"],
  dontSay: ["best coffee in the world", "guaranteed", "cheap"],
  voiceBrief: "Late-20s to 30s, relaxed and warm, smiling delivery, unhurried pace, neutral accent.",
  musicBrief: "Lo-fi acoustic guitar with soft brushed drums, morning café atmosphere, 90 bpm",
};

type Fixture = Pick<AdVariant, "angle" | "hook" | "script" | "cta" | "rationale">;

const FIXTURES: Partial<Record<MarketCode, Fixture[]>> = {
  "en-US": [
    {
      angle: "Habit math",
      hook: "Your daily latte costs you over a thousand dollars a year.",
      script:
        "Your daily latte costs you over a thousand dollars a year. Brewly sends freshly roasted beans to your door for less than a dollar a cup. Same café taste, your kitchen. Try Brewly today.",
      cta: "Try Brewly today.",
      rationale: "US audiences respond to concrete savings framed against an existing habit.",
    },
    {
      angle: "Freshness",
      hook: "Most coffee on the shelf was roasted months ago.",
      script:
        "Most coffee on the shelf was roasted months ago. Brewly roasts yours when you order and ships it within forty-eight hours. Taste the difference tomorrow morning. Start with Brewly.",
      cta: "Start with Brewly.",
      rationale: "A surprising fact hook creates curiosity; freshness is the clearest differentiator.",
    },
    {
      angle: "Ritual",
      hook: "Picture the best ten minutes of your morning.",
      script:
        "Picture the best ten minutes of your morning. The grinder hums, the kettle clicks, and freshly roasted Brewly beans bloom in your cup. Your morning, upgraded. Get Brewly.",
      cta: "Get Brewly.",
      rationale: "Sensory storytelling suits audio and builds brand rather than just price.",
    },
  ],
  "pl-PL": [
    {
      angle: "Rachunek",
      hook: "Kawa na mieście codziennie? To ponad cztery tysiące rocznie.",
      script:
        "Kawa na mieście codziennie? To ponad cztery tysiące rocznie. Brewly wysyła świeżo paloną kawę prosto do ciebie. Smak kawiarni, za ułamek ceny. Sprawdź Brewly.",
      cta: "Sprawdź Brewly.",
      rationale: "Polish audiences trust concrete numbers in złoty more than emotional claims.",
    },
    {
      angle: "Świeżość",
      hook: "Kawa z półki często ma kilka miesięcy.",
      script:
        "Kawa z półki często ma kilka miesięcy. W Brewly palimy ją po twoim zamówieniu i wysyłamy w dwa dni. Poczujesz różnicę od pierwszej filiżanki. Zamów Brewly.",
      cta: "Zamów Brewly.",
      rationale: "A factual hook avoids hype, which Polish audiences tend to distrust.",
    },
    {
      angle: "Elastyczność",
      hook: "Subskrypcja, z której zrezygnujesz jednym kliknięciem.",
      script:
        "Subskrypcja, z której zrezygnujesz jednym kliknięciem. Brewly to świeżo palona kawa co miesiąc, a w aplikacji wstrzymasz lub zmienisz dostawę kiedy chcesz. Wypróbuj Brewly.",
      cta: "Wypróbuj Brewly.",
      rationale: "Subscription fatigue is real; leading with control lowers the barrier.",
    },
  ],
  "de-DE": [
    {
      angle: "Frische",
      hook: "Wie alt ist eigentlich dein Kaffee?",
      script:
        "Wie alt ist eigentlich dein Kaffee? Bei Brewly wird erst nach deiner Bestellung geröstet. Nach achtundvierzig Stunden ist er bei dir. Frischer geht's nicht. Jetzt Brewly testen.",
      cta: "Jetzt Brewly testen.",
      rationale: "A direct question plus a precise number builds trust in the German market.",
    },
    {
      angle: "Qualität",
      hook: "Spezialitätenkaffee, transparent bis zur Farm.",
      script:
        "Spezialitätenkaffee, transparent bis zur Farm. Brewly zeigt dir Herkunft, Röstdatum und die passende Zubereitung für deine Mühle. Kaffee, wie er sein soll. Entdecke Brewly.",
      cta: "Entdecke Brewly.",
      rationale: "Transparency and process detail map to German quality expectations.",
    },
    {
      angle: "Kontrolle",
      hook: "Ein Abo, das sich nach dir richtet.",
      script:
        "Ein Abo, das sich nach dir richtet. Mit Brewly pausierst, tauschst oder kündigst du jederzeit in der App. Frisch gerösteter Kaffee, ohne Verpflichtung. Hol dir Brewly.",
      cta: "Hol dir Brewly.",
      rationale: "German consumers are wary of subscription lock-in; addressing it head-on helps.",
    },
  ],
};

export function demoVariants(market: MarketCode, duration: Duration, count: number): AdVariant[] {
  const list = FIXTURES[market] ?? FIXTURES["en-US"]!;
  return list.slice(0, count).map((v, i) => ({
    ...v,
    id: `${market}-${duration}-${i + 1}-demo`,
    market,
    duration,
    rationale: FIXTURES[market] ? v.rationale : `(Demo has no ${market} fixtures; showing English copy.)`,
  }));
}

/** Stable pseudo-scores so the demo looks plausible and repeatable. */
export function demoJudge(variant: AdVariant): JudgeScore {
  let h = 0;
  for (const ch of variant.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return {
    brandFit: 3 + (h % 3),
    hookStrength: 2 + ((h >> 3) % 4),
    localization: FIXTURES[variant.market] ? 3 + ((h >> 5) % 3) : 1,
    notes: "Demo mode: scores are placeholders. Add ANTHROPIC_API_KEY or GEMINI_API_KEY for a real LLM judge.",
  };
}

export function demoBrief(): WeeklyBrief {
  return {
    headline:
      "Demo mode: this brief is a fixture. With an LLM key set, the model writes it from the simulated results above.",
    winners: [
      "🇺🇸 The savings angle ('habit math') usually wins in the US: concrete dollar framing against an existing habit.",
      "🇵🇱 Specific złoty numbers beat sensory copy; hype-free hooks hold attention.",
      "🇩🇪 The freshness question with a precise '48 hours' claim leads; trust signals matter.",
    ],
    learnings: [
      "Price-anchored hooks win where the eval score said 'just OK' for brand fit: evals predict quality, not performance.",
      "Thompson sampling shifted most of the budget to the leader within 2-3 days, beating an even split.",
    ],
    nextExperiments: [
      "Test a 'habit math' variant in DE with euro figures. Hypothesis: the angle transfers if made precise.",
      "Run the ritual script with a music bed vs. dry voice. Hypothesis: sensory copy needs sound design to land.",
      "Add a 30s cut of each winner for podcast inventory. Hypothesis: longer format lifts conversion, not CTR.",
    ],
  };
}

/** Fictional competitors, so the agent's trace and report can be shown without keys. */
export function demoCompetitors(): { report: CompetitorReport; steps: AgentStep[] } {
  return {
    steps: [
      {
        action: "fetch_page",
        url: "https://beanbox.example/",
        reasoning: "Start with the homepage to see how the first competitor positions itself.",
        observation: '"BeanBox – Coffee delivered", 8,412 chars. Links: /pricing /how-it-works /gifts',
        ok: true,
      },
      {
        action: "fetch_page",
        url: "https://beanbox.example/pricing",
        reasoning: "The homepage hints at a discount; pricing should have the concrete offer.",
        observation: '"Plans – BeanBox", 3,120 chars. Opening: First bag free, then from $14.99…',
        ok: true,
      },
      {
        action: "fetch_page",
        url: "https://grindhouse.example/",
        reasoning: "One page on the second competitor is enough to get their positioning.",
        observation: '"Grindhouse Roasters", 6,904 chars. Links: /our-farms /shop /subscribe',
        ok: true,
      },
      {
        action: "finish",
        reasoning: "I have positioning, angles and offers for both competitors.",
        observation: "Done researching.",
        ok: true,
      },
    ],
    report: {
      competitors: [
        {
          name: "BeanBox",
          url: "https://beanbox.example/",
          positioning: "Convenience-first coffee delivery for busy professionals.",
          angles: ["Free first bag", "Variety: a new origin every month", "Gifting"],
          claims: ["First bag free", "Plans from $14.99", "Over 400 roasters"],
        },
        {
          name: "Grindhouse",
          url: "https://grindhouse.example/",
          positioning: "Craft, farm-direct roaster for coffee enthusiasts.",
          angles: ["Farm stories and traceability", "Roaster expertise"],
          claims: ["Direct trade with 12 farms", "Roasted in small batches"],
        },
      ],
      whitespace: [
        "Freshness with a number (roasted to order, at your door in 48 hours): neither competitor gives a time.",
        "Cost per cup against a café habit: BeanBox competes on price but never frames it per cup.",
        "Control and no lock-in: both bury cancellation; Brewly can lead with 'skip anytime'.",
      ],
      sources: ["https://beanbox.example/", "https://beanbox.example/pricing", "https://grindhouse.example/"],
    },
  };
}
