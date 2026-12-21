import type { Args } from './args';

export interface ToolAnnotations {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
}

/** MCP のツール 1 つ。run の戻り値は structuredContent と、その JSON をテキストとして返す */
export interface ToolDef {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: ToolAnnotations;
  run(db: D1Database, args: Args): Promise<Record<string, unknown>>;
}
