import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync(new URL('./Arrive.jsx', import.meta.url), 'utf8');

describe('the arrival cover (Arrive.jsx)', () => {
  it('shows what the universe is waiting on after WAIT_SAY via prepare-wait events', () => {
    expect(src).toMatch(/events\.on\('prepare-wait'/);
    expect(src).toMatch(/held >= WAIT_SAY \? waitingLine\(step, file\) : ''/);
    expect(src).toMatch(/waiting=\{waiting\}/);
  });

  it('emits prepare-skip for the universe when Go in anyway is pressed after WAIT_SKIP', () => {
    expect(src).toMatch(/held >= WAIT_SKIP && shown && !done && onSkip/);
    expect(src).toMatch(/currentRuntime\(\)\?\.events\?\.emit\?\.\('prepare-skip', \{ module: 'universe' \}\)/);
    expect(src).toMatch(/onSkip=\{skip\}/);
  });
});
