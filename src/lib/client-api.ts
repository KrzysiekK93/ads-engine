const CODE_KEY = "ads-engine:access-code";

/** The access code unlocks live models on a public deployment. Kept per browser only. */
export function getAccessCode(): string {
  try {
    return localStorage.getItem(CODE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setAccessCode(code: string) {
  try {
    if (code) localStorage.setItem(CODE_KEY, code);
    else localStorage.removeItem(CODE_KEY);
  } catch {
    // storage blocked: the code just won't persist
  }
}

function headers(json: boolean): HeadersInit {
  const code = getAccessCode();
  return {
    ...(json ? { "content-type": "application/json" } : {}),
    ...(code ? { "x-access-code": code } : {}),
  };
}

async function request(url: string, body?: unknown): Promise<Response> {
  const res = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: headers(body !== undefined),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return res;
}

export const getJson = async <T>(url: string): Promise<T> => (await request(url)).json();
export const postJson = async <T>(url: string, body: unknown): Promise<T> => (await request(url, body)).json();
export const postForBlob = async (url: string, body: unknown): Promise<Blob> => (await request(url, body)).blob();
