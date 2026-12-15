// The course console by Home’s orrery (home.js’s `todo`, its sheet in
// homeSheets.jsx): where each world of the home system is from its sun this
// moment, on the bearing the orrery hangs it (home.js’s orreryPlace, from
// systems.js’s worldAt on worldsNow.js’s clock). Pure.
//
//   coursesOf(t) → [{ id, label, kind: 'station' | 'world', bearing, far }]   every world of the home
//     system but Home, the stations first, each as the map has it: label, a page’s, or a giant’s or a
//     rogue’s own name; bearing, whole degrees clockwise from north (the map’s −z), 0…359; far, the
//     map’s units from the sun, whole
//   courseWords({ label, bearing, far }) → 'Projects: bearing 042°, 1,234 out from the sun'

import { WONDERS } from '../../deep';
import { SYSTEMS, systemOf, worldAt } from '../../systems';
import { byId } from '../../universes';

const at = [0, 0, 0];
// (a page’s station or world by its label; a giant or a rogue by its own name, deep.js’s)
const labelOf = (id) => byId(id)?.label ?? WONDERS.find((w) => w.id === id)?.name ?? id;

export function coursesOf(t) {
  const system = SYSTEMS.find((s) => s.worlds.includes('home'));
  if (!system) return [];
  const centre = systemOf('home').ring.centre;
  const out = [];
  for (const id of system.worlds) {
    // (not Home itself, nor Earth it goes round: the middle of the orrery is no course to lay)
    if (id === 'home' || id === 'travel') continue;
    const p = worldAt(id, t, at);
    if (!p) continue;
    const dx = p[0] - centre[0];
    const dz = p[2] - centre[2];
    const bearing = Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360) % 360;
    const kind = byId(id)?.kind === 'core' ? 'station' : 'world';
    out.push({ id, label: labelOf(id), kind, bearing, far: Math.round(Math.hypot(dx, dz)) });
  }
  return out.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'station' ? -1 : 1));
}

export const courseWords = ({ label, bearing, far }) => `${label}: bearing ${String(bearing).padStart(3, '0')}°, ${far.toLocaleString('en-GB')} out from the sun`;
