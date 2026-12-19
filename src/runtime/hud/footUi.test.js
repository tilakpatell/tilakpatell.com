import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PIPS, createFlightCluster } from './cluster.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

const SHEETS = [
  ['cluster.css', read('./cluster.css')],
  ['hud.css', read('./hud.css')],
  ['imperial/tour.css', read('../imperial/tour.css')],
  ['aboard/shipSwitch.css', read('../../components/universe/aboard/shipSwitch.css')],
  ['surface/surface.css', read('../../components/galaxy/surface/surface.css')],
  ['surface/roamHud.css', read('../../components/galaxy/surface/roamHud.css')],
  ['deathstar/inside.css', read('../../components/deathstar/inside/inside.css')],
];

describe('frameless on-foot, exterior and interior combat UI', () => {
  it.each(SHEETS)('%s keeps zero backdrop-filter over live 3D', (_name, css) => {
    expect(stripComments(css)).not.toMatch(/backdrop-filter\s*:/i);
  });

  it('removes :has() selectors from cluster.css and keeps .fc-foot frameless', () => {
    const css = stripComments(read('./cluster.css'));
    expect(css).not.toContain(':has(');
    expect(css).toContain(':where(.hud-arms-rack[data-empty]):not(hud-none):not(hud-nil)');
    expect(css).toContain(':where(.hud-abilities[data-press] > .hud-ability):not(hud-none):not(hud-nil)');
    expect(css).toMatch(/\.hud-cluster\.fc-foot \.hud-glass\):not\(hud-none\):not\(hud-nil\) \{[^}]*background: none/);
    expect(css).toMatch(/\.hud-cluster\.fc-foot \.hud-glass\):not\(hud-none\):not\(hud-nil\) \{[^}]*border: 0/);
  });

  it('toggles data-empty on .hud-arms-rack when a weapon has no rack rounds', () => {
    const el = () => {
      const attrs = new Set();
      const vars = new Map();
      return {
        textContent: '',
        hidden: false,
        dataset: {},
        style: { setProperty: (k, v) => vars.set(k, v), getPropertyValue: (k) => vars.get(k) ?? '' },
        toggleAttribute: (n, on) => (on ? attrs.add(n) : attrs.delete(n)),
        hasAttribute: (n) => attrs.has(n),
      };
    };
    const rack = el();
    const parts = { '.hud-vitals': el(), '.hud-vitals-n': el(), '.hud-arms': el(), '.hud-arms-name': el(), '.hud-arms-rack': rack, '.hud-arms-heat': el() };
    const many = { '.hud-arms-line': [el(), el(), el()], '.hud-arms-pip': Array.from({ length: PIPS }, el) };
    const root = { ...el(), querySelector: (s) => parts[s] ?? null, querySelectorAll: (s) => many[s] ?? [] };
    const writer = createFlightCluster();
    writer.place(root, { on: true, vitals: null, arms: { name: 'Primary', line: 'primary', index: 0, ammo: 0, max: 0, filling: 0 } });
    expect(rack.hasAttribute('data-empty')).toBe(true);
    writer.place(root, { on: true, vitals: null, arms: { name: 'Torpedoes', line: 'ordnance', index: 2, ammo: 2, max: 4, filling: 0 } });
    expect(rack.hasAttribute('data-empty')).toBe(false);
  });

  it('keeps Star Destroyer interior telemetry >= 0.7rem with zero 10px micro-text and renders the optical sortie reticle', () => {
    const tourCss = stripComments(read('../imperial/tour.css'));
    expect(tourCss).not.toMatch(/font(?:-size)?\s*:[^;]*\b10px\b/i);
    expect(tourCss).toContain('.imperial-sortie-reticle');
    expect(tourCss).toMatch(/\.imperial-holo-readout,\s*\.imperial-vec-panel\s*\{[^}]*border:\s*0/);
    expect(tourCss).toMatch(/\.imperial-launch-rail\s*\{[^}]*border:\s*0/);
    const interior = read('../imperial/Interior.jsx');
    expect(interior).toContain('flying && !ui.busy && !ui.error && (');
    expect(interior).toContain('className="imperial-sortie-reticle"');
  });

  it('keeps floating outside-ship strips and .fc-foot outside boxed skin frames', () => {
    const frames = stripComments(read('../../components/universe/frames.css'));
    const skins = stripComments(read('../../components/universe/skins.css'));
    expect(frames).toContain('.universe-cluster:not(.fc-foot) .hud-glass');
    expect(frames).not.toMatch(/\.universe-toprow[\s\S]*?\.universe-prompt/);
    expect(skins).not.toMatch(/\.universe-prompt[^}]*background-color:\s*var\(--skin-glass\)/);
  });

  it('keeps keycap signs, Swiss-grid launch rail, attacks strip and AttackSight button spacing aligned without :has()', () => {
    const tourCss = stripComments(read('../imperial/tour.css'));
    const universeHud = stripComments(read('../../components/universe/hud.css'));
    expect(tourCss).not.toContain(':has(');
    expect(tourCss).toMatch(/\.imperial-rail-row\s*\{[^}]*grid-template-columns:\s*5\.2rem minmax\(0,\s*1fr\) auto/);
    expect(tourCss).toMatch(/\.imperial-attacks-strip\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(8\.1rem,\s*max-content\)\)/);
    expect(tourCss).toMatch(/\.imperial-cap\s*\{[^}]*min-inline-size:\s*1\.75rem/);
    expect(universeHud).toMatch(/\.universe-sight-buttons button\s*\{[^}]*gap:\s*8px/);
  });
});
