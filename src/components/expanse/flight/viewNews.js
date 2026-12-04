// Which view the flight is in (lib/viewMode: the chase behind the ship or
// the walker, or from the seat and out of their eyes), between the world
// and the HUD: V in the world and the Menu's item on the HUD both turn it,
// the world reads it each step and the item says it. A tiny store, as
// ./lifeNews.js is, since the world lives outside React; it is kept nowhere,
// and a flight begun puts it back behind (module.js's create).
//
//   firstNow() → whether it is first person; setFirst(on); turn(); listen(fn) → unlisten

let first = false;
const ears = new Set();

export const firstNow = () => first;

export function setFirst(on) {
  if (first === Boolean(on)) return;
  first = Boolean(on);
  for (const fn of ears) fn();
}

export const turn = () => setFirst(!first);

export function listen(fn) {
  ears.add(fn);
  return () => ears.delete(fn);
}
