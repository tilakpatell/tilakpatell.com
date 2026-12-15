// The parts of space the hand-made places belong to, and whether each is
// open or closed on the chart (docs/decisions/2026-12-05-the-nav-map-names-by-groups.md).
// Every station, world and wonder of the portfolio's is in one: the six
// stations in the Home system, the wonders round it (and the Home system
// itself) in the Core, each fandom's worlds and landmarks in their
// neighbourhood. (The Curve's worlds, in nav.js's DESTINATIONS for Fly to,
// are in none: the Curve is a universe of its own, /curve.) A group is one
// thing or its parts, never half of each: closed, it's its name and what's in
// it ("Home system · 6 stations"), its members small lights with no names;
// open, every member is named and the group's own name is a caption over
// them. Which it is goes by how big the group is on the page, not by the
// zoom's level, so no zoom leaves a knot of lights with no name on it, or
// two names out of six. Pure: marks.js stamps each mark with its group,
// NavChart.jsx asks which are open.
//
// GROUP → { open (px across the half of it: a group this big is open; on a
//   small stage, `share` of the frame's range instead, so a phone's chart
//   opens them too), caption (and past this an open group's name is no longer
//   drawn: it fills the stage, and the bar says where the chart is), fit (how
//   many times wider than a neighbourhood the chart opens on it) }
// GROUPS: [{ id (its name's mark, 'chart:…'), key (the view it opens:
//   marks.js's presetView), name, at: [x, y, z], radius, parent (a group's id
//   or null), members: [mark id, …] (a group inside it too), levels (the
//   chart levels its members are drawn at, or null for any), sub (what's in
//   it, in words), plain (true for the Core: open, it has no caption, the
//   bar says the chart is in it and the Home system's name is its middle) }]
// groupById(id), groupOf(markId) → the group's id, or null
// groupPx(view, frame, group) → how big it is on the page, in px
// groupStates(view, frame) → Map(group id → { px, open, shown, caption })
//   open: its members are named. shown: its own name is on the chart (closed
//   inside an open parent or with none; or open and small enough to
//   caption). caption: that name is a caption over its named members
// rangeToOpen(group, r) → the widest range it's open at, on a frame whose
//   range is r px (the least of its size's and its members' level's)

import { DESTINATIONS, CHART_VIEWS } from '../nav';
import { EARTH, HOME_RADIUS, SUN } from '../layout';
import { NEIGHBOURHOODS, NEIGHBOURHOOD_OF } from '../neighbourhoods';
import { systemOf } from '../systems';
import { SECTOR } from '../../../lib/space/address';
import { CHART, levelOf } from './projection';

export const GROUP = Object.freeze({ open: 90, share: 0.3, caption: 300, fit: 3 });
const openAt = (r) => Math.min(GROUP.open, GROUP.share * r);

const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const PLACES = DESTINATIONS.filter((d) => d.kind !== 'system');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// what's in a group, in words: its stations, its worlds, or its places when they're of more than one kind
function subOf(ids) {
  const kinds = new Set(ids.map((id) => PLACES.find((d) => d.id === id)?.kind ?? 'group'));
  const n = ids.length;
  if (kinds.size === 1 && kinds.has('station')) return plural(n, 'station', 'stations');
  if (kinds.size === 1 && kinds.has('world')) return plural(n, 'world', 'worlds');
  if (kinds.size === 1 && kinds.has('wonder')) return plural(n, 'wonder', 'wonders');
  return plural(n, 'place', 'places');
}
// (a group reaches as far as its furthest member, and a little past: its light's own reach)
// (how far a place gets from `at`: where it is, or for a world that goes round its star, systems.js, the
// far side of its ring, so a neighbourhood's circle holds its worlds all the way round)
const farOf = (d, at) => {
  const ring = systemOf(d.id)?.round ? systemOf(d.id).ring : null;
  return (ring ? flat(ring.centre, at) + ring.r : flat(d.at, at)) + (d.reach ?? 0);
};
const radiusOf = (at, ids, least) => Math.max(least, ...ids.map((id) => farOf(PLACES.find((d) => d.id === id), at))) * 1.12;

function build() {
  // (Earth, layout.js's EARTH, is the Home system's ground, what its stations go round: it belongs to that part of
  // space (groupOf) and is not counted among anyone's places, so the Home system is still its six stations)
  // Do not count a planet as a Core wonder or a visitor to a nearby neighbourhood as it moves.
  const solar = PLACES.filter((d) => d.solar && d.id !== EARTH).map((d) => d.id);
  const main = PLACES.filter((d) => d.sector !== 'rickmorty' && d.id !== EARTH && !d.solar);
  const taken = new Set();
  const take = (ids) => ids.filter((id) => !taken.has(id) && (taken.add(id), true));
  const stations = take(main.filter((d) => d.kind === 'station').map((d) => d.id));
  // a neighbourhood's own (neighbourhoods.js), and whatever else of the portfolio's stands within it (the portal by Dimension C-137)
  const hoods = NEIGHBOURHOODS.map((n) => {
    const own = take(main.filter((d) => NEIGHBOURHOOD_OF[d.id] === n.id).map((d) => d.id));
    return { n, own, radius: radiusOf(n.centre, own, 4000) };
  });
  for (const h of hoods) h.own.push(...take(main.filter((d) => flat(d.at, h.n.centre) <= h.radius).map((d) => d.id)));
  // the Core: what's left within a sector of the sun, the Home system among them
  const core = take(main.filter((d) => flat(d.at, [0, 0, 0]) <= SECTOR / 2).map((d) => d.id));
  const levelsOf = (ids) => {
    const system = ids.every((id) => PLACES.find((d) => d.id === id).kind === 'station');
    return system ? Object.freeze(['system']) : null;
  };
  const group = (id, key, name, at, radius, parent, members, sub = subOf(members)) => Object.freeze({ id, key, plain: key === 'core' || key === 'solar', name, at: Object.freeze([...at]), radius, parent, members: Object.freeze(members), levels: levelsOf(members.filter((m) => !m.startsWith('chart:'))), sub });
  return Object.freeze([
    group('chart:core', 'core', 'The Core', [0, 0, 0], radiusOf([0, 0, 0], core, HOME_RADIUS * 4), null, ['chart:home', ...core], `${subOf(stations)}, ${subOf(core)}`),
    group('chart:home', 'home', CHART_VIEWS.home.name, [0, 0, 0], HOME_RADIUS, 'chart:core', stations),
    group('chart:solar', 'solar', CHART_VIEWS.solar.name, SUN.at, CHART_VIEWS.solar.r, null, solar, '8 planets'),
    ...hoods.map(({ n, own, radius }) => group(`chart:${n.id}`, n.id, n.name, n.centre, radius, null, own)),
  ]);
}

export const GROUPS = build();
const BY_ID = new Map(GROUPS.map((g) => [g.id, g]));
const OF = new Map([...GROUPS.flatMap((g) => g.members.map((m) => [m, g.id])), [EARTH, 'chart:home']]);
export const groupById = (id) => BY_ID.get(id) ?? null;
export const groupOf = (id) => OF.get(id) ?? null;

// (as big as it would be at the chart's middle: a group doesn't open and close as it's dragged up and down the plane)
export const groupPx = (view, frame, group) => (group.radius / view.range) * frame.r;

export function groupStates(view, frame) {
  const level = levelOf(view.range);
  const out = new Map();
  for (const g of GROUPS) {
    const px = groupPx(view, frame, g);
    out.set(g.id, { px, open: px >= openAt(frame.r) && (!g.levels || g.levels.includes(level)), shown: false, caption: false });
  }
  for (const g of GROUPS) {
    const s = out.get(g.id);
    const parentOpen = !g.parent || out.get(g.parent).open;
    s.caption = s.open;
    s.shown = parentOpen && (!s.open || (!g.plain && s.px < GROUP.caption));
  }
  return out;
}

const UP_TO = Object.fromEntries(CHART.levels.map((l) => [l.id, l.upTo]));
export function rangeToOpen(group, r = 400) {
  const bySize = (group.radius * r) / openAt(r);
  const byLevel = group.levels ? Math.max(...group.levels.map((l) => UP_TO[l])) : Infinity;
  return Math.min(bySize, byLevel);
}
