import { Hono } from 'hono';
import type { Env } from '../env';
import { AppError } from '../errors';
import { asArgs, ToolInputError } from '../mcp/args';
import { PROJECT_TOOLS } from '../mcp/project-tools';
import { READ_TOOLS } from '../mcp/read-tools';
import { TAG_TOOLS } from '../mcp/tag-tools';
import type { ToolDef } from '../mcp/types';
import { WRITE_TOOLS } from '../mcp/write-tools';

/**
 * Daicho の MCP サーバー (Streamable HTTP、状態なし、JSON 応答)。
 * 認証は Cloudflare Access の Managed OAuth と、Worker の accessGuard で行う。
 * 読み取りのツール、足すだけの書き込みのツール (タグ、プロジェクト)、タグを作るツール、プロジェクトの名前とメモを変えるツールを持つ。
 */

const DEFAULT_PROTOCOL = '2025-06-18';
const SERVER_VERSION = '0.3.0';
const TOOLS: ToolDef[] = [...READ_TOOLS, ...WRITE_TOOLS, ...TAG_TOOLS, ...PROJECT_TOOLS];
const TOOL_BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

const INSTRUCTIONS = [
  'Daicho は研究用の文献台帳です。文献 (論文、RFC、Internet-Draft など) にタグを付け、研究プロジェクトに振り分けて管理します。',
  'たまった文献を整理するときの手順:',
  '1. daicho_list_tags と daicho_list_projects で、使えるタグと各プロジェクトのメモ (集めたい文献の説明) を読む。',
  '2. daicho_search_entries の untagged、no_project、not_in_project_id、added_since で、未整理の文献を探す。判断に要約が足りなければ daicho_get_entries で全項目を読む。',
  '3. 根拠のあるものだけを daicho_add_tags と daicho_add_to_project で足す。迷うものは足さずに、ユーザーに候補として示す。',
  'タグはなるべく登録済みのものを使う。合うタグが無いときは、タグ名と付ける文献を示してユーザーの了承を得てから daicho_create_tags で作り、daicho_add_tags で付ける。似た名前のタグを増やさない。プロジェクトに入れるときの状態は、特に理由がなければ既定の「気になる」にする。',
  'このサーバーからは、タグを外す、タグを消す・名前を変える・並べ替える、プロジェクトから外す、状態を変える、文献を消すことはできない。必要なら Daicho の画面で行うようユーザーに伝える。',
  'プロジェクトのメモが空だと振り分けの根拠が無い。ユーザーから研究の内容を聞き、daicho_update_project でメモに書いてから振り分ける。名前やメモを変えるときは、変更の内容を示してユーザーの了承を得る。メモは置き換えなので、書く前に今のメモを読み、読んだメモを expected_note に渡す。',
  '書き込んだあとは、どのタグを作ったか、何件にどのタグやプロジェクトを足したか、どのプロジェクトの名前やメモを変えたかをユーザーに報告する。',
].join('\n');

const toolList = TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations }));

interface RpcRequest { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown }

const mcp = new Hono<{ Bindings: Env }>();

function result(id: unknown, value: unknown): Record<string, unknown> {
  return { jsonrpc: '2.0', id, result: value };
}

function failure(id: unknown, code: number, message: string): Record<string, unknown> {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } };
}

/** 入力の誤りと業務上のエラーは、Claude が読んで直せるようツールのエラー (isError) として返す */
async function callTool(db: D1Database, tool: ToolDef, rawArgs: unknown): Promise<Record<string, unknown>> {
  try {
    const out = await tool.run(db, asArgs(rawArgs));
    return { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out };
  } catch (e) {
    if (e instanceof ToolInputError || e instanceof AppError) return { content: [{ type: 'text', text: e.message }], isError: true };
    throw e;
  }
}

async function dispatch(db: D1Database, req: RpcRequest): Promise<Record<string, unknown>> {
  const params = (req.params && typeof req.params === 'object' ? req.params : {}) as Record<string, unknown>;
  switch (req.method) {
    case 'initialize':
      return result(req.id, {
        protocolVersion: typeof params.protocolVersion === 'string' ? params.protocolVersion : DEFAULT_PROTOCOL,
        capabilities: { tools: {} },
        serverInfo: { name: 'daicho', version: SERVER_VERSION },
        instructions: INSTRUCTIONS,
      });
    case 'ping':
      return result(req.id, {});
    case 'tools/list':
      return result(req.id, { tools: toolList });
    case 'tools/call': {
      const tool = typeof params.name === 'string' ? TOOL_BY_NAME.get(params.name) : undefined;
      if (!tool) return failure(req.id, -32602, `Unknown tool: ${String(params.name)}`);
      return result(req.id, await callTool(db, tool, params.arguments));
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
