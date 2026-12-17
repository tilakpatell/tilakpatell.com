// The stations' measure: how big a station is, and what it holds. Pure. The owner, 2026-12-17: “The big thing I saw
// was scale these are not in scale at all they are so small”, “Especially if space stations are supposed to be with a
// bunch of aliens and atuff”.
//
//   FALCON, DESTROYER: the two hulls a station is read against, metres (src/data/hulls.js's rows)
//   inShips(metres) → { falcons, destroyers }
//   floorOf(rooms) → { total, largest: { name, area } }: the floor a person stands on, m² (a room's decks, its
//     `floors`, each counted, where it says them)
//   volumeOf(rooms) → m³, box by box
//   DENSITY: { busy, free } m² a person, with their source; holds(area, m2) → people
//   sheetSvg({ title, panels: [{ title, max, bars: [{ label, metres }], outlines? }] }) → an SVG: a bar a thing,
//     linear in its panel, each labelled with its metres; outlines, a dashed mark at each length, labelled

import { HULLS } from '../../../src/data/hulls.js';

export const FALCON = HULLS.falcon.metres;
export const DESTROYER = HULLS.destroyer.metres;
export const inShips = (metres) => ({ falcons: metres / FALCON, destroyers: metres / DESTROYER });

const areaOf = (r) => (r.floors?.length ? r.floors.reduce((n, f) => n + f.w * f.d, 0) : r.w * r.d);
export function floorOf(rooms) {
  let largest = { name: null, area: 0 };
  let total = 0;
  for (const r of rooms) {
    const a = areaOf(r);
    total += a;
    if (a > largest.area) largest = { name: r.name ?? r.id, area: a };
  }
  return { total, largest };
}
export const volumeOf = (rooms) => rooms.reduce((n, r) => n + r.w * r.d * r.h, 0);

// John J. Fruin, Pedestrian Planning and Design (1971), walkway levels of service, as the Transit Capacity and
// Quality of Service Manual (TCRP Report 165, 3rd ed., 2013, ch. 10) carries them
export const DENSITY = Object.freeze({
  busy: { m2: 1.4, source: 'Fruin (1971), walkway level of service C/D boundary: 1.4 m² a person, a busy concourse still moving (TCRP Report 165, ch. 10)' },
  free: { m2: 3.3, source: 'Fruin (1971), walkway level of service A: 3.3 m² a person or more, free movement (TCRP Report 165, ch. 10)' },
});
export const holds = (area, m2) => Math.floor(area / m2);

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const metresText = (m) => (m >= 1000 ? Math.round(m).toLocaleString('en-GB') : Number(m.toFixed(2)).toString());
const kmText = (m) => `${Number((m / 1000).toFixed(1))} km`;

export function sheetSvg({ title, panels, width = 1600 }) {
  const left = 24;
  const plot = width - 2 * left;
  const row = 44;
  let y = 56;
  const parts = [`<text x="${left}" y="32" class="t">${esc(title)}</text>`];
  for (const p of panels) {
    const scale = plot / p.max;
    y += 18;
    parts.push(`<text x="${left}" y="${y}" class="p">${esc(p.title)} (linear: the panel is ${metresText(p.max)} m across)</text>`);
    y += 28;
    const top = y;
    const bars = [];
    for (const b of p.bars) {
      const w = Math.max(b.metres * scale, 0.5);
      bars.push(`<text x="${left}" y="${y + 14}" class="l">${esc(b.label)} — ${metresText(b.metres)} m</text>`);
      bars.push(`<rect data-thing="${esc(b.label)}" x="${left}" y="${y + 20}" width="${w.toFixed(3)}" height="16" class="b"/>`);
      y += row;
    }
    for (const o of p.outlines ?? []) {
      const x = left + o * scale;
      parts.push(`<line x1="${x.toFixed(2)}" y1="${top - 6}" x2="${x.toFixed(2)}" y2="${y}" class="o"/><text x="${(x + 4).toFixed(2)}" y="${top - 8}" class="k">${kmText(o)}</text>`);
    }
    parts.push(...bars);
    y += 22;
  }
  const height = y + 8;
  const css = '.t{font:600 22px sans-serif;fill:#111}.p{font:600 15px sans-serif;fill:#333}.l{font:13px sans-serif;fill:#111;paint-order:stroke;stroke:#fff;stroke-width:4px;stroke-linejoin:round}.k{font:12px sans-serif;fill:#a33}.b{fill:#4a6fa5}.o{stroke:#a33;stroke-dasharray:6 4;stroke-width:1.5}';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><style>${css}</style><rect width="100%" height="100%" fill="#fff"/>${parts.join('')}</svg>`;
}
