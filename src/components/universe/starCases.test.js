/* global process */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CASES, table } from './starCases';

// Each case's standing on 2026-12-16 (the colours fixed on this branch: starSpectrum.js and starHex are real life's) (starCases.js says what each is): a ratchet. A case that passes
// keeps passing; a case that fails may come nearer, never go further than the distance written here. A fix
// that brings one nearer lowers its number here in the same pull request, so the table shows it.
const STANDING = {
  // (the Sun white, as a camera balanced on it sees it, the site's one white balance: so a daylight camera's
  // reading of it is the one that fails; docs/decisions/2026-12-16-the-sun-is-white-to-a-camera-balanced-on-it.md)
  'colour-sun-d65': 0.01,
  'square-4': 9.42, 'square-mercury': 1.65, 'square-venus': 0.57, 'square-mars': 0.53, 'square-jupiter': 1.48, 'square-neptune': 4.51, 'square-heliopause': 6.91,
  'shade-rock-deep': 24.78, 'shade-hull-deep': 26.93, 'shade-hull-leo': 0.65,
  'penumbra-M': 1.71, 'penumbra-K': 0.72, 'penumbra-A': 1.21, 'penumbra-B': 3.12, 'penumbra-near-sun': 4.73,
  'glint-4': 5.0, 'glint-fits-4': 1.83,
};

describe('the site’s star light against real life', () => {
  const rows = CASES();
  if (process.env.STAR_CASES) writeFileSync(process.env.STAR_CASES, `${table(rows)}\n`);
  it.each(rows.filter((r) => !Number.isNaN(r.off)).map((r) => [r.id, r]))('%s', (id, r) => {
    if (id in STANDING) expect(r.off, `${id}: ${r.what}`).toBeLessThanOrEqual(STANDING[id]);
    else expect(r.pass, `${id} passed on 2026-12-16: ${r.what} (off ${r.off})`).toBe(true);
  });
  it('names every failing case in the standing, and no passing one', () => {
    for (const r of rows) if (!Number.isNaN(r.off)) expect(id(r) in STANDING, r.id).toBe(!r.pass);
  });
});
const id = (r) => r.id;
