import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { FIGHTS, actionsOf } from '../../../lib/input/actions.js';
import { rebind } from '../../../lib/input/remap.js';
import { HANDS_KEY, PAD_KEY, saveHands, savePadSettings } from '../../../lib/input/store.js';
import { resetFeelSettings, saveFeelSettings } from '../../../lib/feel/settings.js';
import ControlsSheet from './ControlsSheet.jsx';
import {
  bindingCapsOf,
  clashMapOf,
  countCustomBindings,
  firstNewPadInput,
  inputDisplayName,
  padCapOf,
  paletteSwatchesOf,
  snapshotPadInputs,
  toggleActionsOf,
  totalClashesOf,
  touchLabelOf,
} from './controls.js';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};

const css = readFileSync(new URL('./controlsSheet.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim().replace(/\s+/g, ' '), body: m[2] }));
const decl = (body, prop) => [...body.matchAll(new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*([^;]+)`, 'g'))].map((m) => m[1].trim());

describe('controlsSheet.css follows the menu kit discipline', () => {
  it('measures every length in integer multiples of --hm-u with no px/em/rem/vh/vw', () => {
    const px = [...css.matchAll(/\d*\.?\d+px\b/g)].map((m) => css.slice(css.lastIndexOf('\n', m.index) + 1, css.indexOf('\n', m.index)).trim());
    expect(px).toEqual(['@media (max-width: 900px) {']);
    expect(css).not.toMatch(/\d(r?em|vh|vw|pt)\b/);
    for (const m of css.matchAll(/calc\(var\(--hm-u\) \* (-?[\d.]+)\)/g)) expect(Number.isInteger(Number(m[1]))).toBe(true);
  });

  it('uses only the kit font sizes, colour tokens, zero backdrop-filter/filter/mask/zoom/clip-path/radius', () => {
    for (const r of rules) for (const v of decl(r.body, 'font-size')) expect(v).toMatch(/^var\(--hm-fs-(title|row|note)\)$/);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/\brgb\(/);
    for (const bad of ['filter', 'backdrop-filter', 'mask', 'mix-blend-mode', 'zoom', 'clip-path', 'border-radius']) {
      expect(css).not.toMatch(new RegExp(`(^|[\\s;{-])${bad}\\s*:`));
    }
    expect(css).not.toMatch(/text-transform:\s*(uppercase|capitalize)/);
    expect(css).not.toMatch(/letter-spacing:\s*(?!normal\b)[^;\s]/);
  });

  it('animates opacity only and ships one reduced-motion block', () => {
    const ts = rules.flatMap((r) => decl(r.body, 'transition').map((v) => [r.sel, v])).filter(([, v]) => v !== 'none');
    expect(ts).toEqual([
      ['.hm-controls-panel', 'opacity 150ms ease-out'],
      ['.hm-capture', 'opacity 150ms ease-out'],
    ]);
    expect(css.match(/prefers-reduced-motion/g)).toHaveLength(1);
    expect(css.slice(css.indexOf('@media (prefers-reduced-motion'))).toMatch(/transition: none/);
  });
});

describe('controls.js pure helpers', () => {
  it('maps Xbox, DualSense shapes and generic diamond caps through Cap.jsx descriptors', () => {
    expect(padCapOf('a', 'xbox')).toEqual({ kind: 'text', text: 'A' });
    expect(padCapOf('a', 'playstation')).toEqual({ kind: 'shape', shape: 'cross' });
    expect(padCapOf('y', 'playstation')).toEqual({ kind: 'shape', shape: 'triangle' });
    expect(padCapOf('b', 'generic')).toEqual({ kind: 'place', place: 'e' });
    expect(padCapOf('rt', 'playstation')).toEqual({ kind: 'text', text: 'R2' });
  });

  it('includes chord caps on controller actions', () => {
    const ultimate = actionsOf('flight').find((a) => a.id === 'ultimate');
    const chips = bindingCapsOf(ultimate, null, { hand: 'pad', family: 'playstation' });
    expect(chips[0].chord).toEqual({ kind: 'text', text: 'L1' });
    expect(chips[0].cap).toEqual({ kind: 'shape', shape: 'circle' });
  });

  it('labels every non-null touch id referenced in actions.js', () => {
    for (const f of FIGHTS) {
      for (const a of actionsOf(f)) {
        if (!a.touch) continue;
        expect(touchLabelOf(a.touch), `${f}.${a.id}: ${a.touch}`).not.toBe(a.touch);
      }
    }
  });

  it('collects clashes, custom counts, toggles, swatches and display names', () => {
    const changes = rebind({}, 'flight', 'boost', 'keys', ['KeyF']);
    const bindings = { ...Object.fromEntries(actionsOf('flight').map((a) => [a.id, { keys: [...a.keys], pad: [...a.pad], toggle: false }])), boost: { keys: ['KeyF'], pad: ['a'], toggle: false } };
    expect(clashMapOf(bindings, 'flight', 'keys').boost[0].others).toEqual(['fire']);
    expect(totalClashesOf(bindings, 'flight')).toBe(1);
    expect(countCustomBindings(changes, 'flight')).toBe(1);
    expect(toggleActionsOf().length).toBeGreaterThanOrEqual(5);
    expect(paletteSwatchesOf('protan', 'xwing', true)).toHaveLength(4);
    expect(inputDisplayName('KeyF', 'keys')).toBe('F');
    expect(inputDisplayName('lb+b', 'pad', { family: 'playstation' })).toBe('L1+○');
  });

  it('snapshots held gamepad inputs so confirm presses are not immediately bound', () => {
    const held = { buttons: [{ pressed: true, value: 1 }, { pressed: false, value: 0 }], axes: [0, 0, 0, 0] };
    const baseline = snapshotPadInputs(held);
    expect(firstNewPadInput(held, baseline)).toBe(null);
    const pressed = { buttons: [{ pressed: true, value: 1 }, { pressed: true, value: 1 }], axes: [0, 0, 0, 0] };
    expect(firstNewPadInput(pressed, baseline)).toBe('b');
    const stick = { buttons: [], axes: [0, -0.9, 0, 0] };
    expect(firstNewPadInput(stick, new Set())).toBe('ly-');
  });
});

describe('ControlsSheet component', () => {
  afterEach(() => resetFeelSettings(null));

  it('renders every fight tab, skin accent, and zero nested dialogs', () => {
    const s = html(<ControlsSheet skin="falcon" defaultFight="flight" storage={memory()} />);
    for (const label of ['Flight', 'Gunner', 'Helm', 'Battery', 'Sortie', 'Duel', 'On foot']) expect(s).toContain(`>${label}</button>`);
    expect(s).toContain('--hm-accent:#ffb347');
    expect(s).not.toContain('role="dialog"');
    expect(s).toContain('Controls and accessibility');
    expect(s).toContain('Reset flight to defaults');
    expect(s).toContain('Reset all combat controls');
  });

  it('renders DualSense SVG shapes, generic diamond glyphs, and touch control labels', () => {
    const ps = html(<ControlsSheet skin="xwing" defaultFight="flight" initialHand="pad" initialFamily="playstation" storage={memory()} />);
    expect(ps).toContain('aria-label="cross"');
    expect(ps).toContain('aria-label="triangle"');
    const gen = html(<ControlsSheet defaultFight="flight" initialHand="pad" initialFamily="generic" storage={memory()} />);
    expect(gen).toContain('hm-c-on');
    expect(gen).toContain('hm-c-ring');
    const touch = html(<ControlsSheet defaultFight="flight" initialHand="touch" storage={memory()} />);
    expect(touch).toContain('Left thumb stick');
    expect(touch).toContain('Fire button');
  });

  it('warns on clashes from tp-hands and shows the Swap action', () => {
    const s = memory();
    saveHands(s, rebind({}, 'flight', 'boost', 'keys', ['KeyF']));
    expect(s.m.has(HANDS_KEY)).toBe(true);
    const out = html(<ControlsSheet defaultFight="flight" storage={s} />);
    expect(out).toContain('1 clash');
    expect(out).toContain('Clashes with Fire');
    expect(out).toContain('>Swap</button>');
  });

  it('renders the Controller tuning section with stored tp-pad values', () => {
    const s = memory();
    savePadSettings(s, { layout: 'swapped', dead: 0.3, curve: 1.8, trigger: 0.7 });
    expect(s.m.has(PAD_KEY)).toBe(true);
    const out = html(<ControlsSheet initialSection="Controller" storage={s} />);
    expect(out).toContain('Stick layout');
    expect(out).toContain('30%');
    expect(out).toContain('1.80×');
    expect(out).toContain('70%');
  });

  it('renders the Accessibility section with palette swatches, reduced-motion note, feel sliders and hold-to-toggle rows', () => {
    const s = memory();
    saveFeelSettings(s, { shake: 0.5, rumble: 0.75, contrast: true, palette: 'protan', scale: 1.2 });
    const out = html(<ControlsSheet initialSection="Accessibility" reducedMotion storage={s} />);
    expect(out).toContain('Reduced motion is on in this device');
    expect(out).toContain('High-contrast reticle and words');
    expect(out).toContain('Palette colour preview');
    expect(out).toContain('Screen shake and kick');
    expect(out).toContain('Controller rumble');
    expect(out).toContain('75%');
    expect(out).toContain('120%');
    expect(out).toContain('Audio hit and warning cues');
    expect(out).toContain('Radio and voice captions');
    expect(out).toContain('Hold to toggle');
    expect(out).toContain('Flight · Boost');
  });
});
