import { describe, expect, it } from 'vitest';
import { LEVELS, SCRIPTS, planMarkdown, planOf, scriptArgs, sizeOf } from './proof-plan.mjs';

const sheet = { ref: 'claude/hull', proof: 'sheet', routes: '/universe,/galaxy/hoth/surface' };

describe('a desktop proof’s plan', () => {
  it('takes a sheet at Ultra and Low, 4K, by default', () => {
    const p = planOf(sheet);
    expect(p).toMatchObject({ proof: 'sheet', levels: ['ultra', 'low'], width: 3840, height: 2160, routes: ['/universe', '/galaxy/hoth/surface'], pr: false });
    expect(planMarkdown(p)).toMatch(/3840 × 2160/);
  });
  it('takes every level, a size and the frame options', () => {
    const p = planOf({ ...sheet, proof: 'frames', levels: 'ultra, high,mid,low', size: '2560x1440', seconds: '20', budget_ms: '8.3' });
    expect(p).toMatchObject({ levels: LEVELS, width: 2560, height: 1440, seconds: 20, budgetMs: 8.3 });
  });
  it('refuses a ref that is not this repository’s own branch, tag or commit', () => {
    for (const ref of ['', '-x', 'a..b', 'refs/pull/12/head', 'main;rm', 'a b', '$(x)']) expect(() => planOf({ ...sheet, ref })).toThrow(/ref/);
  });
  it('refuses a proof, a level, a size or a route it does not know', () => {
    expect(() => planOf({ ...sheet, proof: 'shell' })).toThrow(/proof/);
    expect(() => planOf({ ...sheet, levels: 'insane' })).toThrow(/level/);
    expect(() => sizeOf('99999x1')).toThrow(/size/);
    expect(() => sizeOf('8000x4000')).toThrow(/7680/);
    expect(() => planOf({ ...sheet, routes: '/a;rm -rf' })).toThrow(/route/);
    expect(() => planOf({ ...sheet, routes: '' })).toThrow(/needs routes/);
    expect(() => planOf({ ...sheet, seconds: '600', proof: 'frames' })).toThrow(/seconds/);
  });
  it('runs only an allow-listed script, with its arguments and only its own settings', () => {
    const p = planOf({ ref: 'claude/x', proof: 'script', script: 'reveal-check', args: 'universe galaxy CHECK=1 QUALITY=ultra' });
    expect(p.script).toMatchObject({ file: SCRIPTS['reveal-check'].file, args: ['universe', 'galaxy'], env: { CHECK: '1', QUALITY: 'ultra' }, draws: true });
    expect(planOf({ ref: 'x', proof: 'script', script: 'hero-clips' }).script.draws).toBe(false);
    expect(() => planOf({ ref: 'x', proof: 'script', script: '../../evil' })).toThrow(/script/);
    expect(() => planOf({ ref: 'x', proof: 'script', script: 'desktop/proof' })).toThrow(/script/);
    expect(() => planOf({ ref: 'x', proof: 'script', script: 'Evil.mjs' })).toThrow(/script/);
  });
  it('runs any scripts/<name>.mjs on the ref, served as asked', () => {
    expect(planOf({ ref: 'x', proof: 'script', script: 'deck-rooms-shots.mjs' }).script).toMatchObject({ name: 'deck-rooms-shots', file: 'scripts/deck-rooms-shots.mjs', serve: 'dev' });
    expect(planOf({ ref: 'x', proof: 'script', script: 'reveal-check', serve: 'dist' }).script.serve).toBe('dist');
    expect(() => planOf({ ref: 'x', proof: 'script', script: 'a', serve: 'ssh' })).toThrow(/serve/);
  });
  it('gives a script no way into the shell, the path or a key', () => {
    for (const t of ['NODE_OPTIONS=--require=x', 'PATH=C:/x', 'CHROME=x', 'PROOF_RENDERERS=x', 'GH_TOKEN=x', 'R2_ACCESS_KEY_ID=x', 'MESHY_API_KEY=x', 'HTTPS_PROXY=x', 'OUT=x']) expect(() => scriptArgs(t)).toThrow(/steers/);
    expect(scriptArgs('SHIPS=destroyer,falcon LEVELS=ultra,low STATES=idle TILE=2 JOBS=1 x').env).toEqual({ SHIPS: 'destroyer,falcon', LEVELS: 'ultra,low', STATES: 'idle', TILE: '2', JOBS: '1' });
    expect(() => scriptArgs('a&&b')).toThrow(/only letters/);
    expect(() => scriptArgs('$(whoami)')).toThrow(/only letters/);
    expect(() => scriptArgs('"quoted"')).toThrow(/only letters/);
    expect(() => planOf({ ...sheet, args: 'x' })).toThrow(/script proof only/);
  });
  it('asks a pull request for a lane folder and a branch', () => {
    expect(planOf({ ...sheet, evidence: 'star-destroyer', pr: 'true' })).toMatchObject({ evidence: 'star-destroyer', pr: true });
    expect(() => planOf({ ...sheet, pr: true })).toThrow(/needs evidence/);
    expect(() => planOf({ ...sheet, evidence: '../x', pr: true })).toThrow(/evidence/);
    expect(() => planOf({ ...sheet, ref: 'a'.repeat(40).replace(/a/g, 'f'), evidence: 'x1', pr: true })).toThrow(/not a commit/);
  });
});
