import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ICONS, createDrawer } from './icons';

const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

describe('the explorer’s icons', () => {
  it('has an icon for every name the page and the viewer ask for', () => {
    const asked = new Set([...read('../../../falcon/index.html').matchAll(/data-icon="(\w+)"/g)].map((m) => m[1]));
    for (const m of read('./viewer.js').matchAll(/ICONS\.(\w+)|icon\('\w+',[^)]*\)/g)) {
      if (m[1]) asked.add(m[1]);
      else for (const name of m[0].matchAll(/'(\w+)'/g)) if (name[1] !== 'fullscreen' && name[1] !== 'audio') asked.add(name[1]);
    }
    expect(asked.size).toBeGreaterThan(18);
    for (const name of asked) expect(typeof ICONS[name], name).toBe('function');
    // (and none it draws for nothing)
    expect(Object.keys(ICONS).filter((name) => !asked.has(name))).toEqual([]);
  });

  it('draws one icon a meaning', () => {
    expect(new Set(Object.values(ICONS)).size).toBe(Object.keys(ICONS).length);
  });

  it('swaps each placeholder for a copy of its drawing, drawn once and let go of', () => {
    // a document that is only what the drawer touches
    let drawings = 0;
    let released = 0;
    const node = (tag) => ({ tag, cloneNode() { return node(tag); } });
    const holder = (icon) => ({ dataset: { icon }, replaceWith(n) { this.now = n; } });
    const holders = [holder('Plus'), holder('Close'), holder('Plus')];
    const doc = { createElement: () => ({ firstElementChild: null }), querySelectorAll: (q) => (q === '[data-icon]' ? holders : []) };
    const render = (Icon, host) => {
      drawings += 1;
      host.firstElementChild = node(`svg:${Object.keys(ICONS).find((k) => ICONS[k] === Icon)}`);
      return () => { released += 1; };
    };
    const { svg, drawIcons } = createDrawer({ doc, render });
    drawIcons();
    expect(holders.map((h) => h.now.tag)).toEqual(['svg:Plus', 'svg:Close', 'svg:Plus']);
    expect(holders[0].now).not.toBe(holders[2].now); // (a copy each: a node sits in one place)
    expect(drawings).toBe(2);
    expect(released).toBe(2);
    expect(svg(ICONS.Plus).tag).toBe('svg:Plus');
    expect(drawings).toBe(2);
  });
});
