import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOUNTS } from '../../../lib/flight/turret';
import GunnerHud from './GunnerHud.jsx';
import { blockedWedge, say } from './hudBits';
import { PAIRS } from './pairs';

const html = () => renderToStaticMarkup(<GunnerHud hudRef={{ current: null }} />);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the gunner’s HUD', () => {
  it('starts hidden, for ride.js to write into', () => {
    const h = html();
    expect(h).toContain('data-on="false"');
    expect(h).toContain('data-pilot="false"');
    for (const g of ['who', 'pilot', 'lead', 'lock', 'crew', 'behind', 'mark', 'markName']) expect(h, g).toContain(`data-g="${g}"`);
  });
  it('draws each crew’s faces once, the pilot’s for the gunner and the gunner’s for the pilot', () => {
    const h = html();
    for (const kind of Object.keys(PAIRS)) expect(h.split(`class="gunner-face" data-for="${kind}"`).length - 1, kind).toBe(2);
    expect(h).toContain('<svg');
  });
  it('offers to change seats from either seat, its words by who has asked', () => {
    const h = html();
    expect(h).toContain('Hand over the controls');
    expect(h).toContain('Ask for the controls');
    expect(h).toContain('data-when="asking"');
    expect(h).toContain('C swap seats');
  });
  it('has a sight for each station, and the way out', () => {
    const h = html();
    for (const kind of Object.keys(MOUNTS)) expect(h, kind).toContain(`class="gunner-reticle" data-for="${kind}"`);
    expect(h).toContain('Leave the seat');
    expect(h).toContain('Click to take the guns');
  });
  it('says what its buttons want to ride.js as a tp:gunner event', () => {
    const heard = vi.fn();
    vi.stubGlobal('CustomEvent', class {
      constructor(type, init) {
        this.type = type;
        this.detail = init.detail;
      }
    });
    vi.stubGlobal('window', { dispatchEvent: heard });
    say('fire', true);
    say('fire', false);
    expect(heard.mock.calls.map(([e]) => [e.type, e.detail])).toEqual([
      ['tp:gunner', { what: 'fire', on: true }],
      ['tp:gunner', { what: 'fire', on: false }],
    ]);
  });
  it('shades what a turret can’t reach: the RV’s, behind it, and nothing for one that turns all the way', () => {
    expect(blockedWedge(MOUNTS.falcon.arc)).toBeNull();
    const d = blockedWedge(MOUNTS.rv.arc, 26);
    expect(d).toMatch(/^M0 0 L/);
    // (its two edges behind the ship: y below the middle, +y down)
    const nums = d.match(/-?\d+\.\d+/g).map(Number);
    expect(nums[1]).toBeGreaterThan(0);
    expect(nums.at(-1)).toBeGreaterThan(0);
  });
});
