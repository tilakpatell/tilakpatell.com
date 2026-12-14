// What a page needs to put the Shipyard (ShipyardBody.jsx) over its map: the
// loadouts, hulls, garage builds and tunes kept between visits (LOADOUT_KEY,
// HULL_KEY, GARAGE_KEY and TUNE_KEY, which every map that flies the ship reads), the
// ship as it's fitted, the yard's door and its note, and what an Apply or a
// sale does. The universe map and the galaxy both use it, so a fit made in
// either is on the ship in the other. The changes of state are pure
// functions (tested in Node); the hook is those, with the page's React
// state, its wallet and the browser's storage.
//
// useShipyardPage({ ship, unlocked }) → { loadouts, loadout, build, tune,
//   hulls, garage, dropped, setBuild(b), setTune(t), yard, setYard,
//   applyDraft({ diff, toBuy, draft }) → { ok, text, live } | { ok: false,
//   why, text }, sellPart(item), yardNote ({ text, n } | null, for
//   EarnNote), live ({ build, loadout, tune }), yardSaves }
// (the pure changes of state are yardPage.js's)

import { useEffect, useMemo, useState } from 'react';
import { local } from '../../../lib/hooks';
import { useWallet, useWalletValue } from '../useWallet';
import { droppedParts, loadoutOf } from '../outfit';
import { applyYardDraft, keepBuild, keepLoadouts, keepTune, readSaves } from './yardPage';
import { coreOf } from '../ships/tiers';
import { useSkills } from '../../hangar/skills/useSkills';
import { priced } from '../../../lib/money';

const NOTE_MS = 3200;
const NO_TUNE = Object.freeze({}); // (one object for no tune, so what depends on it isn't rebuilt)

export function useShipyardPage({ ship, unlocked = [] }) {
  const { fx } = useSkills(); // (the skill tree's: a unique you can fire but haven't the room for isn't put on dormant)
  const [loadouts, setLoadouts] = useState(() => readSaves().loadouts);
  // the hull each crew flies: its stock ship, or a garage build, and each crew's last build, flown or not
  const [hulls, setHulls] = useState(() => readSaves().hulls);
  const [garage, setGarage] = useState(() => readSaves().garage);
  const build = (ship && hulls[ship]) || null;
  const setBuild = (b) => {
    if (!ship) return;
    const next = keepBuild(local, { hulls, garage }, ship, b);
    setHulls(next.hulls);
    if (b) setGarage(next.garage);
  };
  // the crew's own ship, tuned: modules on the stock hull (flown only while it is the hull), kept for each crew
  const [tunes, setTunes] = useState(() => readSaves().tune);
  const tune = (ship && tunes[ship]) || NO_TUNE;
  const setTune = (t) => {
    if (ship) setTunes(keepTune(local, tunes, ship, t));
  };
  const { economy } = useWallet();
  // (the parts flown: as many as the plant runs, with the reactor's tier the wallet owns for this crew)
  // (ownedAt says what it owns changed, and only that: on the wallet's every change this made a new
  // loadout, the same parts in a new object, which the page then told the scene and the other pilots,
  // each kill re-rendering the page twice over)
  // (and a part an achievement gives, flown when it's bought instead)
  const ownedAt = useWalletValue((w) => w.economy?.ownedAt ?? -1);
  const loadout = useMemo(() => loadoutOf(loadouts, ship, unlocked, build, tune, coreOf(ownedAt >= 0 ? economy : null, ship, build), economy ? (k) => economy.owns(k) : null), [loadouts, ship, unlocked, build, tune, economy, ownedAt]);
  const dropped = useMemo(() => (ship ? droppedParts(loadouts[ship], loadout) : []), [loadouts, ship, loadout]); // (what the plant can't run)

  const [yard, setYard] = useState(false);
  const [yardNote, setYardNote] = useState(null);
  const sayYard = (text) => setYardNote({ text, n: Date.now() });
  useEffect(() => {
    if (!yardNote) return undefined;
    const t = setTimeout(() => setYardNote(null), NOTE_MS);
    return () => clearTimeout(t);
  }, [yardNote]);
  const applyDraft = (draft) => {
    const r = applyYardDraft({ ship, economy, loadouts, tunes, unlocked, fx }, draft);
    if (!r.result.ok) return r.result;
    if (r.build !== undefined) setBuild(r.build);
    if (r.tune !== undefined) setTune(r.tune);
    setLoadouts(r.loadouts);
    keepLoadouts(local, r.loadouts);
    sayYard(r.result.text);
    return r.result;
  };
  const sellPart = (item) => {
    const back = economy?.sell(item);
    if (back) sayYard(`Sold the ${item.name} for ${priced(back)}.`);
    return back;
  };
  const live = useMemo(() => ({ build, loadout, tune }), [build, loadout, tune]);
  const yardSaves = useMemo(() => ({ loadouts, hulls, garage, tune: tunes }), [loadouts, hulls, garage, tunes]);
  return { loadouts, loadout, build, tune, hulls, garage, dropped, setBuild, setTune, yard, setYard, applyDraft, sellPart, yardNote, live, yardSaves };
}
