import { mulberry32, probBest, type ArmStats, type SimulationResult } from "./bandit";
import type { AdVariant } from "./types";

/**
 * Real delivery data in, same learning loop out. The join key is the
 * variant id, which also travels in every tracking link as utm_content, so
 * a platform export or an analytics report can be mapped back to the script.
 */

export interface ObservedRow {
  variantId: string;
  impressions: number;
  clicks: number;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Landing-page link tagged so clicks attribute back to one variant in one market. */
export function trackingUrl(landingUrl: string, brandName: string, variant: Pick<AdVariant, "id" | "market">): string {
  let url: URL;
  try {
    url = new URL(landingUrl);
  } catch {
    url = new URL("https://example.com/");
  }
  url.searchParams.set("utm_source", "ads-engine");
  url.searchParams.set("utm_medium", "audio");
  url.searchParams.set("utm_campaign", `${slug(brandName)}-${variant.market.toLowerCase()}`);
  url.searchParams.set("utm_content", variant.id);
  return url.toString();
}

function csvCell(value: string | number) {
  const s = String(value);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** A template to fill from the ad platform: one row per variant, impressions and clicks left blank. */
export function resultsTemplate(variants: AdVariant[], landingUrl: string, brandName: string): string {
  const header = ["variant_id", "market", "angle", "tracking_url", "impressions", "clicks"];
  const rows = variants.map((v) => [v.id, v.market, v.angle, trackingUrl(landingUrl, brandName, v), "", ""]);
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      out.push(cell);
      cell = "";
    } else cell += ch;
  }
  out.push(cell);
  return out.map((c) => c.trim());
}

const toNumber = (s: string) => Number(s.replace(/[\s ]/g, "").replace(/,(?=\d{3}\b)/g, ""));

/**
 * Parse a results CSV. Accepts comma or semicolon separators (European
 * spreadsheet exports use ";"), any column order, and the common column
 * names platforms use (utm_content / ad name, impressions, clicks / link clicks).
 */
export function parseResultsCsv(text: string): { rows: ObservedRow[]; errors: string[] } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], errors: ["The file needs a header row and at least one data row."] };

  const sep = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const header = splitCsvLine(lines[0], sep).map((h) => h.toLowerCase().replace(/[^a-z]/g, ""));
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
  const idCol = col("variantid", "utmcontent", "adname", "id");
  const impCol = col("impressions", "impr", "imps");
  const clickCol = col("clicks", "linkclicks", "clicksall");

  const missing = [
    idCol < 0 && "variant_id (or utm_content)",
    impCol < 0 && "impressions",
    clickCol < 0 && "clicks",
  ].filter(Boolean);
  if (missing.length) return { rows: [], errors: [`Missing column(s): ${missing.join(", ")}.`] };

  const rows: ObservedRow[] = [];
  const errors: string[] = [];
  lines.slice(1).forEach((line, i) => {
    const cells = splitCsvLine(line, sep);
    const variantId = cells[idCol] ?? "";
    const impressions = toNumber(cells[impCol] ?? "");
    const clicks = toNumber(cells[clickCol] ?? "");
    if (!variantId) return;
    if (!Number.isFinite(impressions) || !Number.isFinite(clicks) || impressions < 0 || clicks < 0) {
      errors.push(`Row ${i + 2}: impressions and clicks must be non-negative numbers.`);
    } else if (clicks > impressions) {
      errors.push(`Row ${i + 2}: more clicks than impressions.`);
    } else {
      rows.push({ variantId, impressions, clicks });
    }
  });
  return { rows, errors };
}

/**
 * Turn observed rows into the same shape the simulator produces, so the
 * results table and the brief work unchanged. The lift estimate compares the
 * clicks actually received with an even split at each variant's observed CTR.
 */
export function fromObserved(variants: AdVariant[], rows: ObservedRow[], seed = 42): {
  result: SimulationResult;
  unmatched: string[];
} {
  const known = new Map(variants.map((v) => [v.id, v]));
  const totals = new Map<string, ObservedRow>();
  const unmatched: string[] = [];
  for (const r of rows) {
    if (!known.has(r.variantId)) {
      unmatched.push(r.variantId);
      continue;
    }
    const prev = totals.get(r.variantId);
    totals.set(r.variantId, {
      variantId: r.variantId,
      impressions: (prev?.impressions ?? 0) + r.impressions,
      clicks: (prev?.clicks ?? 0) + r.clicks,
    });
  }

  const arms: ArmStats[] = [...totals.values()].map((r) => ({
    id: r.variantId,
    market: known.get(r.variantId)!.market,
    impressions: r.impressions,
    clicks: r.clicks,
    trueCtr: r.impressions ? r.clicks / r.impressions : 0,
    shareByDay: [],
    probBest: 0,
  }));

  const rng = mulberry32(seed);
  const liftVsEvenSplit: Record<string, number> = {};
  for (const market of new Set(arms.map((a) => a.market))) {
    const marketArms = arms.filter((a) => a.market === market);
    const pBest = probBest(marketArms, rng);
    for (const a of marketArms) a.probBest = pBest.get(a.id) ?? 0;

    const total = marketArms.reduce((s, a) => s + a.impressions, 0);
    const got = marketArms.reduce((s, a) => s + a.clicks, 0);
    const even = marketArms.reduce((s, a) => s + (total / marketArms.length) * a.trueCtr, 0);
    liftVsEvenSplit[market] = even > 0 ? got / even - 1 : 0;
  }

  return { result: { source: "imported", days: 0, arms, liftVsEvenSplit }, unmatched: [...new Set(unmatched)] };
}
