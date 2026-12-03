import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FAR_SAVE, LINK_SAVE, NEAR_SAVE, capped, homeStep, inUpperHalf, lineProblems, linkProblems, linkWithSave, menuCard, miniStep, nebulaRow, nebulaStep, outOfOpen, promptSaid, seedOf, shownLine, startOverShown, whichOpen } from './endless-first.mjs';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// a phone's two open parts, as parks.test.js makes them (flight.js's cover at 390 × 844 under a 68 px bar)
const PHONE = { x: 0, y: 68, w: 390, h: 455, sx: 0, sy: -126.5 }; // (the sheet resting, 321 px)
const THUMBS = { x: 0, y: 68, w: 390, h: 440, sx: 0, sy: -134 }; // (put away, the thumbs' grid over the foot: 336)

describe('the open part a phone is measured to', () => {
  it('is the sheet’s or the thumbs’ within 8 px on each of y, h and sy, else neither', () => {
    const wants = { phone: PHONE, thumbs: THUMBS };
    expect(whichOpen(PHONE, wants)).toBe('phone');
    expect(whichOpen({ ...PHONE, y: 75, h: 449, sy: -120 }, wants)).toBe('phone');
    expect(whichOpen(THUMBS, wants)).toBe('thumbs');
    expect(whichOpen({ ...THUMBS, h: 434 }, wants)).toBe('thumbs');
    expect(whichOpen({ ...PHONE, h: 470 }, wants)).toBe(null); // (15 px past the sheet's)
    expect(whichOpen({ ...PHONE, y: 0, sy: -160 }, wants)).toBe(null); // (no bar)
    expect(whichOpen({ ...PHONE, sy: NaN }, wants)).toBe(null);
    expect(whichOpen(null, wants)).toBe(null);
  });
});

// arrivalShot's shape: in CSS px on the whole canvas, y down
const shot = (over = {}) => ({
  world: { x: 195, y: 370, r: 60 },
  giant: { x: 200, y: 110, r: 150 },
  stations: ['about', 'resume', 'projects', 'skills', 'contact', 'experience'].map((id, i) => ({ id, x: 60 + 50 * i, y: 380, r: 8 })),
  open: PHONE,
  ...over,
});

describe('the arrival framed in the open part', () => {
  it('holds the sun’s whole disc, the six stations and the giant’s middle inside it', () => {
    expect(outOfOpen(shot())).toEqual([]);
  });
  it('names what’s out: the sun’s disc crossing the sheet, a station off the side, the giant’s middle under the bar', () => {
    expect(outOfOpen(shot({ world: { x: 195, y: 480, r: 60 } }))).toEqual(['the sun’s disc']); // (its foot at 540, the open part's at 523)
    expect(outOfOpen(shot({ world: { x: 20, y: 370, r: 60 } }))).toEqual(['the sun’s disc']);
    const off = shot().stations.map((s) => (s.id === 'contact' ? { ...s, x: 400 } : s));
    expect(outOfOpen(shot({ stations: off }))).toEqual(['contact']);
    expect(outOfOpen(shot({ giant: { x: 200, y: 50, r: 150 } }))).toEqual(['the giant’s middle']);
    expect(outOfOpen(shot({ stations: shot().stations.slice(1) }))).toEqual(['5 stations, not six']);
  });
});

describe('the giant’s place on screen', () => {
  it('is inside the open part, in its upper half', () => {
    const desk = { x: 0, y: 76, w: 1280, h: 644, sx: 0, sy: 38 };
    expect(inUpperHalf({ x: 640, y: 230 }, desk)).toBe(true);
    expect(inUpperHalf({ x: 640, y: 398 }, desk)).toBe(true); // (the half's foot: 76 + 322)
    expect(inUpperHalf({ x: 640, y: 399 }, desk)).toBe(false);
    expect(inUpperHalf({ x: 640, y: 60 }, desk)).toBe(false); // (under the bar)
    expect(inUpperHalf({ x: 1300, y: 230 }, desk)).toBe(false);
    expect(inUpperHalf(null, desk)).toBe(false);
  });
});

describe('the line, from when it could be seen', () => {
  const text = 'The home system: my pages round the sun, with Tempest rising behind them';
  it('says where you are for its seconds, from no earlier than the canvas was last seen hidden', () => {
    expect(lineProblems({ text, from: 120.5, until: 126.5 }, { text, secs: 6, tOff: 120.25 })).toEqual([]);
    expect(lineProblems({ text, from: 120.5, until: 126.5 }, { text, secs: 6, tOff: 120.5 })).toEqual([]);
  });
  it('names a line that never came, the wrong words, the wrong length and a start before the canvas was shown', () => {
    expect(lineProblems(null, { text, secs: 6 })).toEqual(['no line']);
    expect(lineProblems({ text: 'Back where you left off', from: 1, until: 7 }, { text, secs: 6 })).toEqual([`its words are “Back where you left off”, not “${text}”`]);
    expect(lineProblems({ text, from: 1, until: 9 }, { text, secs: 6 })).toEqual(['it shows for 8 s, not 6']);
    expect(lineProblems({ text, from: 100, until: 106 }, { text, secs: 6, tOff: 101.25 })).toEqual(['it began at 100 s of the page’s, before the canvas was shown (hidden at 101.25 s)']);
    expect(lineProblems({ text, from: 100, until: 106 }, { text, secs: 6, tOff: null })).toEqual(['no time the canvas was last seen hidden']);
  });
  it('isn’t judged against the canvas where no time was kept for it (a fresh page’s)', () => {
    expect(lineProblems({ text, from: 1, until: 7 }, { text, secs: 6 })).toEqual([]);
  });
  it('is in the HUD’s prompt on any frame drawn while it’s live, and isn’t judged where none was', () => {
    // (what the page saw while the line was live: the prompt with it, or a frame drawn without it, or neither)
    expect(promptSaid({ live: true, seen: true, drawn: false })).toEqual({ dom: 'in the HUD’s prompt', problem: null });
    expect(promptSaid({ live: true, seen: true, drawn: true })).toEqual({ dom: 'in the HUD’s prompt', problem: null });
    expect(promptSaid({ live: true, seen: false, drawn: true })).toEqual({ dom: 'not in the HUD’s prompt', problem: 'a frame was drawn while it was live, and the HUD’s prompt didn’t say it' });
    expect(promptSaid({ live: true, seen: false, drawn: false })).toEqual({ dom: 'no frame drawn while it was live, so not looked for', problem: null });
    expect(promptSaid({ live: false })).toEqual({ dom: 'over when read', problem: null });
  });
  it('fails a prompt that says it under the first-flight hint (main’s quiet HUD: one band on a desktop)', () => {
    expect(promptSaid({ live: true, seen: true, under: true })).toEqual({ dom: 'in the HUD’s prompt, under the first-flight hint', problem: 'the first-flight hint lay over it, so it couldn’t be read' });
    expect(promptSaid({ live: true, seen: true, under: false })).toEqual({ dom: 'in the HUD’s prompt', problem: null });
  });
  it('fails a prompt that cuts it short (a phone held upright: one line, an ellipsis, in a box narrower than it)', () => {
    expect(promptSaid({ live: true, seen: true, cut: true })).toEqual({ dom: 'in the HUD’s prompt, cut short', problem: 'the HUD’s prompt cut it short, so it couldn’t be read whole' });
    expect(promptSaid({ live: true, seen: true, cut: false })).toEqual({ dom: 'in the HUD’s prompt', problem: null });
  });
});

// the route's page from its start: the wall's clock `step` s a look; the init script's interval keeping `__glOff` at
// each tick till the host's data-gl is 'on' (from `on` s), as it clears itself there; a frame drawn between each look;
// the first minute's line from `line` s, and the HUD's prompt saying it till it's over (`secs` on), empty again after;
// `hint`, the first-flight hint's box and its visibility (none: the old fake, a prompt with words and no box); `fit`,
// the prompt's scrollWidth and clientWidth (none: the old fake, no layout)
const PROMPT_BOX = { left: 400, top: 567, right: 856, bottom: 600, width: 456, height: 33 }; // (a desktop's, measured under main's quiet HUD)
function glPage({ on, line, text, secs = 6, step = 0.25, hint = null, fit = null, scene = 0 }) {
  let now = 0;
  const host = { dataset: { gl: 'loading' } };
  const live = () => now >= line && now < line + secs;
  const prompt = () => ({ textContent: live() ? text : '', ...(hint ? { getBoundingClientRect: () => PROMPT_BOX } : {}), ...(fit ?? {}) });
  const hintEl = hint && { getBoundingClientRect: () => hint.box, visibility: hint.visibility ?? 'visible' };
  const render = { frame: 0 };
  const win = {
    performance: { now: () => now * 1000 },
    __universeDebug: { renderer: { domElement: { parentElement: host }, info: { render } }, first: { line: () => (now >= line ? { text, from: line, until: line + secs } : null) } },
    document: { querySelector: (sel) => (sel === '.universe-hint-fly' ? hintEl : prompt()) },
    getComputedStyle: (e) => ({ visibility: e.visibility ?? 'visible' }),
  };
  return {
    evaluate: async (fn, arg) => {
      now += step;
      render.frame++;
      if (now >= on) host.dataset.gl = 'on';
      else win.__glOff = now;
      vi.stubGlobal('window', now >= scene ? win : { ...win, __universeDebug: undefined }); // (a fresh page's: no scene till `scene` s)
      return fn(arg);
    },
  };
}
const polls = async (p, fn, arg) => {
  for (let i = 0; i < 4000; i++) if (await p.evaluate(fn, arg)) return true;
  return false;
};

describe('the line on the route’s page, from when the canvas could be seen', () => {
  const text = 'The home system: my pages round the sun, with Tempest rising behind them';
  it('fails a line that began before the canvas was shown, however early the page was up', async () => {
    // (read as the page came up, `__glOff` was where the interval had got to, a minute before the canvas showed)
    const said = await shownLine(glPage({ on: 60, line: 50, text }), { text, secs: 6, waitOn: polls });
    expect(said.tOff).toBe(59.75); // (the interval's last tick before 'on')
    expect(said.problems).toEqual(['it began at 50 s of the page’s, before the canvas was shown (hidden at 59.75 s)']);
  });
  it('passes one that began once it was, and sees it in the HUD’s prompt', async () => {
    const said = await shownLine(glPage({ on: 60, line: 60.5, text }), { text, secs: 6, waitOn: polls });
    expect(said).toMatchObject({ tOff: 59.75, dom: 'in the HUD’s prompt', problems: [] });
  });
  it('looks for it in the HUD’s prompt from the look that first finds it, frames seconds apart as in software', async () => {
    // (a look 2.5 s after the last, a frame drawn between each: the line, 60.5 to 66.5 s, is live at the first look
    // that finds it, 62.5 s, and over, the prompt empty, by the third, 67.5 s; a watch begun after a look of its own
    // to read the line and the time would first look at the prompt then, find it empty, and see nothing)
    const said = await shownLine(glPage({ on: 60, line: 60.5, text, step: 2.5 }), { text, secs: 6, waitOn: polls });
    expect(said).toMatchObject({ tOff: 57.5, dom: 'in the HUD’s prompt', problems: [] });
  });
  it('fails one the first-flight hint lies over, and passes one it gives way to or keeps clear of', async () => {
    // (the hint over the prompt's band, as main's quiet HUD has it on a desktop: 334 to 1094 across, 540 to 600 down)
    const over = { left: 334, top: 540, right: 1094, bottom: 600, width: 760, height: 60 };
    const under = await shownLine(glPage({ on: 60, line: 60.5, text, hint: { box: over } }), { text, secs: 6, waitOn: polls });
    expect(under.dom).toBe('in the HUD’s prompt, under the first-flight hint');
    expect(under.problems).toEqual([expect.stringMatching(/^the first-flight hint lay over it, so it couldn’t be read \(live from /)]);
    const hidden = await shownLine(glPage({ on: 60, line: 60.5, text, hint: { box: over, visibility: 'hidden' } }), { text, secs: 6, waitOn: polls });
    expect(hidden).toMatchObject({ dom: 'in the HUD’s prompt', problems: [] });
    const clear = await shownLine(glPage({ on: 60, line: 60.5, text, hint: { box: { ...over, top: 610, bottom: 650 } } }), { text, secs: 6, waitOn: polls });
    expect(clear).toMatchObject({ dom: 'in the HUD’s prompt', problems: [] });
    const none = await shownLine(glPage({ on: 60, line: 60.5, text, hint: { box: { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 } } }), { text, secs: 6, waitOn: polls });
    expect(none).toMatchObject({ dom: 'in the HUD’s prompt', problems: [] }); // (display: none, a box of nothing)
  });
  it('fails one the HUD’s prompt cuts short, and passes one it holds whole', async () => {
    // (a phone held upright, 390 × 844: the line one line of 456 px in a box of 358, measured in Chromium)
    const cut = await shownLine(glPage({ on: 60, line: 60.5, text, fit: { scrollWidth: 456, clientWidth: 358 } }), { text, secs: 6, waitOn: polls });
    expect(cut.dom).toBe('in the HUD’s prompt, cut short');
    expect(cut.problems).toEqual([expect.stringMatching(/^the HUD’s prompt cut it short, so it couldn’t be read whole \(live from /)]);
    const whole = await shownLine(glPage({ on: 60, line: 60.5, text, fit: { scrollWidth: 334, clientWidth: 334 } }), { text, secs: 6, waitOn: polls });
    expect(whole).toMatchObject({ dom: 'in the HUD’s prompt', problems: [] });
  });
  it('waits for the scene on a page of its own, where it comes after the look begins', async () => {
    const said = await shownLine(glPage({ on: 60, line: 60.5, text, scene: 30 }), { text, secs: 6, waitOn: polls });
    expect(said).toMatchObject({ dom: 'in the HUD’s prompt', problems: [] });
  });
  it('names a line that never came once the canvas was shown', async () => {
    const said = await shownLine(glPage({ on: 1, line: Infinity, text }), { text, secs: 6, waitOn: polls });
    expect(said).toMatchObject({ line: null, problems: ['no line within 120 s of the wall’s'] });
  });
  it('says so when the canvas was never shown', async () => {
    const said = await shownLine(glPage({ on: Infinity, line: 5, text }), { text, secs: 6, waitOn: async () => false });
    expect(said).toMatchObject({ line: null, problems: ['the canvas was never shown'] });
  });
});

describe('a wait on the scene’s clock', () => {
  // a page whose clock runs `step` s a poll, and which says yes on the poll `yes` (never with none)
  const clockPage = ({ step = 1, yes = Infinity } = {}) => {
    let clock = 0;
    let polls = 0;
    return {
      polls: () => polls,
      evaluate: async (fn) => {
        vi.stubGlobal('window', { __universeDebug: { state: { clock } } });
        if (String(fn).includes('state.clock')) return clock;
        polls++;
        return polls >= yes;
      },
      waitForTimeout: async () => {
        clock += step;
      },
    };
  };
  it('is true once the page says so', async () => {
    const p = clockPage({ yes: 3 });
    await expect(capped(p, () => true)).resolves.toBe(true);
    expect(p.polls()).toBe(3);
  });
  it('gives up after 30 s of the scene’s clock', async () => {
    const p = clockPage({ step: 2 });
    await expect(capped(p, () => false)).resolves.toBe(false);
    expect(p.polls()).toBe(17); // (at 0, 2, … 30 and 32: over 30 at the seventeenth)
  });
  it('or after 120 s of the wall’s, whichever comes first', async () => {
    let now = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const p = clockPage({ step: 0.01 });
    const wait = p.waitForTimeout;
    p.waitForTimeout = async () => {
      now += 10000;
      await wait();
    };
    await expect(capped(p, () => false)).resolves.toBe(false);
    expect(p.polls()).toBe(14); // (at 0, 10, … 120 and 130 s)
  });
});

describe('the saves the steps seed', () => {
  it('are rt.saves’ wrapping of a Where', () => {
    expect(JSON.parse(seedOf({ sector: [1, 0, 0], at: [100, 0, 0], heading: 0, place: null, t: 1 }))).toEqual({ v: 1, data: { sector: [1, 0, 0], at: [100, 0, 0], heading: 0, place: null, t: 1 } });
    expect(JSON.parse(FAR_SAVE).data).toEqual({ sector: [80, 0, 0], at: [10, 0, 0], heading: 0, place: null, t: 1 }); // (Task 8's: 9.6 million out)
    expect(JSON.parse(NEAR_SAVE).data).toEqual({ sector: [0, 0, 0], at: [100, 0, 100], heading: 0, place: null, t: 1 });
    expect(JSON.parse(LINK_SAVE).data).toEqual({ sector: [1, 0, 0], at: [100, 0, 0], heading: 0, place: null, t: 1 }); // (100 off E:1,0's centre, no place)
  });
});

// a fresh page as the steps off the route's page see one: its storage seeded, its address, what it reads
function freshPages(reads = () => ({})) {
  const made = [];
  const freshPage = vi.fn(async (more = {}, opts = {}) => {
    const page = {
      more,
      opts,
      urls: [],
      shots: [],
      closed: false,
      goto: async (url) => page.urls.push(url),
      evaluate: async () => reads(page),
      screenshot: async ({ path }) => page.shots.push(path),
      addInitScript: async () => {},
      waitForTimeout: async () => {},
      context: () => ({ close: async () => (page.closed = true) }),
    };
    made.push(page);
    return page;
  });
  return { freshPage, made };
}

describe('the saved ship on the flat map', () => {
  const dir = () => mkdtempSync(join(tmpdir(), 'endless-first-'));
  it('opens the universe with 3D off, a far save pinned to its edge and a near one not, and says the map has no row', async () => {
    const evidence = dir();
    const { freshPage, made } = freshPages();
    const waitOn = vi.fn(async (p, fn, sel) => (p.more['tp-universe-where'] === FAR_SAVE ? sel.endsWith('[data-edge]') : sel.endsWith(':not([data-edge])')));
    const fail = vi.fn();
    const quiet = vi.fn();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await miniStep({ freshPage, quiet, waitOn, base: 'http://x', quality: 'mid', fail, evidence });
    expect(quiet).toHaveBeenCalled();
    expect(made.map((p) => p.more)).toEqual([
      { 'tp-3d': 'off', 'tp-universe-where': FAR_SAVE },
      { 'tp-3d': 'off', 'tp-universe-where': NEAR_SAVE },
    ]);
    expect(made.every((p) => p.urls[0] === 'http://x/?quality=mid#/universe' && p.closed)).toBe(true);
    expect(waitOn.mock.calls.map((c) => c[2])).toEqual(['.universe-flat .minimap-ship[data-edge]', '.universe-flat .minimap-ship:not([data-edge])']);
    expect(made[1].shots).toEqual([join(evidence, 'mini.jpg')]);
    expect(fail).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^mini {6}.*map: —$/));
    rmSync(evidence, { recursive: true });
  });
  it('fails a far ship never pinned, and a near one that is', async () => {
    const evidence = dir();
    const { freshPage, made } = freshPages();
    const fail = vi.fn();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    await miniStep({ freshPage, quiet: vi.fn(), waitOn: async () => false, base: 'http://x', quality: 'mid', fail, evidence });
    expect(fail.mock.calls.map((c) => c[0])).toEqual(['mini: a ship left 9.6 million out isn’t on the flat map pinned to its edge', 'mini: a ship left by home isn’t on the flat map, unpinned']);
    expect(made.every((p) => p.closed)).toBe(true);
    rmSync(evidence, { recursive: true });
  });
});

describe('Home’s press', () => {
  it('stops watching the trip in the page when Home never brought the ship home', async () => {
    vi.useFakeTimers();
    try {
      // (the route's page 360,000 out, Home pressed, and the ship never home: the step's wait gives up)
      const win = { __universeDebug: { state: { jump: null }, teleport: () => {}, expanse: { sector: () => 'E:3,0', loaded: () => Array(27) } }, __universe: () => ({ at: 'E:3,0' }), document: { querySelector: () => ({ click: () => {} }) } };
      vi.stubGlobal('window', win);
      const page = { evaluate: async (fn, arg) => fn(arg), keyboard: { press: async () => {} } };
      const fail = vi.fn();
      const step = vi.fn(async (name, go) => {
        await page.evaluate(go);
        fail(`${name}: never arrived`);
      });
      await homeStep({ page, step, until: async () => true, fail, evidence: '/nowhere' });
      expect(step).toHaveBeenCalledTimes(1);
      expect(fail.mock.calls).toEqual([['home: never arrived']]);
      expect(vi.getTimerCount()).toBe(0); // (nothing left polling for the rest of the route)
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the flight menu’s Map tab, opened for a card', () => {
  // (a page whose menu opens on the Escape that `opensAt` counts to, and whose Map tab, clicked, shows the panel)
  const menuPage = ({ opensAt = 1, tab = true, panel = true } = {}) => {
    const p = { escapes: 0, clicked: false, waits: [] };
    const doc = { querySelector: (s) => (s === '.hud-pause' ? (p.escapes >= opensAt ? {} : null) : s === '.hud-pause .universe-panel' ? (p.clicked && panel ? {} : null) : null) };
    p.evaluate = async (fn, arg) => {
      vi.stubGlobal('window', { document: doc });
      return fn(arg);
    };
    p.keyboard = { press: async (k) => k === 'Escape' && p.escapes++ };
    p.locator = (sel) => ({ waitFor: async () => (tab && sel === '.hud-pause [role="tab"][data-tab="map"]' ? undefined : Promise.reject(new Error('timed out'))), click: async () => (p.clicked = true) });
    return p;
  };
  const waitOn = (p, fn, arg, ms) => (p.waits.push(ms), p.evaluate(fn, arg));
  it('opens the menu with Escape while it’s shut, picks its Map tab, and waits for the panel there', async () => {
    const p = menuPage({ opensAt: 2 }); // (the first Escape backs out of something: a pick)
    expect(await menuCard(p, { waitOn })).toBe(true);
    expect(p.escapes).toBe(2);
    expect(p.clicked).toBe(true);
  });
  it('presses Escape three times at most, and fails with no Map tab or no panel on it', async () => {
    const never = menuPage({ opensAt: 9, tab: false });
    expect(await menuCard(never, { waitOn })).toBe(false);
    expect(never.escapes).toBe(3);
    expect(await menuCard(menuPage({ panel: false }), { waitOn })).toBe(false);
  });
});

describe('Start over, found for the resume step', () => {
  // (a page whose Start over is beside the map, or only on the flight menu's Map tab once it's open)
  const pageWith = ({ beside = false, inMenu = true } = {}) => {
    const p = { menu: false };
    p.evaluate = async (fn, sel) => {
      vi.stubGlobal('window', { document: { querySelector: (s) => (s === sel && (beside || (inMenu && p.menu)) ? {} : null) } });
      return fn(sel);
    };
    return p;
  };
  const waitOn = (p, fn, arg) => p.evaluate(fn, arg);
  it('is the panel’s beside the map when it’s there, the menu left shut', async () => {
    const p = pageWith({ beside: true });
    const menuCard = vi.fn(async () => (p.menu = true));
    expect(await startOverShown(p, { waitOn, menuCard })).toBe(true);
    expect(menuCard).not.toHaveBeenCalled();
  });
  it('is on the flight menu’s Map tab while a ship flies, the side panel put away (the quiet HUD)', async () => {
    const p = pageWith();
    const menuCard = vi.fn(async () => (p.menu = true));
    expect(await startOverShown(p, { waitOn, menuCard })).toBe(true);
    expect(menuCard).toHaveBeenCalledWith(p);
  });
  it('is nowhere when the menu never came, or came without it', async () => {
    expect(await startOverShown(pageWith(), { waitOn, menuCard: async () => false })).toBe(false);
    const p = pageWith({ inMenu: false });
    expect(await startOverShown(p, { waitOn, menuCard: async () => (p.menu = true) })).toBe(false);
  });
});

describe('a link with a save behind it', () => {
  // what each link's page reads once it's there
  const READS = {
    marvel: { up: true, there: true, start: 'sel', saved: true },
    aurelia: { up: true, there: true, start: 'link', saved: true },
    'E:1,0:0:0': { up: true, there: true, start: 'link', saved: true },
  };
  const linkOf = (p) => decodeURIComponent(p.urls[0].split('#/universe/')[1]);
  it('starts where each link says, the save there all along: a pick, a wonder and a generated planet', async () => {
    const { freshPage, made } = freshPages((p) => READS[linkOf(p)]);
    const fail = vi.fn();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const saved = seedOf({ sector: [1, 0, 0], at: [3, 4, 5], heading: 1, place: 'E:1,0:0:0', t: 9 });
    const menuCard = vi.fn(async () => true);
    await linkWithSave({ freshPage, quiet: vi.fn(), waitOn: async () => true, menuCard, base: 'http://x', quality: 'mid', fail, saved });
    expect(made.map((p) => p.urls[0])).toEqual(['http://x/?quality=mid#/universe/marvel', 'http://x/?quality=mid#/universe/aurelia', 'http://x/?quality=mid#/universe/E:1,0:0:0']);
    expect(made.every((p) => p.more['tp-universe-where'] === saved && p.closed)).toBe(true);
    // (a ship flying, the page is quiet: the planet's card is on the flight menu's Map tab, opened once it's read)
    expect(menuCard.mock.calls.map(([p]) => linkOf(p))).toEqual(['E:1,0:0:0']);
    expect(fail).not.toHaveBeenCalled();
  });
  it('reads the generated planet’s card on the flight menu’s Map tab, the side panel put away while a ship flies', async () => {
    const { freshPage } = freshPages((p) => READS[linkOf(p)]);
    const fail = vi.fn();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const cards = [];
    const waitOn = vi.fn(async (p, fn, arg) => {
      if (String(fn).includes('.hud-pause .universe-panel .universe-title')) cards.push(arg);
      return true;
    });
    await linkWithSave({ freshPage, quiet: vi.fn(), waitOn, menuCard: async () => true, base: 'http://x', quality: 'mid', fail });
    expect(cards).toEqual(['E:1,0:0:0']); // (its card waited for in the menu, by the link's id)
    expect(fail).not.toHaveBeenCalled();
    await linkWithSave({ freshPage, quiet: vi.fn(), waitOn, menuCard: async () => false, base: 'http://x', quality: 'mid', fail });
    expect(fail.mock.calls.map((c) => c[0])).toEqual(['link: /universe/E:1,0:0:0 with a save: no card (the flight menu’s Map tab never came)']);
  });
  it('seeds a save 100 off E:1,0’s centre when the resume step gave none, and fails a link that resumed', async () => {
    const reads = { ...READS, aurelia: { ...READS.aurelia, start: 'resume' } };
    const { freshPage, made } = freshPages((p) => reads[linkOf(p)]);
    const fail = vi.fn();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    await linkWithSave({ freshPage, quiet: vi.fn(), waitOn: async () => true, menuCard: async () => true, base: 'http://x', quality: 'mid', fail });
    expect(made.every((p) => p.more['tp-universe-where'] === LINK_SAVE)).toBe(true);
    expect(fail.mock.calls.map((c) => c[0])).toEqual(['link: /universe/aurelia with a save: started as resume, not link']);
  });
  it('names a link that never got where it says', async () => {
    const { freshPage } = freshPages((p) => READS[linkOf(p)]);
    const fail = vi.fn();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    await linkWithSave({ freshPage, quiet: vi.fn(), waitOn: async (p, fn, arg) => !(Array.isArray(arg) ? arg : [arg]).includes('marvel'), menuCard: async () => true, base: 'http://x', quality: 'mid', fail });
    expect(fail.mock.calls.map((c) => c[0])).toEqual(['link: /universe/marvel with a save: never there']);
  });
  it('judges each start against the link’s, and the save behind it', () => {
    expect(linkProblems({ id: 'marvel', start: 'sel' }, { start: 'sel', saved: true })).toEqual([]);
    expect(linkProblems({ id: 'marvel', start: 'sel' }, { start: 'resume', saved: true })).toEqual(['started as resume, not sel']);
    expect(linkProblems({ id: 'aurelia', start: 'link' }, { start: 'link', saved: false })).toEqual(['no save behind it']);
  });
});

// lane 1's three measures as nebula-shots.mjs's measureNebulae gives them (nebula-check.json's, at high)
const MEASURED = { parallax: { ok: true, predicted: 148, measured: 151.7, pixels: [106256, 110232] }, roll: { ok: true, turn: 30, cloud: 30, cloudShare: 0.054 }, inside: { ok: true, share: 0.994 } };
const measuring = (m = MEASURED) =>
  vi.fn(async (p, { verdict }) => {
    for (const [name, { ok, ...detail }] of Object.entries(m)) verdict(name, ok, detail);
    return m;
  });

describe('the nebula step', () => {
  const dir = () => mkdtempSync(join(tmpdir(), 'endless-first-'));
  it('measures on a page of its own, held still, and records lane 1’s three beside lane 2’s row there', async () => {
    const evidence = dir();
    const { freshPage, made } = freshPages();
    const record = vi.fn(async () => {});
    const fail = vi.fn();
    const quiet = vi.fn();
    const measure = measuring();
    await nebulaStep({ freshPage, quiet, record, waitOn: async () => true, fail, base: 'http://x', quality: 'mid', evidence, measure });
    expect(quiet).toHaveBeenCalled();
    expect(made).toHaveLength(1);
    expect(made[0].opts).toEqual({ reducedMotion: 'reduce' }); // (the scene's clock held, as nebula-check.mjs holds it)
    expect(made[0].urls).toEqual(['http://x/?quality=mid#/universe']);
    expect(measure).toHaveBeenCalledWith(made[0], expect.objectContaining({ width: 1280, height: 720 }));
    expect(record).toHaveBeenCalledWith('nebula', made[0], { parallax: { predicted: 148, measured: 151.7 }, roll: { stars: 30, cloud: 30 }, inside: 0.994 });
    expect(made[0].shots).toEqual([join(evidence, 'nebula.jpg')]);
    expect(made[0].closed).toBe(true);
    expect(fail).not.toHaveBeenCalled();
    rmSync(evidence, { recursive: true });
  });
  it('fails a measure lane 1’s check fails, and records it still; and a page that never came up', async () => {
    const evidence = dir();
    const { freshPage, made } = freshPages();
    const record = vi.fn(async () => {});
    const fail = vi.fn();
    const flat = { ...MEASURED, parallax: { ok: false, predicted: 148, measured: 60, pixels: [40, 50] } };
    await nebulaStep({ freshPage, quiet: vi.fn(), record, waitOn: async () => true, fail, base: 'http://x', quality: 'mid', evidence, measure: measuring(flat) });
    expect(fail.mock.calls.map((c) => c[0])).toEqual(['nebula: parallax {"predicted":148,"measured":60,"pixels":[40,50]}']);
    expect(record).toHaveBeenCalledWith('nebula', made[0], expect.objectContaining({ parallax: { predicted: 148, measured: 60 } }));
    fail.mockClear();
    record.mockClear();
    await nebulaStep({ freshPage, quiet: vi.fn(), record, waitOn: async () => false, fail, base: 'http://x', quality: 'mid', evidence, measure: measuring() });
    expect(fail.mock.calls.map((c) => c[0])).toEqual(['nebula: the map never came up']);
    expect(record).not.toHaveBeenCalled();
    expect(made.every((p) => p.closed)).toBe(true);
    rmSync(evidence, { recursive: true });
  });
  it('keeps the checklist’s three from lane 1’s measures, and none it didn’t make', () => {
    expect(nebulaRow(MEASURED)).toEqual({ parallax: { predicted: 148, measured: 151.7 }, roll: { stars: 30, cloud: 30 }, inside: 0.994 });
    expect(nebulaRow({ parallax: MEASURED.parallax })).toEqual({ parallax: { predicted: 148, measured: 151.7 }, roll: null, inside: null });
  });
});
