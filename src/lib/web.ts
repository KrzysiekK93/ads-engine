import "server-only";
import { lookup } from "node:dns/promises";
import { isPrivateAddress } from "./net";

const MAX_REDIRECTS = 3;
const MAX_BYTES = 2_000_000;

export class UnsafeUrlError extends Error {}

/** Reject anything but public http(s) hosts on standard ports. */
async function assertPublicUrl(url: URL) {
  if (!["http:", "https:"].includes(url.protocol)) throw new UnsafeUrlError("Only http(s) URLs are supported");
  if (url.port && !["80", "443"].includes(url.port)) throw new UnsafeUrlError("Only standard ports are allowed");
  if (url.username || url.password) throw new UnsafeUrlError("URLs with credentials are not allowed");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = await lookup(host, { all: true }).catch(() => {
    throw new UnsafeUrlError(`Could not resolve ${host}`);
  });
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new UnsafeUrlError(`${host} resolves to a private address`);
  }
}

/**
 * fetch() for user-supplied URLs. Checks every hop of a redirect chain, so a
 * public URL can't bounce the server into its own network. (A DNS-rebinding
 * race between lookup and connect remains; on a real deployment, also run
 * outbound requests through an egress proxy.)
 */
export async function safeFetch(input: string): Promise<Response> {
  let url = new URL(input);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicUrl(url);
    const res = await fetch(url, {
      redirect: "manual",
      headers: { "user-agent": "ads-engine-demo/0.1", accept: "text/html,*/*;q=0.5" },
      signal: AbortSignal.timeout(15_000),
    });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      url = new URL(location, url);
      continue;
    }
    return res;
  }
  throw new UnsafeUrlError("Too many redirects");
}

export interface Page {
  url: string;
  title: string;
  text: string;
  /** Same-site links found on the page, for an agent to follow. */
  links: string[];
}

/** Fetch a page and reduce it to readable text plus its same-site links. */
export async function fetchPage(input: string): Promise<Page> {
  const res = await safeFetch(input);
  if (!res.ok) throw new Error(`Could not fetch ${input} (${res.status})`);
  const html = (await res.text()).slice(0, MAX_BYTES);
  const base = new URL(res.url || input);

  const links = new Set<string>();
  for (const m of html.matchAll(/<a\s[^>]*href=["']([^"'#]+)["']/gi)) {
    try {
      const link = new URL(m[1], base);
      if (link.hostname === base.hostname && /^https?:$/.test(link.protocol)) {
        link.hash = "";
        links.add(link.toString());
      }
    } catch {
      // ignore malformed hrefs
    }
  }

  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? base.hostname;
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

  return { url: base.toString(), title, text, links: [...links].slice(0, 40) };
}
