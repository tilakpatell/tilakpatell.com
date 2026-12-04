import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import SettingsTab from './SettingsTab';

const ACTS = [
  { label: 'Change view', note: 'the cockpit, or behind the ship', run: () => {} },
  { label: 'Rick’s portal gun', note: 'a portal ahead', run: () => {} },
];
const tab = (props) => renderToStaticMarkup(<SettingsTab controls={null} onControls={null} onLeave={() => {}} {...props} />);
// (the page's answer to a media query: a touch screen's, or a desktop's)
const pointer = (coarse) => vi.stubGlobal('window', { matchMedia: (q) => ({ matches: /pointer:\s*coarse/.test(q) ? coarse : false, addEventListener() {}, removeEventListener() {} }), localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });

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

  it('offers a shortcut to Universe graphics in the universe flight menu', () => {
    pointer(false);
    expect(tab({ universeGraphics: true })).toContain('Universe graphics');
    expect(tab()).not.toContain('Universe graphics');
    expect(tab()).toContain('Quality, sound levels and this device');
  });
});
