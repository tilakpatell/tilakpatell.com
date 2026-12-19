import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { InSheet } from './sheet.js';
import SettingsContent from './SettingsContent';

const page = ({ coarse = false, kept = {} } = {}) => vi.stubGlobal('window', {
  location: { search: '', hash: '' },
  screen: coarse ? { width: 390, height: 844 } : { width: 1280, height: 720 },
  matchMedia: (q) => ({ matches: /pointer:\s*coarse/.test(q) && coarse, addEventListener() {}, removeEventListener() {} }),
  localStorage: { getItem: (key) => kept[key] ?? null, setItem() {}, removeItem() {} },
});
const sheet = (path = '/home') => renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><InSheet.Provider value><SettingsContent /></InSheet.Provider></MemoryRouter>);
const menu = (path = '/universe') => renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><SettingsContent className="fm-settings"><p>Flying</p></SettingsContent></MemoryRouter>);
const headings = (html) => [...html.matchAll(/id="settings-([a-z]+)"/g)].map((m) => m[1]);
function selected(html, label) {
  const group = html.split(`role="radiogroup" aria-label="${label}"`)[1]?.split('</div>')[0];
  return group?.match(/<button[^>]*aria-checked="true"[^>]*>([^<]+)<\/button>/)?.[1] ?? null;
}

describe('the one settings panel', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('has its sections in one order, each under a heading openSettings({ at }) can find', () => {
    page();
    expect(headings(sheet())).toEqual(['general', 'graphics', 'picture', 'sound', 'controls', 'data', 'device']);
    expect(headings(sheet('/galaxy'))).toEqual(['general', 'graphics', 'picture', 'sound', 'controls', 'data', 'device']);
  });

  it('says which view the site opens in, from the kept pick', () => {
    page({ kept: { 'tp-start': '"home"' } });
    expect(selected(sheet(), 'Open the site in')).toBe('Classic site');
    page({ kept: { 'tp-start': '"universe"' } });
    expect(selected(sheet(), 'Open the site in')).toBe('Universe');
    page();
    expect(selected(sheet(), 'Open the site in')).toBe(null);
  });

  it('leaves the pick out on a phone and says why', () => {
    page({ coarse: true });
    const html = sheet();
    expect(html).not.toContain('aria-label="Open the site in"');
    expect(html).toContain('bigger screen');
    expect(html).not.toContain('Just load');
  });

  it('puts motion in General, before any graphics', () => {
    page();
    const html = sheet();
    expect(html.indexOf('aria-label="Motion"')).toBeGreaterThan(html.indexOf('id="settings-general"'));
    expect(html.indexOf('aria-label="Motion"')).toBeLessThan(html.indexOf('id="settings-graphics"'));
  });

  it('offers the visit’s three things, and says what starting over forgets and keeps', () => {
    page();
    const html = sheet();
    for (const label of ['Replay the intro', 'Take a tour', 'Start over']) expect(html).toContain(label);
    expect(html).toMatch(/forgets[^<]+keeps/);
  });

  it('folds the universe’s picture under one disclosure on a classic page, shut', () => {
    page();
    const html = sheet('/home');
    expect(html).toContain('Advanced: the universe’s picture');
    expect(html).toMatch(/<details(?![^>]*\bopen)[^>]*>/);
    expect(html).toContain('aria-label="Bloom"');
  });

  it('shows it open in a world and on the map', () => {
    page();
    for (const path of ['/galaxy', '/universe']) {
      const html = sheet(path);
      expect(html).not.toContain('<details');
      expect(html).toContain('The universe’s picture');
      expect(html).toContain('aria-label="Bloom"');
    }
  });

  it('links to the installed worlds from Data', () => {
    page();
    const html = sheet();
    expect(html).toContain('href="/worlds"');
    expect(html.indexOf('href="/worlds"')).toBeGreaterThan(html.indexOf('id="settings-data"'));
    expect(html.indexOf('href="/worlds"')).toBeLessThan(html.indexOf('id="settings-device"'));
  });

  it('draws the same sections in the universe’s menu, its own controls first and the picture open', () => {
    page();
    const html = menu();
    expect(html.indexOf('Flying')).toBeLessThan(html.indexOf('id="settings-general"'));
    expect(headings(html).filter((id) => id !== 'picture')).toEqual(['general', 'graphics', 'sound', 'controls', 'data', 'device']);
    expect(html).not.toContain('<details');
    expect(html.indexOf('aria-label="Bloom"')).toBeGreaterThan(html.indexOf('id="settings-graphics"'));
    expect(html.indexOf('aria-label="Bloom"')).toBeLessThan(html.indexOf('id="settings-sound"'));
  });

  it('wires every row hint id to an aria-describedby control', () => {
    page();
    const html = sheet('/universe');
    const hints = [...html.matchAll(/<p class="settings-row-hint"[^>]*>/g)].map((m) => m[0]);
    expect(hints.length).toBeGreaterThan(8);
    for (const tag of hints) {
      const id = tag.match(/\bid="([^"]+)"/)?.[1];
      expect(id, tag).toBeTruthy();
      expect(html, `aria-describedby for ${id}`).toContain(`aria-describedby="${id}"`);
    }
  });

  it('hides desktop-only Flight and Compound links on a phone', () => {
    page({ coarse: true });
    const html = sheet();
    expect(html).not.toContain('href="/universe"');
    expect(html).not.toContain('href="/avengers/compound"');
    expect(html).toContain('id="settings-controls"');
  });
});
