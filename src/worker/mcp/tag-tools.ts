import { assertTagName, ensureTagStatements, listTags } from '../db/tags';
import { AppError } from '../errors';
import { type Args, ToolInputError } from './args';
import type { ToolDef } from './types';

/**
 * 新しいタグを作るツール。作るだけで、文献には付けない (付けるのは daicho_add_tags)。
 * 既にあるタグは変えずに existing で返す。消す・名前を変える・並べ替えるのは画面で行う。
 */

export const CREATE_TAGS_MAX = 10;
export const TAG_NAME_MAX = 50;

function tagNames(args: Args): string[] {
  const v = args.names;
  if (!Array.isArray(v) || !v.length) throw new ToolInputError('names は 1 件以上のタグ名の配列で指定してください。');
  if (v.length > CREATE_TAGS_MAX) throw new ToolInputError(`names は 1 回に ${CREATE_TAGS_MAX} 件までです。`);
  const out: string[] = [];
  for (const x of v) {
    if (typeof x !== 'string') throw new ToolInputError('names の要素は文字列で指定してください。');
    let name: string;
    try {
      name = assertTagName(x);
    } catch (e) {
      if (e instanceof AppError) throw new ToolInputError(e.message);
      throw e;
    }
    if (name.length > TAG_NAME_MAX) throw new ToolInputError(`タグ名は ${TAG_NAME_MAX} 字までです: ${name.slice(0, TAG_NAME_MAX)}…`);
    if (!out.includes(name)) out.push(name);
  }
  return out;
}

const createTagsTool: ToolDef = {
  name: 'daicho_create_tags',
  title: 'タグを作る',
  description:
    '新しいタグを作り、タグ一覧の末尾に足します。文献には付けないので、付けるには続けて daicho_add_tags を使ってください。' +
    'すでにあるタグは何も変えずに existing で返します。タグ名にカンマは使えません。' +
    `1 回に ${CREATE_TAGS_MAX} 件まで、タグ名は ${TAG_NAME_MAX} 字まで。タグを消す、名前を変える、並べ替えるのは Daicho の画面で行います。`,
  inputSchema: {
    type: 'object',
    properties: {
      names: {
        type: 'array',
        items: { type: 'string', minLength: 1, maxLength: TAG_NAME_MAX },
        minItems: 1,
        maxItems: CREATE_TAGS_MAX,
        description: '作るタグの名前',
      },
    },
    required: ['names'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  async run(db, args) {
    const names = tagNames(args);
    const before = new Set(await listTags(db));
    const fresh = names.filter((n) => !before.has(n));
    if (fresh.length) await db.batch(ensureTagStatements(db, fresh));
    const after = await listTags(db);
    // 確認のあとに画面で同じ名前が作られても、INSERT OR IGNORE なので重複しない (existing 扱いにはならないが結果は同じ)
    return {
      created: fresh.filter((n) => after.includes(n)),
      existing: names.filter((n) => before.has(n)),
      tags: after,
    };
  },
};

export const TAG_TOOLS: ToolDef[] = [createTagsTool];
