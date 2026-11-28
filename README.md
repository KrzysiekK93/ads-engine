# Mini Ads Engine

[![CI](https://github.com/KrzysiekK93/ads-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/KrzysiekK93/ads-engine/actions/workflows/ci.yml)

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
5. **Measured, not estimated.** Once a voice-over exists, its real length replaces the word-count estimate in the evals, and the app shows how far off the per-language speaking rate was for that voice, with a corrected words-per-second figure.
6. **Launch & learn.** Every variant gets a UTM-tagged tracking link (`utm_content` = variant id). Either simulate a week with Thompson sampling (the eval score is a deliberately noisy _prior_ on CTR: evals predict quality, not performance), or download the results template, fill it from Meta, Spotify Ads or your analytics, and import it. The same bandit stats and brief then run on real data.
7. **Competitor research agent (optional).** Give it up to three competitor sites. The agent decides which pages to read (homepage, pricing, product), within a step budget and only on those sites, then reports their angles, claims and the whitespace for your brand.
8. **Weekly brief.** The model turns the results into a two-minute read: winners per market, cross-market learnings, and next week's experiments with hypotheses, one of them grounded in the competitor whitespace.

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
pnpm test         # bandit, eval checks, CSV import, SSRF guard
pnpm typecheck
pnpm eval         # offline model eval, see below
```

CI runs lint, typecheck, tests and a demo-mode build on every push.

## Deploy (public demo)

The app is safe to put on a public URL with your keys on the server:

- **Demo by default.** Set `ACCESS_CODE` and visitors get the full click-through on fixtures. Only requests carrying the code (entered in the UI, kept in that browser) reach Claude, Gemini or ElevenLabs.
- **Rate limit** on live requests per IP (`RATE_LIMIT_PER_HOUR`, default 60). It is in-memory, so it is a speed bump; the real budget is a spend cap on each provider account.
- **SSRF guard.** User-supplied URLs (brand page, competitor sites) must resolve to public addresses on standard ports, checked again on every redirect hop.

On Vercel: import the repo, add the keys plus `ACCESS_CODE` as environment variables, deploy. Long steps need a plan that allows function durations above 60s (`maxDuration` is set per route).

## Evals

`pnpm eval` runs five fixed, fictional brand kits through copywriting and judging in each market and writes a comparable table to `evals/results/`. Fixed kits mean the run measures the copywriter and the judge, not page scraping. `--judge=anthropic|gemini` scores one model's copy with the other, because a model judging its own output is biased toward it.

Sizing: a full run is about 30 LLM requests (2 per brand × market). The Gemini free tier allows 20 per day, so on a free key run a slice, e.g. `pnpm eval --cases=3 --markets=pl-PL,de-DE`.

<!-- TODO: paste the table from evals/results/*.md here once a run completes -->


## How it's built

```
src/lib/
  pipeline.ts   brand extraction, copywriting, judge, voice casting, brief (prompts live here)
  llm/          generateObject(): prompt in, Zod-typed object out, for Claude or Gemini
                (Claude path: structured outputs + server-side refusal fallbacks)
  agent/        competitor research agent: model picks the next page, code owns loop + limits
  checks.ts     deterministic evals + measured-audio calibration (pure, tested)
  bandit.ts     Thompson sampling + market simulator (pure, seeded, tested)
  results.ts    UTM links, results CSV template/import (pure, tested)
  guard.ts      access code + rate limit;  web.ts / net.ts  SSRF-safe fetching
  elevenlabs.ts TTS, voice library, music
  demo.ts       fixtures for keyless mode
src/app/api/*   thin route handlers, one per pipeline step
src/components  single-page UI
evals/          fixed brand kits + eval runner
```

Design choices:

- **Workflow where the path is known, an agent where it isn't.** The core pipeline has fixed steps, so the code orchestrates and every LLM call returns a typed object (structured outputs + Zod): debuggable, cacheable, evaluable. Competitor research is open-ended (which pages matter depends on what you find), so there the model chooses each step. Its tool calls are typed JSON decisions through the same `generateObject` door, so it runs on either provider, while the code enforces the step budget, the allowed sites and the SSRF guard.
- **Provider-agnostic by design.** All model calls go through one `generateObject` function, so switching models is config, not a refactor, and the same eval suite can compare them.
- **Rules first, then the judge.** Length and banned phrases are cheap to check exactly, and LLM judges are bad at them. The judge handles what rules can't: tone and whether the copy sounds native.
- **Per-language speaking rates.** German and Polish fit fewer words in 15 seconds than English. A shared word limit is the most common reason localized audio ads overrun the slot.
- **Evals are a prior, not the truth.** The simulator keeps a gap between the eval score and the real CTR on purpose, so the brief can point out when offline evals disagreed with the market. That feedback is what should improve the evals over time.

## Honest limits

- **No live platform connection.** Real results come in as a CSV export; nothing is pulled from an ad API automatically, and the simulator is still the default.
- **The judge is uncalibrated.** Its scores reflect a rubric, not measured results. Calibrating it against live data is step 2 below.
- **No persistence.** A campaign lives in the browser tab. There is no brand memory between runs yet.

## What I'd build next, and why

In order of impact:

1. **A live connection to one platform.** Replace the CSV step with the Meta or Spotify Ads reporting API (audio is the wedge), and add conversions, not just clicks. The import path already maps `{variant_id, impressions, clicks}` onto the bandit and the brief.
2. **Eval calibration.** Log eval scores next to live results and fit the judge rubric to what actually performs per market. Today the judge says what a creative director _thinks_ works.
3. **Brand memory.** Store the brand kit and each week's learnings, and feed them into the next week's copywriter prompt. That's the "learns as it goes" part. It would also let a marketer edit the kit and lock rules.
4. **Competitor research on ad libraries.** Point the agent at the Meta Ad Library and run it weekly, so new competitor angles show up in the brief without anyone asking.
5. **Video.** The same scripts as captioned vertical video: voice-over + music + stock or generated visuals.
6. **Pronunciation dictionaries** for brand and product names across languages. Mispronounced brand names are the first thing a customer notices.

---
