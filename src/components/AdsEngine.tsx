"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { simulate, type SimulationResult } from "@/lib/bandit";
import { calibrateSpeakingRate, withMeasuredAudio } from "@/lib/checks";
import { getJson, postForBlob, postJson, setAccessCode } from "@/lib/client-api";
import { DEFAULT_MARKETS, MARKETS } from "@/lib/markets";
import { fromObserved, parseResultsCsv, resultsTemplate, trackingUrl } from "@/lib/results";
import type { BrandKit, CompetitorReport, WeeklyBrief } from "@/lib/schemas";
import type { AdVariant, AgentStep, Duration, Evaluation, MarketCode } from "@/lib/types";
import { BrandKitCard } from "./BrandKitCard";
import { BriefView } from "./BriefView";
import { CompetitorView } from "./CompetitorView";
import { SimulationView } from "./SimulationView";
import { Button, Chip, ErrorNote, Section } from "./ui";
import { VariantCard } from "./VariantCard";

interface Status {
  llm: boolean;
  elevenlabs: boolean;
  model: string;
  /** Keys exist on the server but need the access code. */
  locked: boolean;
}

interface Voice {
  voiceId: string;
  name: string;
  description: string;
}

type Busy = "brand" | "variants" | "voice" | "music" | "competitors" | "brief" | null;

function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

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
  const [importNote, setImportNote] = useState<string | null>(null);
  const [brief, setBrief] = useState<WeeklyBrief | null>(null);

  // 5. Competitors
  const [competitorUrls, setCompetitorUrls] = useState("");
  const [research, setResearch] = useState<{ report: CompetitorReport; steps: AgentStep[] } | null>(null);

  const [codeInput, setCodeInput] = useState("");

  const refreshStatus = useCallback(() => {
    getJson<Status>("/api/status")
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  // A stored, valid code unlocks on load (sent as a header), so the input only
  // shows when there is no code or it is wrong; it can start empty.
  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  function unlock() {
    setAccessCode(codeInput.trim());
    refreshStatus();
  }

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
    // Measure the real voice-over: it replaces the word-count estimate in the evals.
    voice.onloadedmetadata = () => {
      const seconds = voice.duration;
      if (!Number.isFinite(seconds) || seconds <= 0) return;
      setVariants((prev) =>
        prev.map((x) => (x.id === v.id ? { ...withMeasuredAudio(x, seconds), measuredSeconds: seconds } : x)),
      );
    };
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
    setImportNote(null);
    setBrief(null);
  }

  const landingUrl = url || "https://example.com/";

  async function importResults(file: File) {
    const { rows, errors } = parseResultsCsv(await file.text());
    if (rows.length === 0) {
      setError(errors[0] ?? "No usable rows in that file.");
      return;
    }
    const { result, unmatched } = fromObserved(variants, rows);
    if (result.arms.length === 0) {
      setError("None of the variant ids in that file match this campaign. Use the template's variant_id column.");
      return;
    }
    setSim(result);
    setBrief(null);
    setImportNote(
      [
        `Imported ${result.arms.length} variants from ${file.name}.`,
        unmatched.length ? `${unmatched.length} unknown id(s) skipped.` : "",
        errors.length ? `${errors.length} row(s) rejected: ${errors[0]}` : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
  }

  const runResearch = () =>
    run("competitors", async () => {
      if (!brand) return;
      const urls = competitorUrls
        .split(/[\s,]+/)
        .map((u) => u.trim())
        .filter(Boolean)
        .map((u) => (/^https?:\/\//.test(u) ? u : `https://${u}`))
        .slice(0, 3);
      if (urls.length === 0 && status?.llm) throw new Error("Add one to three competitor URLs.");
      setResearch(
        await postJson<{ report: CompetitorReport; steps: AgentStep[] }>("/api/competitors", {
          brand,
          urls: urls.length ? urls : ["https://beanbox.example/"],
        }),
      );
      setBrief(null);
    });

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
        dataSource: sim.source,
        competitors: research?.report,
      });
      setBrief(res.brief);
    });

  const evaluated = variants.length > 0 && variants.every((v) => v.evaluation);
  const calibration = calibrateSpeakingRate(
    variants.flatMap((v) => (v.measuredSeconds ? [{ ...v, measuredSeconds: v.measuredSeconds }] : [])),
  );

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

      {status?.locked && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white p-3 text-sm dark:border-zinc-800 dark:bg-zinc-900">
          <span className="text-zinc-600 dark:text-zinc-400">
            Public demo: running on fixtures. Have an access code? Unlock live models and voices:
          </span>
          <input
            type="password"
            className="rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
            placeholder="Access code"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && unlock()}
          />
          <Button variant="ghost" onClick={unlock}>
            Unlock
          </Button>
        </div>
      )}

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
        {calibration.length > 0 && (
          <div className="mb-5 rounded-lg bg-zinc-50 p-3 text-xs dark:bg-zinc-950">
            <div className="mb-1 font-medium">⏱ Speaking-rate calibration (measured audio vs. word-count estimate)</div>
            {calibration.map((c) => (
              <div key={c.market}>
                {MARKETS[c.market].flag} {c.ratio >= 1 ? "+" : ""}
                {Math.round((c.ratio - 1) * 100)}% over {c.samples} clip{c.samples > 1 ? "s" : ""}: assumed{" "}
                {c.assumedWps} words/s, this voice reads ~{c.suggestedWps}.
              </div>
            ))}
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
                      trackingUrl={trackingUrl(landingUrl, brand?.brandName ?? "brand", v)}
                    />
                  ))}
              </div>
            </div>
          ))}
      </Section>

      <Section
        step={4}
        title="Launch & learn"
        subtitle="Simulate a week (Thompson sampling, evals as a noisy prior), or import real results from your ad platform."
        disabled={!evaluated}
      >
        <div className="mb-5 flex flex-wrap gap-2">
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
          <Button
            variant="ghost"
            onClick={() =>
              download("ads-engine-results.csv", resultsTemplate(variants, landingUrl, brand?.brandName ?? "brand"))
            }
          >
            ⬇ Results template (CSV)
          </Button>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
            ⬆ Import real results
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void importResults(file);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        <p className="-mt-3 mb-5 text-xs text-zinc-500">
          Each variant has a UTM-tagged tracking link (utm_content = variant id). Export impressions and clicks per
          variant from Meta, Spotify Ads or your analytics, and the same bandit and brief run on real data.
        </p>
        {importNote && (
          <p className="mb-4 text-sm">
            <Chip tone="good">Real data</Chip> {importNote}
          </p>
        )}
        {sim && <SimulationView sim={sim} variants={variants} />}
      </Section>

      <Section step={5} title="Weekly brief" subtitle="What won, why, and what to test next." disabled={!sim}>
        <div className="mb-5 grid gap-3 rounded-xl border border-dashed border-zinc-300 p-4 dark:border-zinc-700">
          <div className="text-sm">
            <b>Optional: competitor research agent.</b>{" "}
            <span className="text-zinc-500">
              It decides which competitor pages to read (homepage, pricing…), then reports their angles and the
              whitespace for you. The brief grounds an experiment in it.
            </span>
          </div>
          <input
            className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
            placeholder={status?.llm ? "competitor-one.com, competitor-two.com (up to 3)" : "Demo: fictional competitors"}
            value={competitorUrls}
            onChange={(e) => setCompetitorUrls(e.target.value)}
          />
          <div>
            <Button variant="ghost" onClick={runResearch} loading={busy === "competitors"}>
              🕵️ Research competitors
            </Button>
          </div>
          {research && <CompetitorView report={research.report} steps={research.steps} />}
        </div>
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
