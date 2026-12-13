// The keys at Bilbo's desk in Bag End (./Reading.jsx, ./bagend/), pure:
// which of the desk's calls a key makes (../redbook/module.js's world),
// given what the panel last heard (`reading`: the Ring, the stone, the view).
//
//   deskKey(desk, key, reading, stand) → true when the key was the desk's:
//     ← → turn, R the Ring (held: put it on), F into the fire, P the Palantír,
//     L look round, W the window, B the book, Esc back a step (then stand up)

export function deskKey(desk, k, r, stand) {
  if (!desk) return false;
  const view = r?.view ?? 'book';
  const ring = r?.ring ?? {};
  const turn = k === 'ArrowLeft' || k === 'PageUp' ? -1 : k === 'ArrowRight' || k === 'PageDown' ? 1 : 0;
  if (turn) desk.turn(turn);
  else if (k === 'r' || k === 'R') ring.held ? desk.wearRing(true) : desk.wearRing();
  else if ((k === 'f' || k === 'F') && ring.held) desk.ringToFire();
  else if (k === 'p' || k === 'P') desk.holdStone();
  else if (k === 'l' || k === 'L') desk.setView(view === 'look' ? 'book' : 'look');
  else if (k === 'w' || k === 'W') desk.setView(view === 'window' ? 'book' : 'window');
  else if (k === 'b' || k === 'B') desk.setView('book');
  else if (k === 'Escape') {
    if (r?.stone) desk.holdStone(false);
    else if (ring.held) desk.holdRing(false);
    else if (view !== 'book') desk.setView('book');
    else stand();
  } else return false;
  return true;
}
