"use client";

import { useEffect, useRef, useState } from "react";
import { simulate, type SimulationResult } from "@/lib/bandit";
import { postForBlob, postJson } from "@/lib/client-api";
import { DEFAULT_MARKETS, MARKETS } from "@/lib/markets";
import type { BrandKit, WeeklyBrief } from "@/lib/schemas";
import type { AdVariant, Duration, Evaluation, MarketCode } from "@/lib/types";
import { BrandKitCard } from "./BrandKitCard";
import { BriefView } from "./BriefView";
import { SimulationView } from "./SimulationView";
import { Button, Chip, ErrorNote, Section } from "./ui";
import { VariantCard } from "./VariantCard";

interface Status {
  llm: boolean;
  elevenlabs: boolean;
  model: string;
}

interface Voice {
  voiceId: string;
  name: string;
  description: string;
}

type Busy = "brand" | "variants" | "voice" | "music" | "brief" | null;

export function AdsEngine() {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);

  // 1. Brand
  const [url, setUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [brand, setBrand] = useState<BrandKit | null>(null);

  // 2. Plan
  const [markets, setMarkets] = useState<MarketCode[]>(DEFAULT_MARKETS);
  const [duration, setDuration] = useState<Duration>(15);
  const [count, setCount] = useState(3);

  // 3. Creative
  const [variants, setVariants] = useState<AdVariant[]>([]);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [voiceId, setVoiceId] = useState<string>("");
  const [voiceReason, setVoiceReason] = useState<string>("");
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const audioCache = useRef(new Map<string, string>());
  const voiceEl = useRef<HTMLAudioElement | null>(null);
  const musicEl = useRef<HTMLAudioElement | null>(null);

  // 4. Learn
  const [sim, setSim] = useState<SimulationResult | null>(null);
  const [seed, setSeed] = useState(42);
  const [brief, setBrief] = useState<WeeklyBrief | null>(null);

  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  async function run<T>(what: Busy, fn: () => Promise<T>) {
    setBusy(what);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  const buildBrand = () =>
    run("brand", async () => {
      const res = await postJson<{ brand: BrandKit }>("/api/brand", {
        url: url || undefined,
        text: notes || undefined,
      });
      setBrand(res.brand);
      setVariants([]);
      setSim(null);
      setBrief(null);
      if (status?.elevenlabs) castVoice(res.brand);
    });

  const castVoice = (b: BrandKit) =>
    run("voice", async () => {
      const res = await postJson<{ voices: Voice[]; pick: { voiceId: string; reason: string } | null }>(
        "/api/voice",
        { brand: b },
      );
      setVoices(res.voices);
      if (res.pick) {
        setVoiceId(res.pick.voiceId);
        setVoiceReason(res.pick.reason);
      }
    });

  const generate = () =>
    run("variants", async () => {
      if (!brand) return;
      const { variants: drafts } = await postJson<{ variants: AdVariant[] }>("/api/variants", {
        brand,
        markets,
        duration,
        count,
      });
      setVariants(drafts);
      setSim(null);
      setBrief(null);
      const { evaluations } = await postJson<{ evaluations: Record<string, Evaluation> }>("/api/evaluate", {
        brand,
        variants: drafts,
      });
      setVariants(drafts.map((v) => ({ ...v, evaluation: evaluations[v.id] })));
    });

  const makeMusic = () =>
    run("music", async () => {
      if (!brand) return;
      const blob = await postForBlob("/api/music", { prompt: brand.musicBrief, seconds: duration + 2 });
      setMusicUrl(URL.createObjectURL(blob));
    });

  function stopAudio() {
    voiceEl.current?.pause();
    musicEl.current?.pause();
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setPlayingId(null);
  }

  async function play(v: AdVariant) {
    if (playingId === v.id) return stopAudio();
    stopAudio();

    // ElevenLabs is configured but no voice could be loaded: say so instead of
    // quietly playing the browser voice, which sounds like a broken integration.
    if (status?.elevenlabs && !voiceId) {
      setError("No ElevenLabs voice loaded. Check the voice error above, or rebuild the brand kit to retry.");
      return;
    }
    // No ElevenLabs key: fall back to the browser's voice so the demo still talks.
    if (!status?.elevenlabs) {
      const u = new SpeechSynthesisUtterance(v.script);
      u.lang = v.market;
      u.onend = () => setPlayingId(null);
      window.speechSynthesis.speak(u);
      setPlayingId(v.id);
      return;
    }

    const key = `${voiceId}:${v.id}`;
    let src = audioCache.current.get(key);
    if (!src) {
      setLoadingAudioId(v.id);
      try {
        const blob = await postForBlob("/api/audio", { text: v.script, voiceId });
        src = URL.createObjectURL(blob);
        audioCache.current.set(key, src);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        return;
      } finally {
        setLoadingAudioId(null);
      }
    }

    const voice = new Audio(src);
    voiceEl.current = voice;
    voice.onended = () => {
      musicEl.current?.pause();
      setPlayingId(null);
    };
    if (musicUrl) {
      const music = new Audio(musicUrl);
      music.volume = 0.18;
      musicEl.current = music;
      void music.play();
    }
    void voice.play();
    setPlayingId(v.id);
  }

  function runSimulation(nextSeed = seed) {
    const arms = variants.map((v) => ({ id: v.id, market: v.market, score: v.evaluation?.score ?? 0.5 }));
    setSim(simulate(arms, { days: 7, seed: nextSeed }));
    setBrief(null);
  }

  const writeBrief = () =>
    run("brief", async () => {
      if (!brand || !sim) return;
      const byId = new Map(variants.map((v) => [v.id, v]));
      const results = sim.arms.map((a) => {
        const v = byId.get(a.id)!;
        return {
          market: v.market,
          angle: v.angle,
          hook: v.hook,
          evalScore: v.evaluation?.score ?? 0,
          impressions: a.impressions,
          clicks: a.clicks,
          probBest: Math.round(a.probBest * 100) / 100,
        };
      });
      const res = await postJson<{ brief: WeeklyBrief }>("/api/brief", {
        brand,
        results,
        liftVsEvenSplit: sim.liftVsEvenSplit,
      });
      setBrief(res.brief);
    });

  const evaluated = variants.length > 0 && variants.every((v) => v.evaluation);

  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Mini Ads Engine</h1>
          <p className="text-zinc-500">Plan → generate → localize → launch → learn. Audio ads from a brand in minutes.</p>
        </div>
        {status && (
          <div className="flex gap-2 text-xs">
            <Chip tone={status.llm ? "good" : "neutral"}>
              {status.model}
            </Chip>
            <Chip tone={status.elevenlabs ? "good" : "neutral"}>
              {status.elevenlabs ? "ElevenLabs · live" : "ElevenLabs · browser voice"}
            </Chip>
          </div>
        )}
      </header>

      <ErrorNote message={error} />

      <Section step={1} title="Brand kit" subtitle="Point the engine at a landing page or paste a brand book.">
        <div className="grid gap-3">
          <input
            className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
            placeholder="https://your-product.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <textarea
            className="min-h-24 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
            placeholder="Optional: brand book notes, tone of voice, words to avoid…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div>
            <Button
              onClick={buildBrand}
              loading={busy === "brand"}
              disabled={status?.llm ? !url && !notes : false}
            >
              {status?.llm ? "Build brand kit" : "Load demo brand"}
            </Button>
          </div>
        </div>
        {brand && <BrandKitCard brand={brand} />}
      </Section>

      <Section step={2} title="Plan" subtitle="Which markets, what format, how many variants to test." disabled={!brand}>
        <div className="grid gap-4">
          <div className="flex flex-wrap gap-2">
            {Object.values(MARKETS).map((m) => {
              const on = markets.includes(m.code);
              return (
                <button
                  key={m.code}
                  onClick={() =>
                    setMarkets((prev) => (on ? prev.filter((c) => c !== m.code) : [...prev, m.code]))
                  }
                  className={`rounded-lg border px-3 py-1.5 text-sm ${
                    on
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                      : "border-zinc-300 dark:border-zinc-700"
                  }`}
                >
                  {m.flag} {m.label}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm">
            <label className="flex items-center gap-2">
              Length
              <select
                className="rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value) as Duration)}
              >
                <option value={15}>15s</option>
                <option value={30}>30s</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              Variants per market
              <input
                type="number"
                min={1}
                max={5}
                value={count}
                onChange={(e) => setCount(Math.min(5, Math.max(1, Number(e.target.value))))}
                className="w-16 rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
              />
            </label>
          </div>
          <div>
            <Button onClick={generate} loading={busy === "variants"} disabled={markets.length === 0}>
              Generate & evaluate {markets.length * count} variants
            </Button>
          </div>
        </div>
      </Section>

      <Section
        step={3}
        title="Creative"
        subtitle="Native copy per market, scored by rule checks + an LLM judge, voiced with ElevenLabs."
        disabled={variants.length === 0}
      >
        {status?.elevenlabs && (
          <div className="mb-5 flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2">
              🎙 Voice
              <select
                className="rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
                value={voiceId}
                onChange={(e) => {
                  setVoiceId(e.target.value);
                  setVoiceReason("");
                }}
              >
                {voices.map((v) => (
                  <option key={v.voiceId} value={v.voiceId}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            {voiceReason && <span className="text-xs text-zinc-500">Cast by the model: {voiceReason}</span>}
            <Button variant="ghost" onClick={makeMusic} loading={busy === "music"}>
              {musicUrl ? "🎵 Regenerate music bed" : "🎵 Add music bed"}
            </Button>
          </div>
        )}
        {markets
          .filter((m) => variants.some((v) => v.market === m))
          .map((m) => (
            <div key={m} className="mb-6">
              <h3 className="mb-2 font-semibold">
                {MARKETS[m].flag} {MARKETS[m].label}
              </h3>
              <div className="grid gap-3 md:grid-cols-3">
                {variants
                  .filter((v) => v.market === m)
                  .map((v) => (
                    <VariantCard
                      key={v.id}
                      variant={v}
                      playing={playingId === v.id}
                      loadingAudio={loadingAudioId === v.id}
                      onPlay={() => play(v)}
                    />
                  ))}
              </div>
            </div>
          ))}
      </Section>

      <Section
        step={4}
        title="Launch & learn"
        subtitle="Simulated week: Thompson sampling shifts budget to what performs. Evals are the prior, not the truth."
        disabled={!evaluated}
      >
        <div className="mb-5 flex gap-2">
          <Button onClick={() => runSimulation()}>{sim ? "Re-run" : "Simulate 7 days"}</Button>
          {sim && (
            <Button
              variant="ghost"
              onClick={() => {
                const next = seed + 1;
                setSeed(next);
                runSimulation(next);
              }}
            >
              New random market (seed {seed + 1})
            </Button>
          )}
        </div>
        {sim && <SimulationView sim={sim} variants={variants} />}
      </Section>

      <Section step={5} title="Weekly brief" subtitle="What won, why, and what to test next." disabled={!sim}>
        <Button onClick={writeBrief} loading={busy === "brief"}>
          Write brief
        </Button>
        {brief && (
          <div className="mt-5">
            <BriefView brief={brief} />
          </div>
        )}
      </Section>

      <footer className="pb-6 text-center text-xs text-zinc-500">
        Demo project. Performance data is simulated; no real ad accounts are touched.
      </footer>
    </div>
  );
}
