import { assertProjectName, listProjects } from '../db/projects';
import { AppError } from '../errors';
import { type Args, reqId, ToolInputError } from './args';
import type { ToolDef } from './types';

/**
 * プロジェクトの名前とメモを変えるツール。
 * メモは上書きになるので、変更前の値を結果に入れて返し、元に戻せるようにする。
 * expected_note を渡すと、読んだあとにメモが (画面などで) 変わっていた場合は書かない。
 */

export const PROJECT_NOTE_MAX = 4000;

function optText(args: Args, key: string): string | undefined {
  const v = args[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') throw new ToolInputError(`${key} は文字列で指定してください。`);
  return v;
}

/** 名前は空にできない (空を「指定なし」として黙って無視しない) */
function optName(args: Args): string | undefined {
  const v = optText(args, 'name');
  if (v === undefined) return undefined;
  if (!v.trim()) throw new ToolInputError('name は空にできません。');
  try {
    return assertProjectName(v);
  } catch (e) {
    if (e instanceof AppError) throw new ToolInputError(e.message);
    throw e;
  }
}

/** メモは画面と同じく、渡された全文をそのまま保存する (前後の空白も削らない) */
function optNote(args: Args, key: string): string | undefined {
  const v = optText(args, key);
  if (v !== undefined && key === 'note' && v.length > PROJECT_NOTE_MAX) {
    throw new ToolInputError(`note は ${PROJECT_NOTE_MAX} 字までです。`);
  }
  return v;
}

/** 名前とメモを 1 文で変える。expected が null でなければ、メモがその値のときだけ変える */
const UPDATE_SQL =
  'UPDATE projects SET name = COALESCE(?, name), note = COALESCE(?, note) ' +
  'WHERE id = ? AND (? IS NULL OR note = ?)';

const updateProjectTool: ToolDef = {
  name: 'daicho_update_project',
  title: 'プロジェクトの名前とメモを変える',
  description:
    'プロジェクトの名前とメモを変えます。指定した項目だけを変え、省いた項目はそのままです。' +
    'メモは追記ではなく置き換えです。今のメモを残したいときは daicho_list_projects で読み、つなげた全文を note に、読んだときのメモを expected_note に渡してください。' +
    'expected_note を渡すと、読んだあとにメモが変わっていた場合は何も変えずにエラーを返します。' +
    `結果の previous に変更前の値を返します。同じ名前のプロジェクトがすでにあると変えられません。名前にカンマとコロンは使えません。メモは ${PROJECT_NOTE_MAX} 字まで。`,
  inputSchema: {
    type: 'object',
    properties: {
      project_id: { type: 'integer' },
      name: { type: 'string', minLength: 1, description: '新しい名前' },
      note: { type: 'string', maxLength: PROJECT_NOTE_MAX, description: '新しいメモの全文 (研究の内容や集めたい文献の説明)。空文字でメモを消す' },
      expected_note: { type: 'string', description: 'daicho_list_projects で読んだときのメモ。今のメモと違えば何も変えない' },
    },
    required: ['project_id'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  async run(db, args) {
    const id = reqId(args, 'project_id', 'arguments');
    const name = optName(args);
    const note = optNote(args, 'note');
    const expected = optNote(args, 'expected_note');
    if (name === undefined && note === undefined) throw new ToolInputError('name か note の少なくとも一方を指定してください。');
    const projects = await listProjects(db);
    const before = projects.find((p) => p.id === id);
    if (!before) throw new ToolInputError('プロジェクトがありません。');
    if (expected !== undefined && before.note !== expected) {
      throw new ToolInputError('メモが読んだあとに変わっています。daicho_list_projects で読み直してください。');
    }
    if (name !== undefined && projects.some((p) => p.id !== id && p.name === name)) {
      throw new ToolInputError(`同名のプロジェクトが既にあります: ${name}`);
    }
    const ex = expected ?? null;
    let changes = 0;
    try {
      const r = await db.prepare(UPDATE_SQL).bind(name ?? null, note ?? null, id, ex, ex).run();
      changes = r.meta.changes ?? 0;
    } catch (e) {
      // 確認のあとに別の要求が同じ名前を取った場合 (UNIQUE 制約)
      if (/UNIQUE/i.test(String(e))) throw new ToolInputError(`同名のプロジェクトが既にあります: ${name ?? ''}`);
      throw e;
    }
    if (changes === 0) throw new ToolInputError('メモが読んだあとに変わったか、プロジェクトが消えました。daicho_list_projects で読み直してください。');
    const next = { name: name ?? before.name, note: note ?? before.note };
    return {
      project: { id, ...next, archived: before.archived },
      previous: { name: before.name, note: before.note },
      changed: [...(next.name !== before.name ? ['name'] : []), ...(next.note !== before.note ? ['note'] : [])],
    };
  },
};

export const PROJECT_TOOLS: ToolDef[] = [updateProjectTool];
