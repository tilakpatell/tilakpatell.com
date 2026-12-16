import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ask, batch, ending, inputs } from './ask.mjs';

describe('asking the desktop, cheaply', () => {
  it('reads a task from a file with --from', () => {
    const f = join(mkdtempSync(join(tmpdir(), 'ask-')), 'task.md');
    writeFileSync(f, 'Remove the unused import.\nKeep the export.\n');
    expect(inputs('qwen', ['x', '--from', f])).toMatchObject({ name: 'x', task: 'Remove the unused import.\nKeep the export.' });
    expect(inputs('motion', ['x', '--from', f]).prompt).toMatch(/^Remove/);
  });
  it('takes --wait with or without its minutes', () => {
    expect(inputs('qwen', ['x', '--wait']).wait).toBe(120);
    expect(inputs('qwen', ['x', '--wait', '30', '--dry-run'])).toMatchObject({ wait: 30, dryRun: true });
  });
  it('reads a batch as a JSON array or as JSON lines, lists as their fields', () => {
    const arr = batch('[{"name":"a","task":"t","files":["x.js","y.js"],"proof":["p1","p2"],"docs":"none, d"}]');
    expect(arr).toEqual([{ name: 'a', task: 't', files: 'x.js, y.js', proof: 'p1\np2', docs: 'none, d' }]);
    expect(batch('{"name":"a"}\n\n{"name":"b"}\n').map((o) => o.name)).toEqual(['a', 'b']);
  });
  it('files each of a batch as its own issue (dry run)', async () => {
    const [one, two] = batch('{"name":"a","task":"t1","proof":"p","docs":"none, d"}\n{"name":"b","mode":"answer","task":"q?"}');
    expect((await ask('qwen', [], { ...one, dryRun: true })).body).toMatch(/proof: p\ndocs: none, d\n\ntask:\nt1$/);
    expect((await ask('qwen', [], { ...two, dryRun: true })).body).toBe('mode: answer\n\ntask:\nq?');
  });
  it('knows when an issue has ended, and how', () => {
    const i = (state, labels) => ({ state, labels });
    expect(ending(i('open', ['qwen']), [{ body: 'Started' }], 'qwen')).toBeNull();
    expect(ending(i('closed', ['qwen']), [{ body: 'Made: https://x/pull/1' }], 'qwen')).toEqual({ ok: true, text: 'Made: https://x/pull/1' });
    expect(ending(i('open', ['qwen', 'qwen:failed']), [{ body: 'Failed: no server' }], 'qwen')).toEqual({ ok: false, text: 'Failed: no server' });
  });
});
