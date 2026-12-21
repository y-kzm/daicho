/**
 * MCP のツール引数を読む小さな関数群。
 * 不正な値は ToolInputError を投げ、呼び出し側でツールのエラー (isError) として返す。
 */

export class ToolInputError extends Error {}

export type Args = Record<string, unknown>;

export function asArgs(v: unknown): Args {
  if (v === undefined || v === null) return {};
  if (typeof v !== 'object' || Array.isArray(v)) throw new ToolInputError('arguments はオブジェクトで指定してください。');
  return v as Args;
}

export function optString(args: Args, key: string): string | undefined {
  const v = args[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') throw new ToolInputError(`${key} は文字列で指定してください。`);
  const s = v.trim();
  return s ? s : undefined;
}

export function optBool(args: Args, key: string): boolean | undefined {
  const v = args[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'boolean') throw new ToolInputError(`${key} は true か false で指定してください。`);
  return v;
}

export function optInt(args: Args, key: string, min: number, max: number): number | undefined {
  const v = args[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) {
    throw new ToolInputError(`${key} は ${min} 以上 ${max} 以下の整数で指定してください。`);
  }
  return v;
}

export function optEnum<T extends string>(args: Args, key: string, allowed: readonly T[]): T | undefined {
  const s = optString(args, key);
  if (s === undefined) return undefined;
  if (!(allowed as readonly string[]).includes(s)) throw new ToolInputError(`${key} は ${allowed.join(' / ')} のどれかです。`);
  return s as T;
}

/** 1 以上の整数 id の配列。重複は除く */
export function idArray(args: Args, key: string, max: number): number[] {
  const v = args[key];
  if (!Array.isArray(v) || !v.length) throw new ToolInputError(`${key} は 1 件以上の id の配列で指定してください。`);
  if (v.length > max) throw new ToolInputError(`${key} は 1 回に ${max} 件までです。`);
  for (const x of v) {
    if (typeof x !== 'number' || !Number.isInteger(x) || x < 1) throw new ToolInputError(`${key} の要素は 1 以上の整数です。`);
  }
  return Array.from(new Set(v as number[]));
}

/** オブジェクトの配列 (書き込みツールの items) */
export function itemArray(args: Args, key: string, max: number): Args[] {
  const v = args[key];
  if (!Array.isArray(v) || !v.length) throw new ToolInputError(`${key} は 1 件以上の配列で指定してください。`);
  if (v.length > max) throw new ToolInputError(`${key} は 1 回に ${max} 件までです。`);
  return v.map((x, i) => {
    if (!x || typeof x !== 'object' || Array.isArray(x)) throw new ToolInputError(`${key}[${i}] はオブジェクトで指定してください。`);
    return x as Args;
  });
}

export function reqId(args: Args, key: string, where: string): number {
  const v = args[key];
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) throw new ToolInputError(`${where}.${key} は 1 以上の整数です。`);
  return v;
}
