import { useState } from 'react';
import { localSaves } from '../../runtime/local';
import { readSaved, shipNow } from './arrival/where';
import { showWorldsAt, worldsTime } from './worldsNow';
import { spaceTime } from '../expanse/shared/orbits';
import MiniMap from './MiniMap';

// The map when 3D is off, fails or is lost: the mini-map, interactive, with
// your ship where you left it. Its ship is the saved position,
// `tp-universe-where` in rt.saves (arrival/where.js), which the scene writes
// as you fly; with no scene running, nothing moves it, so it's read once,
// as the map is made. Far out, the mini-map pins it to its edge. No save,
// one it can't trust or a store that won't answer gives no ship. A pocket
// universe reads nothing: the save is the shared universe's, and a pocket's
// ship starts where startAt puts it. The saved position reaches no generator
// (places/weight.test.js), so the flat map loads none.
//
// FlatMap({ selected, onSelect, saves = localSaves(), shared = true }): `saves` is rt.saves,
//   handed in by a test; `shared` is false in a pocket universe

export default function FlatMap({ selected = null, onSelect, saves = localSaves(), shared = true }) {
  const [ship] = useState(() => {
    // (the worlds that go round their stars where the shared clock has them, before the saved ship is
    // put beside the one it was left at: worldsNow.js; there is no scene here to have set it)
    showWorldsAt(spaceTime(Date.now()));
    const where = shared ? readSaved(saves) : null;
    return where ? shipNow(where, worldsTime()) : null;
  });
  return <MiniMap selected={selected} onSelect={onSelect} interactive ship={ship} />;
}
