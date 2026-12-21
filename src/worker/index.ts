import { Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { accessGuard } from './access';
import type { Env } from './env';
import { AppError } from './errors';
import attachments from './routes/attachments';
import bibtex from './routes/bibtex';
import data from './routes/data';
import drive from './routes/drive';
import entries from './routes/entries';
import exportRoute from './routes/export';
import filters from './routes/filters';
import llm from './routes/llm';
import maintenance from './routes/maintenance';
import mcp from './routes/mcp';
import metadata from './routes/metadata';
import projects from './routes/projects';
import settings from './routes/settings';
import tags from './routes/tags';
import { sameOriginOnly } from './same-origin';
import { securityHeaders } from './security-headers';
import venues, { publicCalendar } from './venues/routes';

export type App = Hono<{ Bindings: Env }>;

export function createApp(): App {
  const app: App = new Hono();
  const api: App = new Hono();

  app.use('*', securityHeaders);

  api.use('*', accessGuard);
  api.use('*', sameOriginOnly);
  api.get('/health', (c) => c.json({ ok: true }));
  api.route('/data', data);
  api.route('/entries', entries);
  api.route('/tags', tags);
  api.route('/projects', projects);
  api.route('/filters', filters);
  api.route('/metadata', metadata);
  api.route('/llm', llm);
  api.route('/bibtex', bibtex);
  api.route('/export', exportRoute);
  api.route('/maintenance', maintenance);
  api.route('/attachments', attachments);
  api.route('/drive', drive);
  api.route('/venues', venues);
  api.route('/settings', settings);
  app.route('/api', api);
  // MCP の入口。/api と同じく、Access の認証を Worker でも確かめる。
  // 将来 /mcp の下に道を足しても認証を外さないよう、配下にも掛けておく
  app.use('/mcp', accessGuard, sameOriginOnly);
  app.use('/mcp/*', accessGuard, sameOriginOnly);
  app.route('/mcp', mcp);
  // カレンダーの購読用。Google カレンダーがログインなしで取りに来るので /api の外に置く
  app.get('/cal/:file', publicCalendar);

  app.onError((err, c) => {
    if (err instanceof AppError) return c.json({ error: err.message }, err.status as ContentfulStatusCode);
    console.error(err);
    return c.json({ error: 'サーバー内部でエラーが発生しました。' }, 500);
  });

  app.notFound((c) => {
    if (c.req.path.startsWith('/api/')) return c.json({ error: 'Not found' }, 404);
    // /cal/ の下は Access の保護の外にあるので、購読用の URL 以外は何も返さない (画面の HTML も返さない)。
    // Access はパスの大文字と小文字を区別しないので、/CAL/ なども同じ扱いにする
    if (c.req.path.toLowerCase().startsWith('/cal/')) return c.text('Not found', 404, { 'x-robots-tag': 'noindex' });
    return c.env.ASSETS.fetch(c.req.raw);
  });

  return app;
}

export default createApp();
