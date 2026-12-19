// The RV's radio scanner, worked: the places nearest the ship on the map, read off one at a time, each on its own
// frequency, with its bearing off the nose and its rise above the ship's level. Pure: the ship and the map's places
// in, a list out; the distance is the caller's to put in its own measure (the map's: nav.js's formatDistance).
//
//   RADIO: { count (the nearest kept), lo and hi (MHz, the band), step (MHz between channels) }
//   beaconsFrom({ ship: { x, y, z, heading }, places: [{ id, name, at: [x, y, z] }] }) →
//     [{ id, name, dist, bearing (degrees, 0 dead ahead, clockwise), rise (degrees), freq (MHz) }], nearest first
//   freqOf(id) → MHz, the place's own channel in the band
//   bearingOf(ship, at) → degrees 0…360: heading h looks along (−sin h, −cos h), the right is clockwise
//   tune(index, n, dir) → the next channel's index, round the list
//   readout(beacon) → { name, freq: '121.450 MHz', bearing: '042°', rise: '+12°' }

export const RADIO = Object.freeze({ count: 6, lo: 118, hi: 137, step: 0.025 });

const DEG = 180 / Math.PI;

export function freqOf(id) {
  let h = 2166136261;
  for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const channels = Math.round((RADIO.hi - RADIO.lo) / RADIO.step);
  return RADIO.lo + ((h >>> 0) % channels) * RADIO.step;
}

export function bearingOf(ship, at) {
  const h = Number.isFinite(ship?.heading) ? ship.heading : 0;
  const dx = at[0] - (ship?.x ?? 0);
  const dz = at[2] - (ship?.z ?? 0);
  const ahead = -Math.sin(h) * dx - Math.cos(h) * dz;
  const side = Math.cos(h) * dx - Math.sin(h) * dz;
  const b = Math.atan2(side, ahead) * DEG;
  return (b + 360) % 360;
}

export function beaconsFrom({ ship = null, places = [] } = {}) {
  if (!ship) return [];
  const out = [];
  for (const p of places ?? []) {
    if (!p?.at || !p.name) continue;
    const dx = p.at[0] - ship.x;
    const dy = p.at[1] - ship.y;
    const dz = p.at[2] - ship.z;
    const flat = Math.hypot(dx, dz);
    out.push({ id: p.id, name: p.name, dist: Math.hypot(flat, dy), bearing: bearingOf(ship, p.at), rise: Math.atan2(dy, flat) * DEG, freq: freqOf(p.id ?? p.name) });
  }
  return out.sort((a, b) => a.dist - b.dist).slice(0, RADIO.count);
}

export const tune = (index, n, dir = 1) => (n > 0 ? (((Math.trunc(index) || 0) + (dir < 0 ? -1 : 1)) % n + n) % n : 0);

const pad3 = (n) => String(Math.round(n) % 360).padStart(3, '0');
export function readout(b) {
  if (!b) return null;
  const r = Math.round(b.rise);
  return { name: b.name, freq: `${b.freq.toFixed(3)} MHz`, bearing: `${pad3(b.bearing)}°`, rise: `${r >= 0 ? '+' : '−'}${Math.abs(r)}°` };
}
