import { listProjects, updateProject } from '../db/projects';
import { type Args, optString, reqId, ToolInputError } from './args';
import type { ToolDef } from './types';

/**
 * プロジェクトの名前とメモを変えるツール。
 * メモは上書きになるので、変更前の値を結果に入れて返し、元に戻せるようにする。
 */

export const PROJECT_NOTE_MAX = 4000;

function optNote(args: Args): string | undefined {
  const v = args.note;
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') throw new ToolInputError('note は文字列で指定してください。');
  if (v.length > PROJECT_NOTE_MAX) throw new ToolInputError(`note は ${PROJECT_NOTE_MAX} 字までです。`);
  return v.trim();
}

const updateProjectTool: ToolDef = {
  name: 'daicho_update_project',
  title: 'プロジェクトの名前とメモを変える',
  description:
    'プロジェクトの名前とメモを変えます。指定した項目だけを変え、省いた項目はそのままです。' +
    'メモは追記ではなく置き換えです。今のメモを残したいときは daicho_list_projects で読み、つなげた全文を渡してください。' +
    '結果の previous に変更前の値を返します。同じ名前のプロジェクトがすでにあると変えられません。名前にカンマとコロンは使えません。',
  inputSchema: {
    type: 'object',
    properties: {
      project_id: { type: 'integer' },
      name: { type: 'string', description: '新しい名前' },
      note: { type: 'string', maxLength: PROJECT_NOTE_MAX, description: '新しいメモの全文 (研究の内容や集めたい文献の説明)。空文字でメモを消す' },
    },
    required: ['project_id'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  async run(db, args) {
    const id = reqId(args, 'project_id', 'arguments');
    const name = optString(args, 'name');
    const note = optNote(args);
    if (name === undefined && note === undefined) throw new ToolInputError('name か note の少なくとも一方を指定してください。');
    const before = (await listProjects(db)).find((p) => p.id === id);
    if (!before) throw new ToolInputError('プロジェクトがありません。');
    // 名前の形式と重複は updateProject が確かめ、AppError を投げる
    await updateProject(db, id, { name, note });
    const after = (await listProjects(db)).find((p) => p.id === id);
    return {
      project: { id, name: after?.name ?? before.name, note: after?.note ?? before.note, archived: before.archived },
      previous: { name: before.name, note: before.note },
      changed: [...(name !== undefined && name !== before.name ? ['name'] : []), ...(note !== undefined && note !== before.note ? ['note'] : [])],
    };
  },
};

export const PROJECT_TOOLS: ToolDef[] = [updateProjectTool];
