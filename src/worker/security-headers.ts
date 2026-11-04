import type { MiddlewareHandler } from 'hono';
import type { Env } from './env';

/**
 * Worker が返す応答 (/api/ と /cal/) に付けるヘッダー。JSON と予定表しか返さないので、何も読み込ませない。
 * 画面の HTML と静的ファイルのヘッダーは src/web/public/_headers にある
 */
export const SECURITY_HEADERS: Record<string, string> = {
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  // /cal/ の URL には購読用のトークンが入るので、ほかのサイトへ送らない
  'referrer-policy': 'no-referrer',
};

export const securityHeaders: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  await next();
  // 画面の HTML は静的アセットのヘッダーに任せる (上書きしない)
  if (c.req.path.startsWith('/api/') || c.req.path.toLowerCase().startsWith('/cal/')) {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) c.res.headers.set(k, v);
  }
};
