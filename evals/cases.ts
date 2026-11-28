import { DEMO_BRAND } from "../src/lib/demo";
import type { BrandKit } from "../src/lib/schemas";

/**
 * Fixed brand kits, so a run measures copywriting and judging only (no page
 * fetch, no extraction noise). Fictional brands across different categories
 * and price points, each with dontSay rules the checks can catch.
 */
export const CASES: { id: string; brand: BrandKit }[] = [
  { id: "coffee-subscription", brand: DEMO_BRAND },
  {
    id: "budgeting-app",
    brand: {
      brandName: "Kopek",
      product: "A budgeting app that sorts every card payment into envelopes automatically and warns before you overspend.",
      audience: "25-35 year olds with a first full-time salary who feel they 'should' save but never track spending.",
      valueProps: ["Automatic categories, no manual entry", "Warns before you overspend, not after", "Free for one bank account"],
      tone: ["calm", "non-judgmental", "practical"],
      doSay: ["know where your money goes", "no spreadsheets"],
      dontSay: ["get rich", "guaranteed savings", "financial freedom"],
      voiceBrief: "Early 30s, calm and reassuring, conversational, medium pace.",
      musicBrief: "Minimal warm electronic pulse, light and optimistic, 100 bpm",
    },
  },
  {
    id: "b2b-invoicing",
    brand: {
      brandName: "Invoxa",
      product: "Invoicing software for freelancers and small agencies that chases late payments automatically.",
      audience: "Freelancers and agency owners who lose hours a month on invoices and payment reminders.",
      valueProps: ["Automatic polite reminders for late invoices", "Invoices in 30 seconds", "Gets paid on average 9 days faster"],
      tone: ["confident", "dry humour", "efficient"],
      doSay: ["get paid faster", "stop chasing clients"],
      dontSay: ["revolutionary", "AI-powered", "never worry again"],
      voiceBrief: "30s-40s, confident and slightly wry, crisp delivery, brisk pace.",
      musicBrief: "Upbeat minimal funk bass and claps, professional, 110 bpm",
    },
  },
  {
    id: "running-shoes",
    brand: {
      brandName: "Stride Nine",
      product: "Direct-to-consumer daily running shoes with a 100-day run-them-and-return-them trial.",
      audience: "Recreational runners, 3-4 runs a week, who find specialist running shops intimidating.",
      valueProps: ["100-day trial, even if worn", "Half the price of big-brand equivalents", "One shoe, tuned for everyday miles"],
      tone: ["energetic", "inclusive", "down-to-earth"],
      doSay: ["every run counts", "100 days to decide"],
      dontSay: ["elite", "no pain no gain", "fastest shoe ever"],
      voiceBrief: "Late 20s, energetic but warm, slightly breathless outdoor feel, upbeat pace.",
      musicBrief: "Driving indie rock drums and bright guitar, morning run energy, 128 bpm",
    },
  },
  {
    id: "language-app",
    brand: {
      brandName: "Parlo",
      product: "A language app built around 10-minute live conversations with native speakers instead of drills.",
      audience: "Adults who studied a language at school, can read it, but freeze when they have to speak.",
      valueProps: ["Real conversations from day one", "10-minute sessions that fit a lunch break", "Native tutors, matched to your level"],
      tone: ["encouraging", "human", "a little cheeky"],
      doSay: ["speak from day one", "real people, not bots"],
      dontSay: ["fluent in 30 days", "effortless", "guaranteed"],
      voiceBrief: "Late 20s to 30s, friendly and encouraging, natural smile, relaxed pace.",
      musicBrief: "Light acoustic ukulele and hand percussion, friendly, 95 bpm",
    },
  },
];
