import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { resetHandheld } from '../../lib/handheld';
import { SECTIONS } from './sections.js';
import Settings from './Settings.jsx';

describe('the settings sheet', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetHandheld();
  });

  it('is a dialog with a list of its sections, each a button that goes to its heading', () => {
    vi.stubGlobal('window', {
      location: { search: '', hash: '' },
      screen: { width: 1280, height: 720 },
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    });
    const html = renderToStaticMarkup(<MemoryRouter initialEntries={['/home']}><Settings onClose={() => {}} /></MemoryRouter>);
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    const rail = html.split('aria-label="Settings sections"')[1].split('</nav>')[0];
    expect([...rail.matchAll(/data-to="([a-z]+)"/g)].map((m) => m[1])).toEqual(SECTIONS.map((s) => s.id));
    for (const s of SECTIONS) expect(rail).toContain(`>${s.label}<`);
    expect(rail).toMatch(/aria-current="true"[^>]*data-to="general"|data-to="general"[^>]*aria-current="true"/);
    for (const s of SECTIONS) expect(html).toContain(`id="settings-${s.id}"`);
  });
});
