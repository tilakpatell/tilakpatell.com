import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { CONTROLS } from '../../../lib/video.js';
import SettingsTab from './SettingsTab';
import { DEFAULTS } from '../controls';

const ACTS = [
  { label: 'Change view', note: 'the cockpit, or behind the ship', run: () => {} },
  { label: 'Rick’s portal gun', note: 'a portal ahead', run: () => {} },
];
const tab = (props = {}) => renderToStaticMarkup(<MemoryRouter><SettingsTab {...props} /></MemoryRouter>);
const pointer = (coarse, kept = {}) => vi.stubGlobal('window', {
  location: { search: '', hash: '' },
  screen: coarse ? { width: 820, height: 1180 } : { width: 1280, height: 720 },
  matchMedia: (q) => ({ matches: /pointer:\s*coarse/.test(q) && coarse, addEventListener() {}, removeEventListener() {} }),
  localStorage: { getItem: (key) => kept[key] ?? null, setItem() {}, removeItem() {} },
});

// Scope the chosen radio to its own setting: many different rows offer “Off”.
function selected(html, label) {
  const group = html.split(`role="radiogroup" aria-label="${label}"`)[1]?.split('</div>')[0];
  return group?.match(/<button[^>]*aria-checked="true"[^>]*>([^<]+)<\/button>/)?.[1];
}

describe('the flight menu’s Settings tab', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('has what the thumbs gave up on a touch screen: the view and the portal gun, each a button', () => {
    pointer(true);
    const html = tab({ acts: ACTS });
    expect(html).toContain('In flight');
    expect(html).toContain('Change view');
    expect(html).toContain('Rick’s portal gun');
  });

  it('leaves them out with a keyboard, which has their keys, and when there are none', () => {
    pointer(false);
    expect(tab({ acts: ACTS })).not.toContain('In flight');
    pointer(true);
    expect(tab({ acts: null })).not.toContain('In flight');
    expect(tab({ acts: [] })).not.toContain('In flight');
  });

  it('draws every available video control, sound, motion, data and device settings in the tab itself', () => {
    pointer(false);
    const html = tab();
    for (const control of CONTROLS.filter((c) => !c.shown || c.shown())) {
      const label = control.kind === 'choice' ? `role="radiogroup" aria-label="${control.label}"` : `>${control.label}</label>`;
      expect(html).toContain(label);
    }
    for (const label of ['Render resolution', 'Motion', 'Everything', 'Music', 'Voices', 'Ask before a big download', 'About this device', 'Flying']) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain('Quality, sound levels and this device');
  });

  it('has the look on foot: its speed and its way up, as the visitor kept them', () => {
    pointer(false, { 'tp-look-sense': '1.5', 'tp-look-invert': '1' });
    const html = tab();
    expect(html).toContain('On foot');
    expect(html).toContain('Look speed');
    expect(html).toContain('1.50×');
    expect(html).toMatch(/-invert" type="checkbox" role="switch" checked=""/);
  });

  it('opens with the pilot’s kept picture, sound and data preferences', () => {
    pointer(true, {
      'tp-sharpness': '1.5',
      'tp-video': JSON.stringify({ v: 1, universeResolution: 'fixed', universeBlur: 'full', universeDefocus: 'low', universeBloom: 'off' }),
      'tp-voices': 'off',
      'tp-ask-download': 'off',
    });
    const html = tab();
    expect(html).toContain('aria-valuetext="150%"');
    for (const [label, value] of [['Resolution scaling', 'Fixed'], ['Flight motion blur', 'Full'], ['Corner blur', 'Low'], ['Bloom intensity', 'Off'], ['Voices', 'Off'], ['Ask before a big download', 'Just load']]) {
      expect(selected(html, label)).toBe(value);
    }
  });

  it('offers direct jumps and optional hops while flying the universe map', () => {
    pointer(false);
    const props = { controls: DEFAULTS, onControls() {} };
    expect(tab(props)).not.toContain('Long jumps');
    const direct = tab({ ...props, longJumps: true });
    expect(direct).toContain('Long jumps');
    expect(direct).toMatch(/aria-pressed="true"[^>]*>Direct<\/button>/);
    const hops = tab({ ...props, controls: { ...DEFAULTS, longJump: 'hops' }, longJumps: true });
    expect(hops).toMatch(/aria-pressed="true"[^>]*>Hops<\/button>/);
  });

  it('names the preset default separately from explicit display percentages', () => {
    pointer(false);
    expect(tab()).toContain('aria-valuetext="Preset default"');
  });

  it('embeds the Controls and Accessibility sheet with the active ship skin and fight surface', () => {
    pointer(false);
    const html = tab({ skin: 'destroyer', defaultFight: 'foot' });
    expect(html).toContain('Controls and accessibility');
    expect(html).toContain('--hm-accent:#ff3b3b');
    expect(html).toContain('aria-label="On foot bindings"');
    expect(html).not.toContain('role="dialog"');
  });
});
