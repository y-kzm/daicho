import { AUTOMATION_DEFAULTS, AUTOMATION_KEYS, type Automation } from '../../shared/types';
import { AppError } from '../errors';

const KEY = 'automation';

/** 保存した設定を読む。無い項目と壊れた値は、既定 (動く) として読む */
export async function getAutomation(db: D1Database): Promise<Automation> {
  const r = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(KEY).first<{ value: string }>();
  let saved: Record<string, unknown> = {};
  try {
    const v: unknown = JSON.parse(r?.value ?? '{}');
    if (v && typeof v === 'object' && !Array.isArray(v)) saved = v as Record<string, unknown>;
  } catch {
    saved = {};
  }
  const out = { ...AUTOMATION_DEFAULTS };
  for (const k of AUTOMATION_KEYS) if (typeof saved[k] === 'boolean') out[k] = saved[k] as boolean;
  return out;
}

/** 一部の項目だけを変える。知らない項目と、真偽値でない値は 400 */
export async function setAutomation(db: D1Database, patch: unknown): Promise<Automation> {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new AppError('リクエスト本文が不正です。');
  const next = await getAutomation(db);
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
    if (!(AUTOMATION_KEYS as string[]).includes(k) || typeof v !== 'boolean') throw new AppError('設定の項目が不正です。');
    next[k as keyof Automation] = v;
  }
  await db
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .bind(KEY, JSON.stringify(next))
    .run();
  return next;
}
