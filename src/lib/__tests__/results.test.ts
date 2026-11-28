import { describe, expect, it } from "vitest";
import { fromObserved, parseResultsCsv, resultsTemplate, trackingUrl } from "../results";
import type { AdVariant } from "../types";

const variant = (id: string, market: AdVariant["market"] = "pl-PL"): AdVariant => ({
  id,
  market,
  duration: 15,
  angle: "Freshness",
  hook: "h",
  script: "s",
  cta: "c",
  rationale: "r",
});

describe("trackingUrl", () => {
  it("tags the landing page with the variant id as utm_content and keeps existing params", () => {
    const url = new URL(trackingUrl("https://brewly.example/start?ref=x", "Brewly Coffee", variant("pl-PL-15-1-ab")));
    expect(url.searchParams.get("ref")).toBe("x");
    expect(url.searchParams.get("utm_campaign")).toBe("brewly-coffee-pl-pl");
    expect(url.searchParams.get("utm_content")).toBe("pl-PL-15-1-ab");
  });
});

describe("parseResultsCsv", () => {
  it("round-trips the template once numbers are filled in", () => {
    const csv = resultsTemplate([variant("a"), variant("b")], "https://x.example", "X")
      .split("\n")
      .map((line, i) => (i === 1 ? line.replace(/,,$/, ",1000,20") : i === 2 ? line.replace(/,,$/, ",900,9") : line))
      .join("\n");
    const { rows, errors } = parseResultsCsv(csv);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      { variantId: "a", impressions: 1000, clicks: 20 },
      { variantId: "b", impressions: 900, clicks: 9 },
    ]);
  });

  it("reads semicolon exports with platform column names and thousands separators", () => {
    const { rows } = parseResultsCsv("Ad name;Impressions;Link clicks\na;12 500;150\n");
    expect(rows).toEqual([{ variantId: "a", impressions: 12500, clicks: 150 }]);
  });

  it("rejects impossible rows and reports missing columns", () => {
    expect(parseResultsCsv("variant_id,impressions,clicks\na,10,20\n").errors[0]).toMatch(/more clicks/);
    expect(parseResultsCsv("id,clicks\na,1\n").errors[0]).toMatch(/impressions/);
  });
});

describe("fromObserved", () => {
  it("builds per-market stats, sums duplicate rows and skips unknown ids", () => {
    const { result, unmatched } = fromObserved(
      [variant("a"), variant("b")],
      [
        { variantId: "a", impressions: 5000, clicks: 100 },
        { variantId: "a", impressions: 5000, clicks: 100 },
        { variantId: "b", impressions: 10000, clicks: 50 },
        { variantId: "zzz", impressions: 1, clicks: 0 },
      ],
    );
    expect(result.source).toBe("imported");
    expect(unmatched).toEqual(["zzz"]);
    const a = result.arms.find((x) => x.id === "a")!;
    expect(a.impressions).toBe(10000);
    expect(a.probBest).toBeGreaterThan(0.95);
    expect(result.liftVsEvenSplit["pl-PL"]).toBeCloseTo(0, 5); // equal impressions = an even split
  });
});
