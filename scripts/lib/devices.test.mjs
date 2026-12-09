import { describe, expect, it } from 'vitest';
import { BODY_MIN, DEVICES, MODES, ROUTES, STATES, byOwner, gather, hitFloor, judge, markdown, outDir, ownerOf, pick, plan, tally } from './devices.mjs';
import { isHandheld } from '../../src/lib/handheld.js';

const device = (id) => DEVICES.find((d) => d.id === id);
const page = (over = {}) => ({ width: 390, height: 844, scrollWidth: 390, coarse: true, controls: [], fixed: [], clipped: [], small: [], prose: [], errors: [], safe: null, ...over });
const kinds = (found) => found.map((f) => f.kind);

describe('the matrix', () => {
  it('has the screens the site is looked at on', () => {
    const sizes = DEVICES.map((d) => `${d.width}×${d.height}`);
    for (const s of ['360×640', '390×844', '844×390', '820×1180', '1180×820', '1280×720', '1440×900', '1920×1080', '2560×1080']) expect(sizes).toContain(s);
    expect(MODES).toEqual(['light', 'dark']);
  });

  it('calls a phone a phone and a tablet not, as lib/handheld does', () => {
    for (const d of DEVICES) {
      const handheld = isHandheld({ ua: d.ua ?? '', touchPoints: d.touch ? 5 : 0, coarse: !!d.touch, shortSide: Math.min(d.width, d.height) });
      expect(handheld, d.id).toBe(d.kind === 'phone');
    }
  });

  it('covers the classic pages, a project, a 404, the universe and a world', () => {
    const paths = ROUTES.map((r) => r.path);
    for (const p of ['/home', '/experience', '/projects', '/resume', '/contact', '/travel', '/terminal', '/worlds', '/changes', '/universe', '/scranton']) expect(paths).toContain(p);
    expect(paths.some((p) => /^\/projects\/./.test(p))).toBe(true);
    expect(STATES).toEqual(expect.arrayContaining(['rest', 'menu', 'guide', 'palette', 'settings']));
    expect(STATES[0]).toBe('rest');
  });

  it('opens C-137 and the Citadel as 3D routes, so a tablet is checked in the Rick and Morty worlds', () => {
    for (const p of ['/c-137', '/c-137/citadel']) expect(ROUTES.find((r) => r.path === p)?.threeD, p).toBe(true);
  });

  it('plans one visit per device, mode and route', () => {
    expect(plan()).toHaveLength(DEVICES.length * MODES.length * ROUTES.length);
    expect(plan({ devices: [device('phone')], modes: ['dark'], routes: ROUTES.slice(0, 2) })).toHaveLength(2);
  });
});

describe('judge', () => {
  it('passes a page with nothing wrong', () => {
    expect(judge(page(), device('phone'))).toEqual([]);
  });

  it('fails a page wider than the screen, naming what sticks out', () => {
    const [f] = judge(page({ scrollWidth: 420, wideEls: [{ selector: 'div.wide', trail: ['div.wide'] }] }), device('phone'));
    expect(f).toMatchObject({ kind: 'overflow-x', selector: 'div.wide' });
    expect(f.what).toContain('30px');
    expect(judge(page({ scrollWidth: 391 }), device('phone'))).toEqual([]);
  });

  it('holds a control to 44 by touch and 36 by mouse, on the hit area', () => {
    expect(hitFloor(true)).toBe(44);
    expect(hitFloor(false)).toBe(36);
    const controls = [
      { selector: 'a', trail: [], hit: { w: 40, h: 44 } },
      { selector: 'b', trail: [], hit: { w: 44, h: 44 } },
      { selector: 'c', trail: [], hit: { w: 43.6, h: 43.6 } }, // (a rounding is not a finding)
      { selector: 'd', trail: [], hit: { w: 200, h: 20 }, inline: true },
    ];
    expect(judge(page({ controls }), device('phone')).map((f) => f.selector)).toEqual(['a']);
    expect(judge(page({ controls, coarse: false }), device('desktop'))).toEqual([]);
    expect(kinds(judge(page({ coarse: false, controls: [{ selector: 'e', trail: [], hit: { w: 80, h: 34 } }] }), device('desktop')))).toEqual(['hit-size']);
  });

  it('fails two fixed things that cross, but not one inside the other or a touch at the edge', () => {
    const a = { id: 1, within: null, selector: 'a', trail: [], rect: { x: 300, y: 760, w: 60, h: 60 } };
    const b = { id: 2, within: null, selector: 'b', trail: [], rect: { x: 340, y: 800, w: 40, h: 40 } };
    expect(kinds(judge(page({ fixed: [a, b] }), device('phone')))).toEqual(['overlap']);
    expect(judge(page({ fixed: [a, { ...b, within: 1 }] }), device('phone'))).toEqual([]);
    expect(judge(page({ fixed: [a, { ...b, rect: { x: 357, y: 800, w: 30, h: 40 } }] }), device('phone'))).toEqual([]);
  });

  it('fails words under the notch or the home bar, by where the words are', () => {
    const safe = { top: 47, bottom: 34, left: 0, right: 0 };
    const bar = { id: 1, within: null, selector: 'nav', trail: [], content: true, rect: { x: 0, y: 0, w: 390, h: 100 }, inner: { x: 16, y: 55, w: 300, h: 30 } };
    expect(judge(page({ safe, fixed: [bar] }), device('phone'))).toEqual([]);
    expect(kinds(judge(page({ safe, fixed: [{ ...bar, inner: { x: 16, y: 12, w: 300, h: 30 } }] }), device('phone')))).toEqual(['safe-area']);
    const foot = { id: 2, within: null, selector: 'button', trail: [], content: true, rect: { x: 330, y: 790, w: 44, h: 44 }, inner: null };
    expect(judge(page({ safe, fixed: [foot] }), device('phone'))[0].what).toContain('bottom');
    expect(judge(page({ safe, fixed: [{ ...foot, content: false }] }), device('phone'))).toEqual([]);
  });

  it('fails small prose on a phone only, and a long line on a wide screen only', () => {
    const small = [{ selector: 'p', trail: [], size: 13 }, { selector: 'q', trail: [], size: BODY_MIN }];
    const prose = [{ selector: 'p', trail: [], ch: 96, measure: 60 }, { selector: 'q', trail: [], ch: 64, measure: 60 }];
    expect(judge(page({ small, prose }), device('phone')).map((f) => `${f.kind} ${f.selector}`)).toEqual(['small-text p']);
    expect(judge(page({ small, prose, coarse: false }), device('wide')).map((f) => `${f.kind} ${f.selector}`)).toEqual(['long-line p']);
  });

  it('fails cut-off text and an error', () => {
    expect(kinds(judge(page({ clipped: [{ selector: 'h1', trail: [], why: 'runs off the screen' }], errors: ['page error: x is not defined'] }), device('phone')))).toEqual(['clipped', 'error']);
  });
});

describe('ownerOf', () => {
  it('gives the bar, the settings, the front door and the universe to their lanes', () => {
    expect(ownerOf({ trail: ['button.nav-icon', 'nav.nav-bar', 'header.site-nav'] }, { route: '/home' })).toBe('B/C nav');
    expect(ownerOf({ trail: ['a', 'div#mobile-menu'] }, { route: '/home' })).toBe('B/C nav');
    expect(ownerOf({ trail: ['button', 'div.view-switch.switch'] }, { route: '/home' })).toBe('B/C nav');
    expect(ownerOf({ trail: ['button.settings-seg-btn', 'div.settings-sheet.card'] }, { route: '/home' })).toBe('C settings');
    expect(ownerOf({ trail: ['button.tour-offer-x', 'div.tour-offer'] }, { route: '/home' })).toBe('A front door');
    expect(ownerOf({ trail: ['button.uni-chip', 'div.uni-top'] }, { route: '/universe', gotUniverse: true })).toBe('B universe');
    expect(ownerOf({ trail: ['button', 'div'] }, { route: '/universe', gotUniverse: true })).toBe('B universe');
  });

  it('keeps the pages, the guide, the footer and the cards here', () => {
    expect(ownerOf({ trail: ['button.guide-btn', 'div#root'] }, { route: '/home' })).toBe('mine');
    expect(ownerOf({ trail: ['a.link-quiet', 'nav.footer-links', 'footer'] }, { route: '/contact' })).toBe('mine');
    // (a phone asked for the universe is on the classic site, under this lane's card)
    expect(ownerOf({ trail: ['button.btn', 'div.big-screen.card'] }, { route: '/universe', gotUniverse: false })).toBe('mine');
    expect(ownerOf({ kind: 'error' }, { route: '/home' })).toBe('mine');
    // (the guide opened over the map is still the guide)
    expect(ownerOf({ trail: ['button', 'div.guide-tabs.switch', 'div.guide-head-tabs', 'div#guide-panel.guide-panel'] }, { route: '/universe', gotUniverse: true })).toBe('mine');
  });
});

describe('the report', () => {
  const row = (over) => ({ device: 'phone', mode: 'light', route: '/home', state: 'rest', kind: 'hit-size', selector: 'button.guide-btn', what: '42×42 hit area, under 44×44', owner: 'mine', ...over });
  const rows = [row(), row({ mode: 'dark' }), row({ route: '/contact' }), row({ state: 'guide' }), row({ device: 'desktop' }), row({ selector: 'nav > a', owner: 'B/C nav' })];

  it('counts a thing once per device, however many pages, states and modes show it', () => {
    expect(tally(rows)).toEqual({ phone: { mine: 1, others: 1 }, desktop: { mine: 1, others: 0 } });
  });

  it('gathers one line per thing, with where it was found', () => {
    const all = gather(rows);
    expect(all).toHaveLength(2);
    expect(all[0]).toMatchObject({ devices: ['phone', 'desktop'], routes: ['/home', '/contact'], states: ['rest', 'guide'] });
  });

  it('writes a table per device and a section for the other lanes', () => {
    const md = markdown({ rows, visits: 6, took: 12 });
    expect(md).toContain('| phone | 390×844 | 1 | 1 |');
    expect(md).toContain('## The devices lane’s (1)');
    expect(md).toContain('## By owner (1)');
    expect(md).toContain('### B/C nav');
    expect(md).toContain('`nav > a`');
    expect(markdown({ rows: [] })).toContain('Nothing.');
  });
});

describe('what is asked for', () => {
  it('picks by id, and refuses an id it does not know', () => {
    expect(pick(DEVICES, ['phone', 'desktop'], (d) => d.id, 'device').map((d) => d.id)).toEqual(['phone', 'desktop']);
    expect(pick(DEVICES, [], (d) => d.id, 'device')).toHaveLength(DEVICES.length);
    expect(() => pick(DEVICES, ['fone'], (d) => d.id, 'device')).toThrow(/no device “fone”/);
    expect(() => pick(STATES, ['rest', 'sleep'], (s) => s, 'state')).toThrow(/no state “sleep”/);
  });

  it('keeps the report under the repo’s lab/ and nowhere else', () => {
    expect(outDir('/repo', undefined)).toBe('/repo/lab/devices');
    expect(outDir('/repo', 'lab/devices-b')).toBe('/repo/lab/devices-b');
    for (const bad of ['', '.', 'lab', 'lab/', '../x', 'lab/../src', '/tmp/x', 'dist', 'lab/../../x', true]) expect(() => outDir('/repo', bad), String(bad)).toThrow(/under lab\//);
  });
});

describe('pads that share a tap', () => {
  const link = (id, y, pad) => ({ id, inside: null, selector: `a${id}`, trail: [], box: { x: 0, y, w: 80, h: 20 }, hit: { x: -6, y: y - pad, w: 92, h: 20 + 2 * pad } });

  it('cuts two crossing pads at the midpoint between what is drawn, and says so', () => {
    // rows 28px apart, each padded by 12: 44 tall on paper, 16 of it shared
    const found = judge(page({ controls: [link(1, 100, 12), link(2, 128, 12)] }), device('phone'));
    expect(kinds(found)).toEqual(['overlap-hit', 'hit-size', 'hit-size']);
    expect(found[0].selector).toBe('a1 × a2');
    expect(found[1].what).toContain('92×36'); // 12 above, 4 below (half the 8px gap)
  });

  it('lets a field be pressed by its label', () => {
    const field = { id: 1, inside: null, selector: 'input', trail: [], box: { x: 0, y: 0, w: 20, h: 20 }, hit: { x: 0, y: 0, w: 20, h: 20 } };
    expect(kinds(judge(page({ controls: [field] }), device('phone')))).toEqual(['hit-size']);
    expect(judge(page({ controls: [{ ...field, label: { x: 0, y: 0, w: 200, h: 44 } }] }), device('phone'))).toEqual([]);
  });

  it('passes pads with real room between the rows', () => {
    expect(judge(page({ controls: [link(1, 100, 12), link(2, 144, 12)] }), device('phone'))).toEqual([]);
  });

  it('leaves a control inside another alone, and two drawn over each other', () => {
    const card = { id: 1, inside: null, selector: 'a.card', trail: [], box: { x: 0, y: 0, w: 300, h: 200 }, hit: { x: 0, y: 0, w: 300, h: 200 } };
    const button = { id: 2, inside: 1, selector: 'button', trail: [], box: { x: 10, y: 10, w: 44, h: 44 }, hit: { x: 10, y: 10, w: 44, h: 44 } };
    expect(judge(page({ controls: [card, button] }), device('phone'))).toEqual([]);
    expect(judge(page({ controls: [card, { ...button, inside: null }] }), device('phone'))).toEqual([]);
    // (the bar's button and a link scrolled under the bar are in different layers)
    expect(judge(page({ controls: [{ ...link(1, 100, 12), layer: 1 }, link(2, 128, 12)] }), device('phone'))).toEqual([]);
  });
});

describe('the whole shell', () => {
  it('counts by owner, for whoever fixes it next', () => {
    const rows = [
      { device: 'phone', route: '/home', state: 'rest', mode: 'light', kind: 'hit-size', selector: 'a', what: '', owner: 'mine' },
      { device: 'desktop', route: '/home', state: 'rest', mode: 'dark', kind: 'hit-size', selector: 'a', what: '', owner: 'mine' },
      { device: 'phone', route: '/home', state: 'menu', mode: 'light', kind: 'hit-size', selector: 'b', what: '', owner: 'B/C nav' },
    ];
    expect(byOwner(rows)).toEqual({ mine: 1, 'B/C nav': 1 });
  });
});
