// The loading screen's pictures, drawn as SVG paths by code (./DickanshLoading.jsx):
// no file to fetch, a few hundred bytes of numbers. The gopuram at dusk (a
// tiered tower of seven storeys, each with its row of niches, a barrel roof
// and five kalasams on top, the compound wall either side), the kolam drawn
// a stroke at a time round its grid of dots, and the marigold garland's
// swags and drops across the top. Pure: each returns plain data the
// component draws.

const f = (n) => Math.round(n * 10) / 10;

// The gopuram's outline, centred on x = 0 with its foot at y = 0 (up is
// negative, as SVG's is): one closed path for the tower, and the doorway.
export function gopuram({ base = 220, height = 330, storeys = 7 } = {}) {
  const left = [];
  const plinth = 58; // the stone base, upright before the storeys narrow
  left.push([-base / 2, 0], [-base / 2, -plinth]);
  const top = 0.36 * base; // the width under the roof
  const rise = (height - plinth - 52) / storeys;
  for (let i = 0; i < storeys; i++) {
    const w0 = base - ((base - top) * i) / storeys;
    const w1 = base - ((base - top) * (i + 1)) / storeys;
    const y0 = -plinth - rise * i;
    // each storey's cornice juts out, then steps in to the next
    left.push([-w0 / 2 - 6, y0 - 2], [-w0 / 2 - 6, y0 - 7], [-w1 / 2 + 2, y0 - rise + 4], [-w1 / 2, y0 - rise]);
  }
  // the barrel roof (shala) across the top, its ends curled up
  const yr = -plinth - rise * storeys;
  const half = top / 2 + 10;
  left.push([-half, yr], [-half - 6, yr - 18]);
  const right = left.map(([x, y]) => [-x, y]).reverse();
  let d = `M${left.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L')}`;
  d += ` C${f(-half + 4)} ${f(yr - 44)} ${f(half - 4)} ${f(yr - 44)} ${f(half + 6)} ${f(yr - 18)}`;
  d += ` L${right.slice(1).map(([x, y]) => `${f(x)} ${f(y)}`).join(' L')} Z`;
  // five kalasams along the ridge, the middle one tallest
  const kalasams = [-2, -1, 0, 1, 2].map((k) => ({ x: f((k * top) / 5.2), y: f(yr - 36 + Math.abs(k) * 3), h: k === 0 ? 22 : 16 }));
  // the niches: a row of lit openings across each storey
  const niches = [];
  for (let i = 0; i < storeys; i++) {
    const w = base - ((base - top) * (i + 0.5)) / storeys;
    const y = -plinth - rise * (i + 0.55);
    const n = i < 3 ? 5 : i < 5 ? 3 : 1;
    for (let k = 0; k < n; k++) niches.push({ x: f((k - (n - 1) / 2) * (w / (n + 0.6))), y: f(y), w: f(Math.max(5, rise * 0.34)), h: f(rise * 0.5) });
  }
  const door = { w: f(base * 0.2), h: f(plinth * 0.86) };
  return { d, kalasams, niches, door, height: f(-yr + 50) };
}

// A kolam: a grid of dots (pulli) and the strokes drawn round them, in the
// order they're drawn. Centred on 0, radius 100.
export function kolam() {
  const dots = [];
  for (let r = -3; r <= 3; r++) for (let c = -3; c <= 3; c++) if (Math.abs(r) + Math.abs(c) <= 4) dots.push({ x: c * 20, y: r * 20 });
  const ring = (r) => `M${r} 0 A${r} ${r} 0 1 1 ${-r} 0 A${r} ${r} 0 1 1 ${r} 0 Z`;
  // a rose of `k` petals, r = a·|cos(kθ/2)|, as one line round
  const rose = (a, k, turn = 0, steps = 240) => {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const r = a * Math.abs(Math.cos((k * t) / 2));
      pts.push(`${f(Math.cos(t + turn) * r)} ${f(Math.sin(t + turn) * r)}`);
    }
    return `M${pts.join(' L')}`;
  };
  // petals looped round the outer dots, each a teardrop out from the middle
  const petals = (n, r0, r1, wide) => {
    let d = '';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const [pc, ps] = [-s, c];
      const x0 = c * r0;
      const y0 = s * r0;
      const x1 = c * r1;
      const y1 = s * r1;
      d += `M${f(x0)} ${f(y0)} C${f(x0 + pc * wide + c * 20)} ${f(y0 + ps * wide + s * 20)} ${f(x1 + pc * wide * 0.8)} ${f(y1 + ps * wide * 0.8)} ${f(x1)} ${f(y1)} C${f(x1 - pc * wide * 0.8)} ${f(y1 - ps * wide * 0.8)} ${f(x0 - pc * wide + c * 20)} ${f(y0 - ps * wide + s * 20)} ${f(x0)} ${f(y0)} `;
    }
    return d.trim();
  };
  // a square turned, its sides bowed in round the dots
  const diamond = (r) => {
    const p = [0, 1, 2, 3].map((i) => [Math.cos((i * Math.PI) / 2) * r, Math.sin((i * Math.PI) / 2) * r]);
    return `M${f(p[0][0])} ${f(p[0][1])} ${p.map((_, i) => {
      const [a, b] = [p[(i + 1) % 4], p[i]];
      return `Q${f((a[0] + b[0]) * 0.22)} ${f((a[1] + b[1]) * 0.22)} ${f(a[0])} ${f(a[1])}`;
    }).join(' ')} Z`;
  };
  const strokes = [ring(94), petals(8, 46, 90, 13), rose(70, 4, Math.PI / 4), diamond(60), petals(8, 10, 38, 7), ring(12)];
  return { dots, strokes };
}

// The marigold garland across the top: `swags` hung between hooks across a
// width of 1200, and a drop of flowers under each hook. Each flower { x, y,
// r, tone: 0 orange, 1 yellow }; each leaf { x, y, turn } where a swag hangs.
export function garland({ width = 1200, swags = 4, sag = 58, top = 6, step = 15 } = {}) {
  const flowers = [];
  const leaves = [];
  const span = width / swags;
  let n = 0;
  for (let s = 0; s < swags; s++) {
    const x0 = s * span;
    const count = Math.round(span / step);
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      flowers.push({ x: f(x0 + u * span), y: f(top + 4 * sag * u * (1 - u)), r: 8.5, tone: n++ % 3 === 2 ? 1 : 0 });
    }
  }
  for (let s = 0; s <= swags; s++) {
    const x = s * span;
    for (let k = 0; k < 5; k++) flowers.push({ x: f(x), y: f(top + 14 + k * 14), r: 7.5 - k * 0.5, tone: k % 2 });
    leaves.push({ x: f(x), y: f(top + 88), turn: 0 });
  }
  return { flowers, leaves };
}
