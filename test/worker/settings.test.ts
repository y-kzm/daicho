import { describe, expect, it } from 'vitest';
import { AUTOMATION_DEFAULTS, type AppData, type Automation } from '../../src/shared/types';
import { call, type ErrorBody } from './request';

describe('automation settings', () => {
  it('starts with everything on and is part of the app data', async () => {
    expect((await call<Automation>('GET', '/api/settings/automation')).json).toEqual(AUTOMATION_DEFAULTS);
    expect((await call<AppData>('GET', '/api/data')).json.automation).toEqual(AUTOMATION_DEFAULTS);
  });
  it('changes only the given switches and keeps them', async () => {
    const r = await call<Automation>('PATCH', '/api/settings/automation', { oaOnSave: false });
    expect(r.json).toEqual({ ...AUTOMATION_DEFAULTS, oaOnSave: false });
    await call('PATCH', '/api/settings/automation', { issuesOnOpen: false });
    expect((await call<AppData>('GET', '/api/data')).json.automation).toEqual({ oaOnSave: false, issuesOnOpen: false, candidateLatest: true });
  });
  it('rejects unknown switches and values that are not true or false', async () => {
    for (const bad of [{ unknown: true }, { oaOnSave: 'no' }, { oaOnSave: 1 }]) {
      const r = await call<ErrorBody>('PATCH', '/api/settings/automation', bad);
      expect(r.status, JSON.stringify(bad)).toBe(400);
    }
    expect((await call<Automation>('GET', '/api/settings/automation')).json).toEqual(AUTOMATION_DEFAULTS);
  });
});
