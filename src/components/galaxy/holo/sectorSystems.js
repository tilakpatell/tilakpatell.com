// The holotable's sectors with the uncharted systems in them (../wilds.js), so every sector opens and has somewhere to
// go: a sector's list is its films' and shows' worlds and its charted ones, as ./sectors.js has them, then its
// uncharted ones, the official map's first (`listed`) and then by name. Apart from ./sectors.js, which ../wilds.js
// imports (a cycle otherwise). Pure, tested.
//
//   sectorSystems(id) → every system in a sector: the canon ones first, then the uncharted
//   sectorWilds(id) → its uncharted ones alone, in that order
//   sectorTitle(id) → what a sector is called: ./sectors.js's sectorName, unless no canon world names it and the
//     official map's systems in it do (the sector most of them are in)
//   tableLabels({ sector, current, pick, hover }) → the systems the holotable gives a label (a button, and a name where
//     there's room): every canon one; the open sector's first WILD_LABELS uncharted ones; and where you are, the one
//     picked and the one the pointer's over, if they're uncharted, wherever they are. The rest of an open sector's are
//     beads to press (HoloStage.jsx, ./holoScene.js)
//   WILD_LABELS: how many of an open sector's uncharted systems are labelled

import { SYSTEMS } from '../systems';
import { allWilds, isWild, wildById } from '../wilds';
import { sectorName, sectorOf, systemsIn } from './sectors';

export const WILD_LABELS = 60;

// (each sector's uncharted systems, sorted once, the first time any is asked for)
const byName = (a, b) => Number(Boolean(b.listed)) - Number(Boolean(a.listed)) || (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : 1);
let wildsOf = null;
function wildsBySector() {
  if (wildsOf) return wildsOf;
  wildsOf = new Map();
  for (const s of allWilds()) {
    const id = sectorOf(s.pos);
    if (!id) continue;
    if (!wildsOf.has(id)) wildsOf.set(id, []);
    wildsOf.get(id).push(s);
  }
  for (const list of wildsOf.values()) list.sort(byName);
  return wildsOf;
}
export const sectorWilds = (id) => wildsBySector().get(id) ?? [];

const ALL = new Map();
export function sectorSystems(id) {
  if (!ALL.has(id)) ALL.set(id, [...systemsIn(id), ...sectorWilds(id)]);
  return ALL.get(id);
}

export function sectorTitle(id) {
  if (systemsIn(id).some((s) => s.sector)) return sectorName(id);
  const tally = new Map();
  for (const s of sectorWilds(id)) if (s.sector) tally.set(s.sector, (tally.get(s.sector) ?? 0) + 1);
  if (!tally.size) return sectorName(id);
  return [...tally].reduce((best, x) => (x[1] > best[1] ? x : best))[0];
}

export function tableLabels({ sector = null, current = null, pick = null, hover = null } = {}) {
  const wilds = sector ? sectorWilds(sector).slice(0, WILD_LABELS) : [];
  const ids = new Set(wilds.map((s) => s.id));
  for (const id of [current, pick, hover]) {
    const s = isWild(id) && !ids.has(id) ? wildById(id) : null;
    if (s) (ids.add(id), wilds.push(s));
  }
  return [...SYSTEMS, ...wilds];
}
