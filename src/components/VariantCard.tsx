"use client";

import { useState } from "react";
import type { AdVariant } from "@/lib/types";
import { Chip, Spinner } from "./ui";

export function VariantCard(props: {
  variant: AdVariant;
  playing: boolean;
  loadingAudio: boolean;
  onPlay: () => void;
  trackingUrl: string;
}) {
  const { variant: v } = props;
  const ev = v.evaluation;

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            {v.angle} · {v.duration}s
          </div>
          <p className="mt-1 font-medium">&ldquo;{v.hook}&rdquo;</p>
        </div>
        {ev && <ScoreBadge score={ev.score} />}
      </div>

      <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{v.script}</p>
      <p className="text-xs italic text-zinc-500">{v.rationale}</p>

      {ev && (
        <div className="flex flex-wrap gap-1">
          {ev.checks.map((c) => (
            <span key={c.id} title={c.detail}>
              <Chip tone={c.pass ? "good" : "bad"}>
                {c.pass ? "✓" : "✗"} {c.label}
              </Chip>
            </span>
          ))}
        </div>
      )}

      {ev?.judge && (
        <div className="rounded-lg bg-zinc-50 p-3 text-xs dark:bg-zinc-950">
          <div className="mb-1 flex gap-3 font-medium">
            <span>Brand {ev.judge.brandFit}/5</span>
            <span>Hook {ev.judge.hookStrength}/5</span>
            <span>Local {ev.judge.localization}/5</span>
          </div>
          <p className="text-zinc-600 dark:text-zinc-400">{ev.judge.notes}</p>
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2">
        <button
          onClick={props.onPlay}
          className="inline-flex w-fit items-center gap-2 rounded-lg border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          {props.loadingAudio ? <Spinner /> : props.playing ? "■" : "▶"}
          {props.playing ? "Stop" : "Play voice-over"}
        </button>
        <CopyLink url={props.trackingUrl} />
      </div>
    </article>
  );
}

function ScoreBadge({ score }: { score: number }) {
  const pct = Math.round(score * 100);
  const color =
    pct >= 75
      ? "bg-emerald-600"
      : pct >= 55
        ? "bg-amber-500"
        : "bg-rose-600";
  return (
    <div className={`shrink-0 rounded-lg px-2.5 py-1 text-sm font-semibold text-white ${color}`} title="Eval score">
      {pct}
    </div>
  );
}

/** The variant's UTM-tagged landing link: utm_content carries the variant id back from analytics. */
function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      title={url}
      onClick={() =>
        navigator.clipboard
          ?.writeText(url)
          .then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          })
          .catch(() => window.prompt("Tracking link", url))
      }
      className="rounded-lg px-2 py-1.5 text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
    >
      {copied ? "✓ Copied" : "🔗 Tracking link"}
    </button>
  );
}
