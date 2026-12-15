// What a page needs to put the Shipyard (ShipyardBody.jsx) over its map: the
// paint jobs kept between visits (LOADOUT_KEY, which every map that flies the
// ship reads), the ship as it's painted, the yard's door and its note, and
// what an Apply does. The universe map and the galaxy both use it, so a paint
// put on in either is on the ship in the other. The changes of state are
// pure functions (tested in Node); the hook is those, with the page's React
// state, its wallet and the browser's storage.
//
// useShipyardPage({ ship, unlocked }) → { loadouts, loadout, yard, setYard,
//   applyDraft({ diff, toBuy, draft }) → { ok, text, live } | { ok: false,
//   why, text }, yardNote ({ text, n } | null, for EarnNote), live ({ loadout }) }
// (the pure changes of state are yardPage.js's)

import { useEffect, useMemo, useState } from 'react';
import { local } from '../../../lib/hooks';
import { useWallet } from '../useWallet';
import { loadoutOf } from '../outfit';
import { applyYardDraft, keepLoadouts, readSaves } from './yardPage';

const NOTE_MS = 3200;

export function useShipyardPage({ ship, unlocked = [] }) {
  const [loadouts, setLoadouts] = useState(() => readSaves().loadouts);
  const { economy } = useWallet();
  const loadout = useMemo(() => loadoutOf(loadouts, ship, unlocked), [loadouts, ship, unlocked]);

  const [yard, setYard] = useState(false);
  const [yardNote, setYardNote] = useState(null);
  const sayYard = (text) => setYardNote({ text, n: Date.now() });
  useEffect(() => {
    if (!yardNote) return undefined;
    const t = setTimeout(() => setYardNote(null), NOTE_MS);
    return () => clearTimeout(t);
  }, [yardNote]);
  const applyDraft = (draft) => {
    const r = applyYardDraft({ ship, economy, loadouts, unlocked }, draft);
    if (!r.result.ok) return r.result;
    setLoadouts(r.loadouts);
    keepLoadouts(local, r.loadouts);
    sayYard(r.result.text);
    return r.result;
  };
  const live = useMemo(() => ({ loadout }), [loadout]);
  return { loadouts, loadout, yard, setYard, applyDraft, yardNote, live };
}
