/* global document, window */
// The nav map's chart, read in a browser check: is the ship's marker on it,
// on its stage (a circle till the star chart), and what does the readout under it say. Any check that
// flies somewhere calls it at each step (navmap-check.mjs does, and the
// endless universe's flight check does through ./endless-map.mjs's onChart):
//   const { drawn, inside, edge, readout } = await shipOnChart(page)
// It presses M if the map isn't open, waits for the marker, and closes the
// map again with Escape if it opened it.
//
// And the ship taken to a generated system anywhere, nine sectors off or a
// wormhole's throw away, so a check can look at the chart there:
//   const { id, name, at, reach, span } = await toSystem(page, 'E:9,0:0', { inside })
// When the id's sector isn't loaded round the ship, it teleports into that
// sector first (sectorStop: a quarter of a sector up from its middle), and
// waits till lane 2 has loaded it and lane 3's resolver finds the system.
// Then it parks the ship by the system (systemStop: on +z outside its zone,
// facing the star; with inside, half its span in, where the holder is the
// system's) and waits till the ship is there. It throws at once on an id
// that names no system (a sector's, a body's or a wonder's: it parks by a
// system's span), and when the system never comes (60 s).
import { SECTOR, parseSpaceId, sectorCentre } from '../../src/lib/space/address.js';

export function sectorStop(id) {
  const p = parseSpaceId(id);
  if (!p) return null;
  const [x, y, z] = sectorCentre(p.sx, p.sy, p.sz);
  return { key: p.key, at: [x, y + SECTOR / 4, z] };
}
export const systemStop = ({ at, span }, { inside = false } = {}) => [at[0], at[1], at[2] + (inside ? span / 2 : span + 1500)];

// (the ship within 50 of a point)
const shipAt = (page, at, timeout) =>
  page.waitForFunction(
    ([x, y, z]) => {
      const s = window.__universe().ship;
      return Boolean(s) && Math.hypot(s.x - x, s.y - y, s.z - z) <= 50;
    },
    at,
    { polling: 500, timeout },
  );

// (a system's id: its sector and its number, and no planet, moon or wonder)
const systemId = (p) => p.system !== undefined && p.planet === undefined && p.moon === undefined && p.wonder === undefined;

export async function toSystem(page, id, { inside = false, timeout = 60000 } = {}) {
  const stop = sectorStop(id);
  if (!stop) throw new Error(`toSystem: ${id} is not a place’s id`);
  if (!systemId(parseSpaceId(id))) throw new Error(`toSystem: ${id} is not a system’s id`);
  const loaded = await page.evaluate((key) => window.__universeDebug.expanse.sectors().has(key), stop.key);
  if (!loaded) {
    await page.evaluate(([x, y, z]) => window.__universeDebug.teleport(x, y, z, 0, 0), stop.at);
    await shipAt(page, stop.at, timeout);
  }
  await page.waitForFunction(([key, id]) => window.__universeDebug.expanse.sectors().has(key) && Boolean(window.__universeDebug.places.resolve(id)), [stop.key, id], { polling: 500, timeout });
  // (these five only: a Destination's rows carry bigint seeds, which can't come back from the page)
  const sys = await page.evaluate((id) => {
    const d = window.__universeDebug.places.resolve(id);
    return { id: d.id, name: d.name, at: [...d.at], reach: d.reach, span: d.span ?? d.src.row.reach };
  }, id);
  const park = systemStop(sys, { inside });
  await page.evaluate(([x, y, z]) => window.__universeDebug.teleport(x, y, z, 0, 0), park);
  await shipAt(page, park, timeout);
  return sys;
}

export async function shipOnChart(page, { timeout = 60000 } = {}) {
  const opened = !(await page.$('.navmap'));
  if (opened) {
    await page.keyboard.press('m');
    await page.waitForSelector('.navmap', { timeout });
  }
  await page.waitForSelector('.navmap-ship', { timeout }).catch(() => null);
  const out = await page.evaluate(() => {
    const ship = document.querySelector('.navmap-ship');
    const chart = document.querySelector('.navmap-chart')?.getBoundingClientRect();
    const readout = document.querySelector('.navmap-readout')?.textContent ?? null;
    if (!ship || !chart) return { drawn: false, inside: false, edge: false, readout };
    const b = ship.querySelector('.navmap-ship-halo').getBoundingClientRect();
    // (inside: on the stage, the chart's whole box, since 2026-11-30; it was a circle)
    const x = b.left + b.width / 2;
    const y = b.top + b.height / 2;
    return { drawn: true, inside: x >= chart.left - 2 && x <= chart.right + 2 && y >= chart.top - 2 && y <= chart.bottom + 2, edge: ship.hasAttribute('data-edge'), readout };
  });
  if (opened) {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.navmap'), null, { timeout }).catch(() => null);
  }
  return out;
}

// where the ship's marker is from the chart's focus, in px (null with none):
// the point the chart is centred on, which the stage says in data-focus (the
// panels over it leave its middle elsewhere), or its middle without one
export const shipFromMiddle = (page) =>
  page.evaluate(() => {
    const ship = document.querySelector('.navmap-ship .navmap-ship-halo');
    const el = document.querySelector('.navmap-chart');
    const chart = el?.getBoundingClientRect();
    if (!ship || !chart) return null;
    const b = ship.getBoundingClientRect();
    const [fx, fy] = el.dataset.focus?.split(',').map(Number) ?? [chart.width / 2, chart.height / 2];
    return [b.left + b.width / 2 - (chart.left + fx), b.top + b.height / 2 - (chart.top + fy)];
  });

// the readout's sector for a point, as the chart writes it (lib/space/address.js's 120,000 cubes)
export const sectorWords = ({ x, y, z }) => `Sector ${[x, y ?? 0, z].map((v) => String(Math.round(v / 120000) + 0).replace('-', '−')).join(', ')} · `;
