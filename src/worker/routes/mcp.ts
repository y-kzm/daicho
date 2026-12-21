import { Hono } from 'hono';
import { listTags } from '../db/tags';
import type { Env } from '../env';

/**
 * 接続確認用の仮の MCP サーバー (Streamable HTTP、状態なし、JSON 応答)。
 * Cloudflare Access の Managed OAuth で Claude からつながるかを確かめるためのもので、本実装ではない。
 * 読み取り専用のツールを 1 つだけ持つ。
 */

const DEFAULT_PROTOCOL = '2025-06-18';
const TOOL = {
  name: 'daicho_list_tags',
  title: 'タグの一覧',
  description: 'Daicho に登録されているタグの名前を、表示順で返します。',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

interface RpcRequest { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown }

const mcp = new Hono<{ Bindings: Env }>();

function result(id: unknown, value: unknown): Record<string, unknown> {
  return { jsonrpc: '2.0', id, result: value };
}

function failure(id: unknown, code: number, message: string): Record<string, unknown> {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } };
}

async function dispatch(db: D1Database, req: RpcRequest): Promise<Record<string, unknown>> {
  const params = (req.params && typeof req.params === 'object' ? req.params : {}) as Record<string, unknown>;
  switch (req.method) {
    case 'initialize':
      return result(req.id, {
        protocolVersion: typeof params.protocolVersion === 'string' ? params.protocolVersion : DEFAULT_PROTOCOL,
        capabilities: { tools: {} },
        serverInfo: { name: 'daicho', version: '0.0.0-spike' },
      });
    case 'ping':
      return result(req.id, {});
    case 'tools/list':
      return result(req.id, { tools: [TOOL] });
    case 'tools/call': {
      if (params.name !== TOOL.name) return failure(req.id, -32602, `Unknown tool: ${String(params.name)}`);
      const tags = await listTags(db);
      return result(req.id, { content: [{ type: 'text', text: JSON.stringify({ tags }) }], structuredContent: { tags } });
    }
    default:
      return failure(req.id, -32601, `Method not found: ${String(req.method)}`);
  }
}

mcp.post('/', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(failure(null, -32700, 'Parse error'), 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return c.json(failure(null, -32600, 'Invalid Request'), 400);
  const req = body as RpcRequest;
  if (req.jsonrpc !== '2.0' || typeof req.method !== 'string') return c.json(failure(req.id, -32600, 'Invalid Request'), 400);
  // id の無いものは通知。応答の本文は返さない
  if (req.id === undefined || req.id === null) return c.body(null, 202);
  return c.json(await dispatch(c.env.DB, req));
});

// サーバーからの通知 (SSE) は出さない
mcp.all('/', (c) => c.json(failure(null, -32000, 'Method not allowed'), 405, { allow: 'POST' }));

export default mcp;
