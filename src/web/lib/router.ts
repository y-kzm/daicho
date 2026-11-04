import { useMemo, useSyncExternalStore } from 'react';
import type { VenueKind } from '../../shared/venues';

/**
 * scope = 開いているプロジェクトの id。無ければ全体 (すべての文献)。
 * project はそのプロジェクトのカンバン画面で、id がそのまま scope になる。
 */
export type Route =
  | { name: 'library'; scope?: number }
  | { name: 'stats'; scope?: number }
  | { name: 'project'; id: number }
  /** 国際会議と論文誌 (論文の台帳とは独立した区画。種類ごとに画面を分ける) */
  | { name: 'venues'; kind: VenueKind }
  /** 設定 (自動の処理、外部サービス、まとめての操作、データ) */
  | { name: 'settings' };

function toId(s: string | undefined): number | undefined {
  if (!s || !/^[1-9]\d*$/.test(s)) return undefined;
  const id = Number(s);
  return Number.isSafeInteger(id) ? id : undefined;
}

/**
 * `#/library` (既定) / `#/stats` / `#/project/:id` (カンバン) /
 * `#/project/:id/library` / `#/project/:id/stats` / `#/conferences` / `#/journals`。解釈できないものはすべて全体の library
 */
export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '');
  if (path === '/stats') return { name: 'stats' };
  // #/venues は、分ける前の URL
  if (path === '/conferences' || path === '/venues') return { name: 'venues', kind: 'conference' };
  if (path === '/journals') return { name: 'venues', kind: 'journal' };
  if (path === '/settings') return { name: 'settings' };
  const m = path.match(/^\/project\/(\d+)(?:\/(library|stats))?$/);
  const id = toId(m?.[1]);
  if (m && id !== undefined) {
    if (m[2] === 'library') return { name: 'library', scope: id };
    if (m[2] === 'stats') return { name: 'stats', scope: id };
    return { name: 'project', id };
  }
  return { name: 'library' };
}

export function toHash(r: Route): string {
  switch (r.name) {
    case 'project': return `#/project/${r.id}`;
    case 'venues': return r.kind === 'journal' ? '#/journals' : '#/conferences';
    case 'settings': return '#/settings';
    case 'stats': return r.scope === undefined ? '#/stats' : `#/project/${r.scope}/stats`;
    default: return r.scope === undefined ? '#/library' : `#/project/${r.scope}/library`;
  }
}

/** ルートが指すプロジェクトの id。全体なら null */
export function scopeOf(r: Route): number | null {
  if (r.name === 'project') return r.id;
  if (r.name === 'venues' || r.name === 'settings') return null;
  return r.scope ?? null;
}

/** 同じ種類の画面を別のスコープで開く (カンバンは全体に無いので一覧にする) */
export function withScope(r: Route, scope: number | null): Route {
  const s = scope ?? undefined;
  if (r.name === 'venues' || r.name === 'settings') return s === undefined ? { name: 'library' } : { name: 'library', scope: s };
  if (r.name === 'stats') return s === undefined ? { name: 'stats' } : { name: 'stats', scope: s };
  if (r.name === 'project' && s !== undefined) return { name: 'project', id: s };
  return s === undefined ? { name: 'library' } : { name: 'library', scope: s };
}

function subscribe(cb: () => void): () => void {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '');
  return useMemo(() => parseHash(hash), [hash]);
}

/** replace: 履歴を積まずに置き換える (存在しない画面からの自動移動用。戻るボタンで同じ移動を繰り返さない) */
export function navigate(r: Route, opts: { replace?: boolean } = {}): void {
  const h = toHash(r);
  if (window.location.hash === h) return;
  if (opts.replace) window.location.replace(h);
  else window.location.hash = h;
}
