import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { GateBody, InstallCard, InstallPill } from './InstallCard';
import { cardState, leftText, packFor, sizeText, SMALL, timeText } from './usePack';

const MB = 1048576;
const big = { slug: 'galaxy', bytes: 184 * MB, v: 'a' };
const card = (state, extra = {}) => renderToStaticMarkup(<InstallCard name="The galaxy" why="It’s a big download." state={state} pack={big} onInstall={() => {}} onOpen={() => {}} onLight={() => {}} {...extra} />);

describe('the install card', () => {
  it('checks the pack for the card or a possible install pill, even after Open once', () => {
    expect(packFor('/invincible', false, 'load')).toBeNull();
    expect(packFor('/invincible', false, null)).toBe('/invincible');
    expect(packFor('/invincible', true, 'load')).toBe('/invincible');
    expect(packFor('/invincible', true, null)).toBe('/invincible');
  });

  it('says the pack’s true size and how long it takes', () => {
    expect(sizeText(184 * MB)).toBe('184 MB');
    expect(sizeText(2.44 * MB)).toBe('2.4 MB');
    expect(timeText(184 * MB)).toBe('about 2 min');
    expect(timeText(20 * MB)).toBe('under a minute');
    expect(leftText(30)).toBe('under a minute left');
    // (the size on the button, the time in the sentence: the button asks one thing)
    expect(card('install')).toContain('>Install · 184 MB</button>');
    expect(card('install')).toContain('about 2 min on a fair connection');
  });

  it('shows Open once the install is done, or the world is on this device', () => {
    expect(cardState({ held: true, pack: big, installed: null, busy: false })).toBe('install');
    expect(cardState({ held: true, pack: big, installed: null, busy: true })).toBe('installing');
    expect(cardState({ held: true, pack: big, installed: { v: 'a', bytes: big.bytes }, busy: false })).toBe('open');
    const open = card('open');
    expect(open).toContain('>Open</button>');
    expect(open).not.toContain('Install ·');
  });

  it('opens a light world at once on a desktop', () => {
    expect(cardState({ held: false, pack: { ...big, bytes: SMALL - 1 }, installed: null })).toBe('open');
    expect(cardState({ held: false, pack: big, installed: null })).toBe('install');
    expect(cardState({ held: false, pack: null, installed: null })).toBe('none');
  });

  it('fills a bar, for a screen reader too, while it installs', () => {
    const html = card('installing', { progress: { done: 46 * MB, total: 184 * MB, files: 10, left: 6, eta: 90 } });
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="25"');
    expect(html).toContain('46 MB of 184 MB · about 2 min left');
    expect(html).not.toContain('Install ·');
  });

  it('asks one thing: a primary, “Open once”, a tick to always load, and the × alone to stay light', () => {
    const html = card('install');
    expect(html).toContain('It’s a big download.');
    expect(html.match(/<button/g)).toHaveLength(3); // (the ×, Install, Open once)
    expect(html).toContain('>Open once</button>');
    expect(html).toMatch(/class="close-btn world-gate-x" aria-label="Keep it light"/);
    expect(html).toMatch(/<label class="world-gate-always"><input type="checkbox"\/> Always load on this device<\/label>/);
    expect(html).not.toContain('Open without installing');
    expect(html).not.toContain('>Keep it light<');
    expect(html).toContain('You’re seeing the light version until it’s installed.');
    expect(html).not.toContain('Until then');
    expect(card('failed', { error: 'couldn’t fetch /models/x.glb (404)' })).toContain('Try again');
  });

  it('offers the load alone where the build made no pack, by the world’s own weight', () => {
    const html = renderToStaticMarkup(<InstallCard name="Hogwarts" why="It’s a big download." mb={48} onOpen={() => {}} onLight={() => {}} />);
    expect(html).toContain('>Load the 3D · 48 MB</button>');
    expect(html).toContain('About 48 MB of models and textures.');
    expect(html).not.toContain('Open once');
  });

  it('says nothing of a light version inside a world’s loading veil, which has none, and has no × there', () => {
    const html = renderToStaticMarkup(<GateBody name="Hogwarts" why="It’s a big download." state="install" pack={big} onInstall={() => {}} onOpen={() => {}} veil />);
    expect(html).not.toContain('light version');
    expect(html.match(/<button/g)).toHaveLength(2);
  });

  it('draws the card from the house’s tokens, opaque over a page, in the corner the kit measures', () => {
    const css = readFileSync(new URL('./worldgate.css', import.meta.url), 'utf8');
    const rule = css.match(/\.world-gate \{([^}]*)\}/)[1];
    expect(rule).toMatch(/background: var\(--glass-solid\)/);
    expect(rule).toMatch(/box-shadow: var\(--shadow-float\)/);
    expect(rule).toMatch(/right: var\(--guide-reserve/);
    expect(rule).toMatch(/bottom: var\(--guide-clear/);
    expect(rule).not.toMatch(/#[0-9a-f]{3,6}\b|rgba?\(/);
  });

  it('offers a desktop the install in a pill', () => {
    expect(renderToStaticMarkup(<InstallPill state="install" pack={big} onInstall={() => {}} onClose={() => {}} />)).toContain('Install · 184 MB');
    expect(renderToStaticMarkup(<InstallPill state="installing" pack={big} progress={{ done: 92 * MB }} />)).toContain('aria-valuenow="50"');
  });

  it('keeps the pill clear of the right thumb’s buttons on a world’s ground, by touch: at the bottom’s middle', () => {
    const css = readFileSync(new URL('./worldgate.css', import.meta.url), 'utf8');
    const rule = css.match(/body:has\(\.surface-thumbs\) \.world-gate-pill-row,\s*body:has\(\.surface-thumbs\) \.world-gate-pill-busy \{([^}]*)\}/);
    expect(rule).toBeTruthy();
    expect(rule[1]).toMatch(/right: auto/);
    expect(rule[1]).toMatch(/left: 50%/);
    // (moved, never hidden)
    expect(rule[1]).not.toMatch(/display: none|visibility: hidden|opacity: 0/);
  });

  it('uses var(--danger) for errors and keeps an 8px gap on the install pill row with no overlapping hitpad', () => {
    const css = readFileSync(new URL('./worldgate.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.world-gate-error \{ color: var\(--danger\); \}/);
    expect(css).not.toContain('#ffb4a8');
    const rowRule = css.match(/\.world-gate-pill-row \{([^}]*)\}/);
    expect(rowRule?.[1]).toMatch(/gap: 0\.5rem/);
    expect(css).not.toMatch(/\.world-gate-pill-x::after/);
  });
});
