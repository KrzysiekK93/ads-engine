# Mini Ads Engine

**Landing page in, localized audio ads out, and a loop that learns what performs in each market.**

An ads engine that **plans, generates, localizes, launches and learns** from audio ads, built on ElevenLabs voices and music with Claude or Gemini writing the copy.

<!-- TODO: replace with a 15-20s GIF of the flow (brand kit → PL/DE variants → bandit chart)
![Mini Ads Engine demo](docs/demo.gif)
-->

<!-- TODO: uncomment once deployed / recorded
**[▶ Live demo](https://YOUR-APP.vercel.app)** (demo mode, no keys needed) · **[🎧 2-min walkthrough with real ElevenLabs voices](https://www.loom.com/share/YOUR-ID)**
-->

## Why I built this

I built this as a working answer to ElevenLabs' **Full-Stack Engineer – Ads Engine** role. The posting describes an engine that *"plans, generates, localizes, launches and learns from ads"*, so I built a small version of that loop end to end, without a spec, to show how I'd approach the product:

- **Localization is the wedge.** Copy translated from English sounds translated, and it rarely fits the same slot. Here every market gets its own copywriter prompt with local notes and its own speaking rate, so a Polish or German 15-second spot is written for the market and actually fits 15 seconds.
- **Evals before spend.** Cheap rule checks and an LLM judge score every script before any audio is generated or any budget is spent.
- **The loop matters more than any single step.** Generation is now cheap. The value is in learning what works per market and feeding it back into the next brief.

## What it does

Give it a landing page or a brand book, and in a few minutes you get:

1. **Brand kit.** The model reads the source and pulls out audience, value props, tone, _do say / don't say_, a voice brief and a music brief.
2. **Native copy per market.** Voice-over scripts for 🇺🇸 🇵🇱 🇩🇪 🇪🇸 🇫🇷 in 15s or 30s, each with a different creative angle. Every market gets its own copywriter prompt with local notes and its own speaking rate. Nothing is translated from English.
3. **Evals before spend.** Every script goes through cheap deterministic checks (fits the slot, hook ≤ 3s, CTA present, brand named, no banned phrases) and an LLM judge (brand fit, hook strength, localization). They combine into one score.
4. **Voice and sound.** The model casts a voice from your ElevenLabs library against the voice brief. Scripts are voiced with `eleven_multilingual_v2`, and an optional ElevenLabs Music bed is mixed under them in the browser.
5. **Launch & learn (simulated).** A 7-day Thompson-sampling run per market shifts impressions to what performs. The eval score is used as a _prior_ on the hidden CTR, deliberately with noise: evals predict quality, not performance.
6. **Weekly brief.** The model turns the results into a two-minute read: winners per market, cross-market learnings, and next week's experiments with hypotheses.

## Run it

```bash
nvm use            # Node 22
pnpm install       # .npmrc sets resolution-mode=highest
cp .env.example .env   # add keys, or leave empty for demo mode
pnpm dev
```

| Keys set               | What you get                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| none                   | Full click-through on fixtures (fictional brand "Brewly"), voice-over through the browser's speech engine |
| `ANTHROPIC_API_KEY`    | Real brand extraction, copywriting, judging, voice casting and briefs (`claude-opus-5-5`)                 |
| `GEMINI_API_KEY`       | The same on Gemini (free tier from [AI Studio](https://aistudio.google.com/apikey), low daily limits)     |
| `+ ELEVENLABS_API_KEY` | Real voice-overs and music beds                                                                           |

With both LLM keys set, `LLM_PROVIDER=anthropic|gemini` picks one. A full run is about 9 LLM requests.

```bash
pnpm test         # bandit + eval checks
pnpm typecheck
```

## How it's built

```
src/lib/
  pipeline.ts   brand extraction, copywriting, judge, voice casting, brief (prompts live here)
  llm/          generateObject(): prompt in, Zod-typed object out, for Claude or Gemini
                (Claude path: structured outputs + server-side refusal fallbacks)
  checks.ts     deterministic evals (pure, tested)
  bandit.ts     Thompson sampling + market simulator (pure, seeded, tested)
  elevenlabs.ts TTS, voice library, music
  demo.ts       fixtures for keyless mode
src/app/api/*   thin route handlers, one per pipeline step
src/components  single-page UI
```

Design choices:

- **Workflow, not an agent.** Each step has a known input and output, so the code orchestrates and every LLM call returns a typed object (structured outputs + Zod). That makes it debuggable, cacheable and evaluable. Agentic tool use earns its place later, in open-ended jobs like competitor research.
- **Provider-agnostic by design.** All model calls go through one `generateObject` function, so switching models is config, not a refactor, and the same eval suite can compare them.
- **Rules first, then the judge.** Length and banned phrases are cheap to check exactly, and LLM judges are bad at them. The judge handles what rules can't: tone and whether the copy sounds native.
- **Per-language speaking rates.** German and Polish fit fewer words in 15 seconds than English. A shared word limit is the most common reason localized audio ads overrun the slot.
- **Evals are a prior, not the truth.** The simulator keeps a gap between the eval score and the real CTR on purpose, so the brief can point out when offline evals disagreed with the market. That feedback is what should improve the evals over time.

## Honest limits

- **Performance data is simulated.** No ad platform is connected yet, so the "learn" step runs on a seeded simulator. The bandit and the brief are real; the clicks are not.
- **The judge is uncalibrated.** Its scores reflect a rubric, not measured results. Calibrating it against live data is step 2 below.
- **No persistence.** A campaign lives in the browser tab. There is no brand memory between runs yet.

## What I'd build next, and why

In order of impact:

1. **A real feedback loop from one platform.** Pull actual delivery and conversion data (Meta or Spotify Ads first, since audio is the wedge) instead of the simulator. Everything downstream already takes `{impressions, clicks}` per variant.
2. **Eval calibration.** Log eval scores next to live results and fit the judge rubric to what actually performs per market. Today the judge says what a creative director _thinks_ works.
3. **Brand memory.** Store the brand kit and each week's learnings, and feed them into the next week's copywriter prompt. That's the "learns as it goes" part. It would also let a marketer edit the kit and lock rules.
4. **Competitive intelligence in the brief.** A research agent watching competitors' ad libraries and summarizing new angles as inputs to next week's experiments.
5. **Video.** The same scripts as captioned vertical video: voice-over + music + stock or generated visuals.
6. **Pronunciation dictionaries** for brand and product names across languages. Mispronounced brand names are the first thing a customer notices.

---
