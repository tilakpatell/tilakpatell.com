// The party at Granby Ct keeps time from each song's beats, which the owner's
// computer writes with scripts/dickansh-beats/beats.py: these run its own
// unittest suite, made-up click songs whose beats, bars and drops are known,
// and the script end to end on one song already in its folder (no download).
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO, run } from './repo.mjs';
import { missing, python } from './voices-kit.mjs';

// on CI numpy and ffmpeg are installed for this job, so a missing one is a failure there, never a quiet skip
const why = process.env.CI ? null : missing();

describe.skipIf(why)(`the party's beat finder (a unittest suite: up to 60 s)${why ? `: skipped, ${why}` : ''}`, () => {
  it('finds the tempo, the beats, the bars and the drop, and writes them down', async () => {
    const dir = join(REPO, 'scripts', 'dickansh-beats');
    const r = await run(python(), ['-m', 'unittest', 'discover', '-s', dir, '-p', 'test_*.py'], { cwd: dir });
    expect(r.status, r.err).toBe(0);
    expect(r.err).toMatch(/Ran \d+ tests[\s\S]*OK/);
    expect(r.err).not.toMatch(/skipped/);
  }, 60000);
});
