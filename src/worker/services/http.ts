import { isPublicUrl } from './public-url';

export interface HttpResult {
  status: number;
  text: string;
}

export interface Http {
  get(url: string, init?: { headers?: Record<string, string> }): Promise<HttpResult>;
  postJson(url: string, body: unknown, headers?: Record<string, string>): Promise<HttpResult>;
  /** Crossref / OpenAlex の polite pool 用に mailto= を付与する */
  withMailto(url: string): string;
  /** リトライ待機。テストでは注入して待機をなくす。 */
  sleep(ms: number): Promise<void>;
}

const DEFAULT_TIMEOUT_MS = 20000;
export const USER_AGENT = 'Mozilla/5.0 (compatible; daicho; +https://github.com/y-kzm/daicho)';

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function parseJson<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

const HOPS_MAX = 5;
/** API の応答でも、これより大きいものは読まない (大きな応答で Worker のメモリと CPU を使い切らないように) */
const BYTES_MAX = 5_000_000;

/**
 * 取得する。転送は自動では追わず、転送先も取得してよい宛先かを 1 回ずつ確かめる
 * (論文のページや doi.org の転送先から、内部の宛先へ向けられないように)。取得できない場合は status 0
 */
async function run(url: string, init: RequestInit, timeoutMs: number): Promise<HttpResult> {
  const signal = AbortSignal.timeout(timeoutMs);
  let current = url;
  let req = init;
  try {
    for (let hop = 0; hop <= HOPS_MAX; hop++) {
      if (!isPublicUrl(current)) return { status: 0, text: '' };
      const res = await fetch(current, { ...req, redirect: 'manual', signal });
      const to = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
      if (!to) return { status: res.status, text: await readLimited(res, BYTES_MAX) };
      await res.body?.cancel().catch(() => undefined);
      const next = new URL(to, current);
      // 別のホストへ転送された場合は、API キーなどの独自のヘッダーを渡さない
      if (next.origin !== new URL(current).origin) req = { ...req, headers: { 'user-agent': USER_AGENT } };
      current = next.toString();
      // 303 と、POST への 301/302 は、ブラウザと同じく GET で取り直す
      if (res.status === 303 || ((res.status === 301 || res.status === 302) && req.method === 'POST')) {
        req = { ...req, method: 'GET', body: undefined };
      }
    }
    return { status: 0, text: '' };
  } catch {
    return { status: 0, text: '' };
  }
}

/** 本文を先頭の max バイトまで読む */
export async function readLimited(res: Response, max: number): Promise<string> {
  if (!res.body) return (await res.text()).slice(0, max);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (size < max) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      size += value.length;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const all = new Uint8Array(Math.min(size, max));
  let at = 0;
  for (const c of chunks) {
    const part = c.subarray(0, Math.min(c.length, all.length - at));
    all.set(part, at);
    at += part.length;
    if (at >= all.length) break;
  }
  return new TextDecoder().decode(all);
}

export function createHttp(opts: { mailto?: string; timeoutMs?: number; sleep?: (ms: number) => Promise<void> }): Http {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const mailto = (opts.mailto ?? '').trim();
  const sleepFn = opts.sleep ?? sleep;
  return {
    sleep: sleepFn,
    get(url, init) {
      return run(url, { method: 'GET', headers: { 'user-agent': USER_AGENT, ...(init?.headers ?? {}) } }, timeoutMs);
    },
    postJson(url, body, headers) {
      return run(
        url,
        { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': USER_AGENT, ...(headers ?? {}) }, body: JSON.stringify(body) },
        timeoutMs,
      );
    },
    withMailto(url) {
      if (!mailto) return url;
      return url + (url.includes('?') ? '&' : '?') + 'mailto=' + encodeURIComponent(mailto);
    },
  };
}
