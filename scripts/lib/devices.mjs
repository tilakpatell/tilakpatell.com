// The device check's rules (scripts/devices-check.mjs): which devices and
// routes it opens, and what it calls broken in what the page reported. The
// script measures in a browser and hands the numbers here; everything in
// this file is pure, so it is tested beside.
//
//   DEVICES, ROUTES, STATES, MODES   the matrix
//   plan({ devices, routes, modes }) one visit per device, mode and route
//   hitFloor(coarse)                 44 on a coarse pointer, 36 otherwise (RULES.md, UI 2)
//   judge(measure, device)           the findings in one state's measurements
//   pick(all, asked, key, what)      what was asked for by id; throws on an unknown one
//   outDir(root, asked)              where the report goes: under lab/ only
//   ownerOf(finding, visit)          whose files draw it (a label: every finding fails the check)
//   byOwner(rows)                    how many things each owner has to fix
//   tally(rows)                      counts per device, mine and the others'
//   markdown(report)                 the short summary
//
// A measurement is what `probe` (scripts/lib/devices-probe.mjs) returns from
// the page: plain rectangles and numbers, no judgement.

const IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 4a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

// `kind` is the device class the fixes are thought about in; `safe` is the
// notch and the home bar, emulated (a phone with a notch held upright has
// them top and bottom, on its side left and right and a thinner foot).
export const DEVICES = [
  { id: 'phone-small', kind: 'phone', width: 360, height: 640, touch: true, ua: ANDROID },
  { id: 'phone', kind: 'phone', width: 390, height: 844, touch: true, ua: IPHONE, safe: { top: 47, bottom: 34, left: 0, right: 0 } },
  { id: 'phone-landscape', kind: 'phone', width: 844, height: 390, touch: true, ua: IPHONE, safe: { top: 0, bottom: 21, left: 47, right: 47 } },
  { id: 'tablet-portrait', kind: 'tablet', width: 820, height: 1180, touch: true, ua: IPAD, safe: { top: 24, bottom: 20, left: 0, right: 0 } },
  { id: 'tablet-landscape', kind: 'tablet', width: 1180, height: 820, touch: true, ua: IPAD, safe: { top: 24, bottom: 20, left: 0, right: 0 } },
  { id: 'laptop-short', kind: 'laptop', width: 1280, height: 720 },
  { id: 'desktop', kind: 'desktop', width: 1440, height: 900 },
  { id: 'wide', kind: 'wide', width: 1920, height: 1080 },
  { id: 'ultrawide', kind: 'wide', width: 2560, height: 1080 },
];

export const MODES = ['light', 'dark'];

// `threeD`: a canvas is waited for where the device gets the place (a phone
// is shown the classic site and a card instead: lib/handheld).
export const ROUTES = [
  { path: '/home' },
  { path: '/experience' },
  { path: '/projects' },
  { path: '/projects/gameboy-emulator' },
  { path: '/resume' },
  { path: '/contact' },
  { path: '/travel' },
  { path: '/terminal' },
  { path: '/worlds' },
  { path: '/changes' },
  { path: '/no-such-page' },
  { path: '/universe', threeD: true },
  { path: '/scranton', threeD: true },
  { path: '/c-137', threeD: true },
  { path: '/c-137/citadel', threeD: true },
];

// rest first: the others open over it and are shut again (scrolled is the
// foot of the page, where the corner things meet the footer)
export const STATES = ['rest', 'scrolled', 'menu', 'guide', 'palette', 'settings'];

export function plan({ devices = DEVICES, routes = ROUTES, modes = MODES } = {}) {
  const visits = [];
  for (const device of devices) for (const mode of modes) for (const route of routes) visits.push({ device, mode, route });
  return visits;
}

// What was asked for on the command line, by id: all of them when nothing
// was, and a throw on an id that is not one (a typo would otherwise check
// nothing and pass).
export function pick(all, asked, key, what) {
  if (!asked.length) return all;
  for (const id of asked) if (!all.some((x) => key(x) === id)) throw new Error(`no ${what} “${id}” (there is ${all.map(key).join(', ')})`);
  return all.filter((x) => asked.includes(key(x)));
}

// Where the report goes: a folder of its own under the repo's lab/, which is
// not committed. The folder is emptied first, so anywhere else is refused.
export function outDir(root, asked) {
  const base = `${root.replace(/\/+$/, '')}/lab`;
  const rel = asked === undefined ? 'lab/devices' : asked;
  const parts = [];
  if (typeof rel === 'string' && rel && !rel.startsWith('/')) {
    for (const part of rel.split('/')) {
      if (part === '' || part === '.') continue;
      if (part === '..') {
        if (!parts.length) return refuse(rel);
        parts.pop();
      } else parts.push(part);
    }
  }
  if (parts.length < 2 || parts[0] !== 'lab') return refuse(rel);
  return `${base}/${parts.slice(1).join('/')}`;
}
function refuse(rel) {
  throw new Error(`--out ${JSON.stringify(rel)}: the report is written under lab/ (lab/devices by default), and that folder is emptied first`);
}

export const hitFloor = (coarse) => (coarse ? 44 : 36);

// the least a phone's prose is set in, and how far past --measure a line of
// prose may run before it is called long (a column sized in a heading's ch,
// or a rounding, is not a finding)
export const BODY_MIN = 14;
export const MEASURE_SLACK = 1.12;
// two fixed things share a corner when they cross by this much each way
const CROSS = 6;

// Two controls whose pads reach into each other do not each have the area
// they claim: a tap in the shared strip goes to one of them. Each pad is cut
// at the midpoint between what the two draw, and the pair is reported. A
// control inside another (a button on a card that is a link), two drawn over
// each other, and the fixed bar over a link scrolled under it are not this.
function settle(list) {
  const controls = list.map((c) => ({ ...c, hit: { ...c.hit } }));
  const shared = [];
  for (let i = 0; i < controls.length; i++) {
    for (let j = i + 1; j < controls.length; j++) {
      const [a, b] = [controls[i], controls[j]];
      if (!a.box || !b.box || a.inside === b.id || b.inside === a.id || (a.layer ?? 0) !== (b.layer ?? 0)) continue;
      const x = cross(list[i].hit, list[j].hit);
      if (x.w <= 1 || x.h <= 1) continue;
      const [top, low] = a.box.y <= b.box.y ? [a, b] : [b, a];
      const [left, right] = a.box.x <= b.box.x ? [a, b] : [b, a];
      const gapY = low.box.y - (top.box.y + top.box.h);
      const gapX = right.box.x - (left.box.x + left.box.w);
      if (gapY >= 0) {
        const mid = top.box.y + top.box.h + gapY / 2;
        const end = low.hit.y + low.hit.h;
        top.hit.h = Math.min(top.hit.h, mid - top.hit.y);
        low.hit.y = Math.max(low.hit.y, mid);
        low.hit.h = end - low.hit.y;
        shared.push([a, b, Math.round(x.h)]);
      } else if (gapX >= 0) {
        const mid = left.box.x + left.box.w + gapX / 2;
        const end = right.hit.x + right.hit.w;
        left.hit.w = Math.min(left.hit.w, mid - left.hit.x);
        right.hit.x = Math.max(right.hit.x, mid);
        right.hit.w = end - right.hit.x;
        shared.push([a, b, Math.round(x.w)]);
      }
    }
  }
  return { controls, shared };
}

const cross = (a, b) => ({ w: Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h: Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) });

const finding = (kind, at, what, trail = []) => ({ kind, selector: at, what, trail });

export function judge(m, device) {
  const out = [];
  const phone = device.kind === 'phone';
  const wide = device.width >= 1280;

  if (m.scrollWidth > m.width + 1) {
    const worst = (m.wideEls ?? [])[0];
    out.push(finding('overflow-x', worst?.selector ?? 'html', `the page is ${m.scrollWidth - m.width}px wider than the screen`, worst?.trail));
  }

  const floor = hitFloor(m.coarse);
  const { controls, shared } = settle(m.controls ?? []);
  for (const [a, b, by] of shared) out.push(finding('overlap-hit', `${a.selector} × ${b.selector}`, `their hit areas cross by ${by}px: a tap between them goes to whichever comes later`, [...(a.trail ?? []), ...(b.trail ?? [])]));
  for (const c of controls) {
    if (c.inline) continue; // a link in a sentence is as tall as its line (WCAG 2.5.8's exception)
    const w = Math.round(c.hit.w);
    const h = Math.round(c.hit.h);
    if (w >= floor && h >= floor) continue;
    if (c.label && c.label.w >= floor && c.label.h >= floor) continue; // (its label is big enough to press)
    out.push(finding('hit-size', c.selector, `${w}×${h} hit area, under ${floor}×${floor}${c.name ? ` (“${c.name}”)` : ''}`, c.trail));
  }

  const fixed = m.fixed ?? [];
  for (let i = 0; i < fixed.length; i++) {
    for (let j = i + 1; j < fixed.length; j++) {
      const [a, b] = [fixed[i], fixed[j]];
      if (a.within === b.id || b.within === a.id) continue; // one holds the other
      const x = cross(a.rect, b.rect);
      if (x.w < CROSS || x.h < CROSS) continue;
      out.push(finding('overlap', `${a.selector} × ${b.selector}`, `two fixed things cross by ${Math.round(x.w)}×${Math.round(x.h)}px`, [...a.trail, ...b.trail]));
    }
  }

  const safe = m.safe;
  if (safe) {
    for (const f of fixed) {
      if (!f.content) continue; // a backdrop may run under the notch; words and buttons may not
      const r = f.inner ?? f.rect;
      const under = [];
      if (safe.top && r.y < safe.top - 1 && r.y + r.h > 0) under.push('top');
      if (safe.bottom && r.y + r.h > m.height - safe.bottom + 1 && r.y < m.height) under.push('bottom');
      if (safe.left && r.x < safe.left - 1 && r.x + r.w > 0) under.push('left');
      if (safe.right && r.x + r.w > m.width - safe.right + 1 && r.x < m.width) under.push('right');
      if (under.length) out.push(finding('safe-area', f.selector, `runs under the ${under.join(' and ')} safe area`, f.trail));
    }
  }

  const cut = new Set(); // (a button off the edge and the words on it are one thing)
  for (const t of m.clipped ?? []) if (!cut.has(t.selector) && cut.add(t.selector)) out.push(finding('clipped', t.selector, `cut off (${t.why})`, t.trail));

  if (phone) for (const t of m.small ?? []) if (t.size < BODY_MIN - 0.01) out.push(finding('small-text', t.selector, `body text at ${Math.round(t.size * 10) / 10}px, under ${BODY_MIN}px`, t.trail));

  if (wide) for (const t of m.prose ?? []) if (t.ch > t.measure * MEASURE_SLACK) out.push(finding('long-line', t.selector, `a line of prose ${Math.round(t.ch)}ch long, past the ${Math.round(t.measure)}ch measure`, t.trail));

  for (const e of m.errors ?? []) out.push(finding('error', 'console', e.slice(0, 200)));

  return out;
}

// Whose files draw a thing, read from the class names on it and above it.
// The other lanes of the one-shell overhaul own the bar, the view switch,
// the settings, the front door, the tour and the universe; a finding there
// is labelled with theirs, so the list says who fixes what. (The label fails
// or passes nothing: the lanes are one branch, and the whole shell is checked.)
const OTHERS = [
  { lane: 'C settings', re: /(^|[ .#])settings[-\w]*/ },
  { lane: 'B/C nav', re: /[.#](site-nav|nav-bar|nav-shell|nav-link|nav-icon|nav-search|mobile-menu|view-switch|theme-chip|color-pick)\b/ },
  { lane: 'A front door', re: /[.#](welcome|launch|tour|start-choice|arrival)([-\w]*)\b/ },
  { lane: 'B universe', re: /[.#](uni|universe|hud|cockpit|navmap)(-[-\w]*)?\b/ },
];

// (and what is this lane's wherever it is drawn: the guide, the palette's
// layout, the toast, a phone's card and a world's cards, over the map too)
const MINE = /[.#](guide-[-\w]*|palette[-\w]*|toast[-\w]*|big-screen[-\w]*|world-(gate|unfit)[-\w]*)\b/;

export function ownerOf(f, { route, gotUniverse = false } = {}) {
  const trail = (f.trail ?? []).join(' ');
  if (MINE.test((f.trail ?? []).slice(0, 4).join(' '))) return 'mine';
  for (const o of OTHERS) if (o.re.test(trail)) return o.lane;
  if (f.kind === 'error') return route === '/universe' && gotUniverse ? 'B universe' : 'mine';
  if (route === '/universe' && gotUniverse) return 'B universe';
  return 'mine';
}

// One row per finding as the report keeps it: { device, mode, route, state, kind, selector, what, owner }.
// A thing wrong in light and in dark, under each state or on every page
// (the footer, the ? button) is one thing to fix: the tally counts it once
// per device.
const keyOf = (r) => `${r.kind}|${r.selector}`;

export function tally(rows) {
  const by = {};
  for (const r of rows) {
    const d = (by[r.device] ??= { mine: new Set(), others: new Set() });
    (r.owner === 'mine' ? d.mine : d.others).add(keyOf(r));
  }
  return Object.fromEntries(Object.entries(by).map(([id, d]) => [id, { mine: d.mine.size, others: d.others.size }]));
}

// How many distinct things each owner has to fix, across every device.
export function byOwner(rows) {
  const sets = {};
  for (const r of rows) (sets[r.owner] ??= new Set()).add(keyOf(r));
  return Object.fromEntries(Object.entries(sets).map(([owner, set]) => [owner, set.size]));
}

// The same thing found on several devices, said once with the devices it
// was found on (the “For the other lanes” list, and the summary's own).
export function gather(rows) {
  const seen = new Map();
  for (const r of rows) {
    const k = `${r.owner}|${keyOf(r)}`;
    const g = seen.get(k) ?? { ...r, devices: new Set(), routes: new Set(), states: new Set(), modes: new Set() };
    g.devices.add(r.device);
    g.routes.add(r.route);
    g.states.add(r.state);
    g.modes.add(r.mode);
    seen.set(k, g);
  }
  return [...seen.values()].map((g) => ({ ...g, devices: [...g.devices], routes: [...g.routes], states: [...g.states], modes: [...g.modes] }));
}

const some = (list, n = 3) => (list.length > n ? `${list.slice(0, n).join(', ')} and ${list.length - n} more` : list.join(', '));
const line = (g) => `- ${some(g.devices, 9)} · ${some(g.routes)} · ${g.states.join(', ')} · ${g.kind}: ${g.what} · \`${g.selector}\``;

export function markdown({ rows, devices = DEVICES, visits = 0, took = 0 }) {
  const counts = tally(rows);
  const out = ['# Device check', '', `${visits} visits in ${Math.round(took)}s.`, '', '| device | screen | devices lane | other owners |', '| --- | --- | --- | --- |'];
  for (const d of devices) out.push(`| ${d.id} | ${d.width}×${d.height} | ${counts[d.id]?.mine ?? 0} | ${counts[d.id]?.others ?? 0} |`);
  const all = gather(rows);
  const mine = all.filter((g) => g.owner === 'mine');
  const others = all.filter((g) => g.owner !== 'mine');
  out.push('', `## The devices lane’s (${mine.length})`, '', ...(mine.length ? mine.map(line) : ['Nothing.']));
  out.push('', `## By owner (${others.length})`, '');
  if (!others.length) out.push('Nothing.');
  for (const lane of [...new Set(others.map((g) => g.owner))].sort()) out.push(`### ${lane}`, '', ...others.filter((g) => g.owner === lane).map(line), '');
  return `${out.join('\n').trimEnd()}\n`;
}
