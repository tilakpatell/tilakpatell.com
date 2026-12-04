import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import SettingsTab from './SettingsTab';
import { DEFAULTS } from '../controls';

const ACTS = [
  { label: 'Change view', note: 'the cockpit, or behind the ship', run: () => {} },
  { label: 'Rick’s portal gun', note: 'a portal ahead', run: () => {} },
];
const tab = (props) => renderToStaticMarkup(<SettingsTab controls={null} onControls={null} onLeave={() => {}} {...props} />);
// (the page's answer to a media query: a touch screen's, or a desktop's)
const pointer = (coarse, kept = {}) => vi.stubGlobal('window', { matchMedia: (q) => ({ matches: /pointer:\s*coarse/.test(q) ? coarse : false, addEventListener() {}, removeEventListener() {} }), localStorage: { getItem: (key) => kept[key] ?? null, setItem() {}, removeItem() {} } });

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

  it('draws the kept universe graphics values before Flying, with no need to open the global settings', () => {
    pointer(true, {
      'tp-sharpness': '1.5',
      'tp-video': JSON.stringify({ v: 1, universeResolution: 'fixed', universeBlur: 'full', universeDefocus: 'low', universeBloom: 'off' }),
    });
    const html = tab({ universeGraphics: true });
    const labels = ['Universe graphics', 'Render resolution', 'Resolution scaling', 'Flight motion blur', 'Corner blur', 'Bloom intensity'];
    for (const label of labels) expect(html).toContain(label);
    expect(html.indexOf('Universe graphics')).toBeLessThan(html.indexOf('Flying'));
    expect(html).toContain('150%');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Fixed<\/button>/);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Full<\/button>/);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Low<\/button>/);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Off<\/button>/);
  });

  it('keeps the full settings link without universe controls in other worlds', () => {
    pointer(false);
    expect(tab()).not.toContain('Render resolution');
    expect(tab()).toContain('Quality, sound levels and this device');
  });

  it('offers direct jumps and optional hops while flying the universe map', () => {
    pointer(false);
    const props = { controls: DEFAULTS, onControls() {} };
    expect(tab(props)).not.toContain('Long jumps');
    const direct = tab({ ...props, universeGraphics: true });
    expect(direct).toContain('Long jumps');
    expect(direct).toMatch(/aria-pressed="true"[^>]*>Direct<\/button>/);
    const hops = tab({ ...props, controls: { ...DEFAULTS, longJump: 'hops' }, universeGraphics: true });
    expect(hops).toMatch(/aria-pressed="true"[^>]*>Hops<\/button>/);
  });

  it('names the preset default separately from explicit display percentages', () => {
    pointer(false);
    expect(tab({ universeGraphics: true })).toContain('aria-valuetext="Preset default"');
  });
});
