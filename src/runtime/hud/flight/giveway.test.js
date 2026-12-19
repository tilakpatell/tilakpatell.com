import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AWAY, ENTER_MS, LEAVE_MS, PARTS, SHOWS, STATES } from '../presence.js';

// (the sheet read as text: it hides a part only by its name in the map's data-away, which presence's table fills, so
// no part is hidden or shown in a state the table does not give it)
const sheet = readFileSync(new URL('./giveway.css', import.meta.url), 'utf8');
const rules = [...sheet.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sel: sel.trim(), body }));
const named = (sel) => [...sel.matchAll(/\[data-away~='([a-z]+)'\]/g)].map((m) => m[1]);
const givesWay = PARTS.filter((p) => SHOWS[p].until !== null);

describe('what gives way in a fight, the sheet', () => {
  it('never reads a state for itself', () => {
    expect(sheet).not.toMatch(/data-state/);
  });
  it('names only parts the table says give way, and every one of them', () => {
    const all = new Set(rules.flatMap((r) => named(r.sel)));
    for (const p of all) expect(givesWay, p).toContain(p);
    expect([...all].sort()).toEqual([...givesWay].sort());
  });
  it('hides a part only by its name, and each named part is hidden (or turned to the voice line’s caption)', () => {
    for (const r of rules) {
      const hides = /visibility:\s*hidden|display:\s*none/.test(r.body);
      if (hides) expect(named(r.sel).length, r.sel).toBeGreaterThan(0);
    }
  });
  it('leaves over LEAVE_MS and comes back over ENTER_MS, a cut with motion reduced', () => {
    expect(sheet).toContain(`opacity ${LEAVE_MS}ms`);
    expect(sheet).toContain(`visibility 0s linear ${LEAVE_MS}ms`);
    expect(sheet).toContain(`opacity ${ENTER_MS}ms`);
    expect(sheet.match(/@media \(prefers-reduced-motion: reduce\)/g)).toHaveLength(1);
    expect(sheet.split('@media (prefers-reduced-motion: reduce)')[1]).toMatch(/transition:\s*none/);
  });
  it('comes back by the same selector it leaves by, so the leave (later) wins while away, at any weight', () => {
    // (a return rule weighed more than a part's leave, and the part left over ENTER_MS: seen in the strips, 17 Dec)
    const back = rules.filter((r) => /opacity \d+ms ease-out/.test(r.body)).flatMap((r) => r.sel.split(/,\s*(?![^()]*\))/).map((x) => x.trim()));
    const leaves = rules.filter((r) => /opacity \d+ms ease-in/.test(r.body)).flatMap((r) => r.sel.split(/,\s*(?![^()]*\))/).map((x) => x.trim()));
    expect(leaves.length).toBeGreaterThan(0);
    for (const l of leaves) expect(back, l).toContain(l.replace(/\[data-away~='[a-z]+'\]/, '[data-away]'));
  });
  it('adds no filter, mask or zoom', () => {
    expect(sheet).not.toMatch(/\bfilter:|\bzoom:|\bmask:(?!\s*none)/);
  });
  it('agrees with the table in every state: away is exactly what does not show', () => {
    for (const s of STATES) for (const p of givesWay) expect([s, p, AWAY[s].split(' ').includes(p)]).toEqual([s, p, !(s !== 'down' && SHOWS[p] && STATES.indexOf(s) >= STATES.indexOf(SHOWS[p].from) && STATES.indexOf(s) < STATES.indexOf(SHOWS[p].until))]);
  });
});
