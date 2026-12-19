// The same stamped panels for the pilot and gunner on either renderer.
// All three maps share one layout. Colour is sRGB; the finish is linear,
// with roughness in green and exposed metal in blue (glTF's convention).
import { Color } from 'three';

// The coat a plate at a time, as the finish map's bytes (green roughness,
// blue metal: three reads them there, glTF's packing). Metal is binary: the
// enamel is paint, so a dielectric, its blue 0 (GRAPHICS.md, "paint is not
// metal"), and so are its grain, its drips and its grime; a satin that the weather
// roughens and grime roughens more towards the plate's foot. Bare metal
// shows only where the coat is worn through, at the scuffs along a panel's
// lip, in the seam's bottom and on the fasteners' heads: smooth and fully
// metal (255), so the worn edges catch the light the paint round them does
// not, and a painted plate never reads greasy (no part-metal byte between).
//   COAT: the satin's roughness from a fresh plate to a weathered one, what
//     grime adds, the paint's metal fresh and grimed, and the bare metal's
//   plateCoat(weather, grime) → { satin, grimeRough, metal, grimeMetal }  (bytes)
export const COAT = Object.freeze({
  satin: Object.freeze([92, 182]),
  grime: 56,
  metal: Object.freeze([0, 0]),
  grimeMetal: 0,
  bare: Object.freeze({ rough: 70, metal: 255 }),
});

export function plateCoat(weather, grime) {
  const satin = Math.round(COAT.satin[0] + weather * (COAT.satin[1] - COAT.satin[0]));
  const grimeRough = Math.min(220, Math.round(satin + grime * COAT.grime));
  const metal = Math.round(COAT.metal[0] + (1 - weather) * (COAT.metal[1] - COAT.metal[0]));
  return { satin, grimeRough, metal, grimeMetal: Math.min(metal, COAT.grimeMetal) };
}

export function paintPlates(painted, rng, { base = '#8b8a84', size = 512, cols = 4, rows = 3, seam = 0.55, rivets = true, grime = 0.35, scuffs = 40, seed = 3 } = {}) {
  const random = rng(seed);
  const plates = [];
  const screws = [];
  const scratches = [];
  const grains = [];
  const drips = [];
  for (let j = 0; j < rows; j++) {
    const widths = Array.from({ length: cols }, () => 0.72 + random() * 0.56);
    const span = widths.reduce((a, b) => a + b, 0);
    const y = (size * j) / rows;
    const h = size / rows;
    let x = 0;
    for (const width of widths) {
      const w = (size * width) / span;
      const tone = 0.78 + random() * 0.38;
      const weather = random();
      const horizontal = random() < 0.7;
      plates.push({ x, y, w, h, tone, weather, horizontal });
      const grainCount = 10 + Math.floor(random() * 8);
      for (let k = 0; k < grainCount; k++) {
        grains.push({
          x: x + 2 + random() * Math.max(1, w - 4),
          y: y + 2 + random() * Math.max(1, h - 4),
          len: (horizontal ? w : h) * (0.25 + random() * 0.6),
          horizontal,
          light: random() < 0.5,
          strength: 0.3 + random() * 0.7,
        });
      }
      const dripCount = Math.floor(random() * 3.5);
      for (let k = 0; k < dripCount; k++) {
        drips.push({
          x: x + 4 + random() * Math.max(1, w - 8),
          y: y + 1,
          w: 0.9 + random() * 1.4,
          len: 6 + random() * Math.min(26, h * 0.35),
          alpha: (0.14 + random() * 0.28) * Math.max(0.25, grime),
        });
      }
      if (rivets) {
        const gaps = Math.max(1, Math.round(w / 56));
        for (let n = 0; n <= gaps; n++) {
          for (const sy of [y + 5, y + h - 5]) screws.push([x + 5 + ((w - 10) * n) / gaps, sy]);
        }
      }
      x += w;
    }
  }

  // Abrasion follows a removable panel's lip. Leave most of the coating intact.
  for (let i = 0; i < scuffs; i++) {
    const p = plates[Math.floor(random() * plates.length)];
    const horizontal = random() < 0.66;
    const len = Math.min(horizontal ? p.w : p.h, 32) * (0.10 + random() * 0.57);
    const inset = 1.7 + random() * 2;
    let x = p.x + (p.w - len) * random();
    let y = p.y + (p.h - len) * random();
    if (horizontal) y = p.y + (random() < 0.5 ? inset : p.h - inset);
    else x = p.x + (random() < 0.5 ? inset : p.w - inset);
    scratches.push([x, y, horizontal ? len : 0.85, horizontal ? 0.85 : len]);
  }

  function fasteners(g, radius) {
    for (const [x, y] of screws) {
      g.beginPath();
      g.arc(x, y, radius, 0, Math.PI * 2);
      g.fill();
    }
  }
  function edges(g, width) {
    g.lineWidth = width;
    for (const { x, y, w, h } of plates) g.strokeRect(x + width / 2, y + width / 2, w - width, h - width);
  }
  function wornEdges(g) {
    for (const [x, y, w, h] of scratches) g.fillRect(x, y, w, h);
  }

  const enamel = new Color(base);
  const map = painted(size, size, (g) => {
    for (const { x, y, w, h, tone, weather } of plates) {
      g.fillStyle = '#' + enamel.clone().multiplyScalar(tone).getHexString();
      g.fillRect(x, y, w, h);
      const dust = g.createLinearGradient(x, y + h * 0.55, x, y + h);
      dust.addColorStop(0, 'rgba(35,28,21,0)');
      dust.addColorStop(1, `rgba(35,28,21,${grime * weather * 0.75})`);
      g.fillStyle = dust;
      g.fillRect(x, y, w, h);
    }
    for (const gr of grains) {
      g.fillStyle = gr.light ? `rgba(255,255,255,${0.035 * gr.strength})` : `rgba(0,0,0,${0.045 * gr.strength})`;
      g.fillRect(gr.x, gr.y, gr.horizontal ? gr.len : 0.9, gr.horizontal ? 0.9 : gr.len);
    }
    for (const d of drips) {
      const streak = g.createLinearGradient(d.x, d.y, d.x, d.y + d.len);
      streak.addColorStop(0, `rgba(18,15,12,${d.alpha})`);
      streak.addColorStop(1, 'rgba(18,15,12,0)');
      g.fillStyle = streak;
      g.fillRect(d.x, d.y, d.w, d.len);
    }
    g.strokeStyle = `rgba(15,16,17,${seam})`;
    edges(g, 1.7);
    g.fillStyle = '#adb0ae';
    wornEdges(g);
    g.fillStyle = 'rgba(20,22,24,0.72)';
    fasteners(g, 2.35);
    g.fillStyle = '#909296';
    fasteners(g, 1.55);
    g.fillStyle = '#38393a';
    for (const [x, y] of screws) g.fillRect(x - 1.1, y - 0.4, 2.2, 0.8);
  });

  const bump = painted(size, size, (g) => {
    g.fillStyle = '#aaa';
    g.fillRect(0, 0, size, size);
    for (const gr of grains) {
      g.fillStyle = gr.light ? 'rgba(210,210,210,0.22)' : 'rgba(120,120,120,0.22)';
      g.fillRect(gr.x, gr.y, gr.horizontal ? gr.len : 0.9, gr.horizontal ? 0.9 : gr.len);
    }
    g.strokeStyle = '#565656';
    edges(g, 2.5);
    g.strokeStyle = '#282828';
    edges(g, 1.2);
    g.fillStyle = '#505050';
    wornEdges(g);
    g.fillStyle = '#505050';
    fasteners(g, 2.35);
    g.fillStyle = '#bbb';
    fasteners(g, 1.55);
  }, { srgb: false });

  const rough = painted(size, size, (g) => {
    for (const { x, y, w, h, weather } of plates) {
      const { satin, grimeRough, metal, grimeMetal } = plateCoat(weather, grime);
      const falloff = g.createLinearGradient(x, y + h * 0.55, x, y + h);
      falloff.addColorStop(0, `rgb(0,${satin},${metal})`);
      falloff.addColorStop(1, `rgb(0,${grimeRough},${grimeMetal})`);
      g.fillStyle = falloff;
      g.fillRect(x, y, w, h);
    }
    for (const gr of grains) {
      // (a light grain is the coat polished thin, a dark one dulled: neither is bare)
      const gVal = gr.light ? 98 : 168;
      // (drawn over the coat at a part alpha: blue 0, so it blends no metal in)
      g.fillStyle = `rgba(0,${gVal},0,0.35)`;
      g.fillRect(gr.x, gr.y, gr.horizontal ? gr.len : 0.9, gr.horizontal ? 0.9 : gr.len);
    }
    for (const d of drips) {
      const streak = g.createLinearGradient(d.x, d.y, d.x, d.y + d.len);
      streak.addColorStop(0, 'rgba(0,198,0,0.8)');
      streak.addColorStop(1, 'rgba(0,198,0,0)');
      g.fillStyle = streak;
      g.fillRect(d.x, d.y, d.w, d.len);
    }
    g.strokeStyle = 'rgb(0,218,0)';
    edges(g, 1.7);
    g.strokeStyle = `rgb(0,110,${COAT.bare.metal})`;
    edges(g, 0.7);
    g.fillStyle = `rgb(0,${COAT.bare.rough},${COAT.bare.metal})`;
    wornEdges(g);
    g.fillStyle = `rgb(0,${COAT.bare.rough + 14},${COAT.bare.metal})`;
    fasteners(g, 1.55);
  }, { srgb: false });
  return { map, bump, rough };
}
