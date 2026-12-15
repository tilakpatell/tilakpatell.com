// The nav map's list rules, out of NavMap.jsx so a Node test pins them: what
// it picks first, the card a pick shows (a generated place's light row while
// the scene hasn't found it), each drive's time, the list and its groups, the
// places you know after those in view, where the camera goes without a ship,
// whose space the ship is in, and the mark a list or search pick shows on the
// chart. Pure: nav.js, lane 3's ids, the words and the chart's marks, never
// the generator (the scene finds the places, through the lookup it hands in).
//
// A lookup is lane 3's { place(id), park(id, from) } (the scene's places.look,
// which never fetches), or {} with no scene: nav.js then finds the hand-made
// places alone, and times a generated one as nothing ("—").
//
// firstPick(selected, { look, now }) → the page's pick, a hand-made place or
//   any place id (canonical), unless the ship is there (now.at, now.place)
// pickedOf(id, { look, rowOf }) → the place the scene has, else its light row
//   with "Plotting a course…" and pending: true, else null
// timesFor(ship, id, look) → { [drive]: seconds | null }, {} with no ship
// listOf(kind, query, { more, look, marks, nearby }) → { found, list, shown }: list is
//   found with at most CHARTED.list generated rows, shown the ids of all found;
//   marks the chart's, whose generated places `more` hasn't (where()'s planets
//   round the ship) are found after it, so the list has what the chart lights
// dimOf(marks, kind, query, { more, look }) → the ids of the places on the
//   chart the filter or the search leaves out, gone faint: every pickable
//   mark but what moves (marks.js's isLive), the generated ones too, where()'s
//   planets round the ship among them, judged as listOf judges them, so a
//   place is listed or faint, never both; none with neither
// groupsOf(list) → [{ id, name, places }], a group a kind with any places
//   (generated systems under "Star systems")
// moreOf(rows, known, ship, torn) → the rows in view nearest the ship first (as
//   given with no ship), then the known not among them, in their order, then
//   the places the Maw has torn up not among either (useCharted.js's torn)
// cameraGoes(d) → whether the camera takes you there without a ship: a
//   hand-made station, world or system, never a wonder or a generated place
// holderLine(holder) → "Held by …", or null
// lawLines(law) → what the law has on you where the ship is, a line each:
//   the stars and the bounty known in this sector (or a haven's no law),
//   then the bounties posted in sectors that haven't told this one
// markFor(id, { merged, rowOf }) → the hand-made mark, else the chart's mark
//   of that place, else a known place's light row made a mark, else null
// panelBack({ pick, query, kind, mode }) → whether the side panel comes back
//   when the chart has the whole dialog (NavMap.jsx's `wide`): for a place
//   picked, a search, a kind chosen, or the list (a phone's, where the stage
//   is hidden), each of which speaks only in the panel

import { CHART_VIEWS, DRIVES, KINDS, destinationById, findDestinations, tripTime } from '../nav';
import { FAMILY_REACH } from '../../../lib/space/families';
import { canonicalPlace } from '../places/ids';
import { CHART_WORDS, PLACE } from '../words';
import { isLive, markById } from './marks';
import { CHARTED, capGenerated, generatedMarks, groupOf } from './generated';

const NONE = Object.freeze([]);
const list = (a) => (Array.isArray(a) ? a : NONE);

export function firstPick(selected, { look = {}, now = null } = {}) {
  if (typeof selected !== 'string' || !selected) return null;
  const id = destinationById(selected, look ?? {})?.id ?? canonicalPlace(selected);
  if (id == null || id === now?.at || id === now?.place) return null;
  return id;
}

export function pickedOf(id, { look = {}, rowOf = () => null } = {}) {
  if (id == null) return null;
  const d = destinationById(id, look ?? {});
  if (d) return d;
  const row = rowOf(id);
  return row ? { ...row, about: PLACE.plotting, pending: true } : null;
}

export function timesFor(ship, id, look = {}) {
  if (!ship || id == null) return {};
  return Object.fromEntries(DRIVES.map((d) => [d.id, tripTime(ship, id, d.id, look ?? {})]));
}

const placesOf = (marks) => list(marks).filter((m) => m.pickable && !isLive(m));

export function listOf(kind, query, { more = [], look = {}, marks = [], nearby } = {}) {
  const found = findDestinations(kind, query, { more: [...list(more), ...placesOf(marks).filter((m) => m.generated)], place: look?.place });
  const ordered = nearby?.size ? [...found.filter((d) => nearby.has(d.id)), ...found.filter((d) => !nearby.has(d.id))] : found;
  return { found, list: capGenerated(ordered, CHARTED.list), shown: new Set(found.map((d) => d.id)) };
}

export function dimOf(marks, kind, query, { more = [], look = {} } = {}) {
  if (kind === 'all' && !String(query ?? '').trim()) return new Set();
  const { shown } = listOf(kind, query, { more, look, marks });
  return new Set(placesOf(marks).filter((m) => !shown.has(m.id)).map((m) => m.id));
}

export function groupsOf(places, nearby = new Set(), solar = false) {
  const local = places.filter((d) => nearby.has(d.id));
  const groups = KINDS.filter((g) => g.id !== 'all')
    .map((g) => ({ ...g, places: places.filter((d) => !nearby.has(d.id) && groupOf(d) === g.id) }))
    .filter((g) => g.places.length);
  if (solar && local.length) {
    const byId = new Map(local.map((d) => [d.id, d]));
    return [{ id: 'solar', name: CHART_VIEWS.solar.name, places: [...nearby].map((id) => byId.get(id)).filter(Boolean) }, ...groups];
  }
  return local.length ? [{ id: 'nearby', name: CHART_WORDS.nearby, places: local }, ...groups] : groups;
}

const far = (ship, d) => Math.hypot(d.at[0] - ship.x, d.at[1] - (ship.y ?? 0), d.at[2] - ship.z);
export function moreOf(rows, known, ship, torn = []) {
  const view = list(rows);
  const near = ship && Number.isFinite(ship.x) && Number.isFinite(ship.z) ? [...view].sort((a, b) => far(ship, a) - far(ship, b)) : [...view];
  const seen = new Set(view.map((d) => d.id));
  const out = [...near, ...list(known).filter((d) => !seen.has(d.id))];
  for (const d of out) seen.add(d.id);
  return [...out, ...list(torn).filter((d) => !seen.has(d.id))];
}

export const cameraGoes = (d) => Boolean(d) && d.generated !== true && d.kind !== 'wonder';

export const holderLine = (holder) => (typeof holder?.name === 'string' && holder.name ? CHART_WORDS.holder(holder.name) : null);

export function lawLines(law) {
  if (!law || typeof law !== 'object') return NONE;
  const out = [];
  const bounty = Number.isFinite(law.bounty) && law.bounty > 0 ? Math.round(law.bounty) : 0;
  const stars = Number.isFinite(law.stars) && law.stars > 0 ? Math.round(law.stars) : 0;
  if (law.lawless) out.push(CHART_WORDS.law.lawless);
  else if (stars) out.push(CHART_WORDS.law.wanted(stars, bounty));
  else if (bounty) out.push(CHART_WORDS.law.bounty(bounty));
  const elsewhere = list(law.elsewhere).filter((n) => typeof n?.name === 'string' && n.name && n.bounty > 0);
  if (elsewhere.length) out.push(CHART_WORDS.law.elsewhere(elsewhere));
  return out;
}

export function markFor(id, { merged = [], rowOf = () => null } = {}) {
  if (id == null) return null;
  const hand = markById(id);
  if (hand) return hand;
  const canon = canonicalPlace(id);
  if (canon === null) return null;
  const on = list(merged).find((m) => m.id === canon);
  if (on) return on;
  const row = rowOf(id);
  return row ? (generatedMarks([row])[0] ?? null) : null;
}

export const panelBack = ({ pick = null, query = '', kind = 'all', mode = 'chart' } = {}) => pick != null || String(query ?? '').trim() !== '' || kind !== 'all' || mode === 'list';

// Frame both the full disc of inner orbits and the outer world where
// it is on the shared clock. Keep the chart at planet detail.
export function familyView(view, sun, world) {
  // (a family whose named world has left it, Halcyon's: its star and its inner orbits alone)
  if (!world) return { ...view, focus: [...sun.at], range: FAMILY_REACH * 1.16, follow: false };
  const d = world.at.map((x, k) => x - sun.at[k]);
  const gap = Math.hypot(...d);
  const offset = Math.max(0, (gap + world.reach - FAMILY_REACH) / 2);
  const focus = sun.at.map((x, k) => x + d[k] * (offset / (gap || 1)));
  return { ...view, focus, range: (FAMILY_REACH + offset) * 1.16, follow: false };
}
