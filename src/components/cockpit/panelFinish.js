// The same stamped panels for the pilot and gunner on either renderer.
// All three maps share one layout. Colour is sRGB; the finish is linear,
// with roughness in green and exposed metal in blue (glTF's convention).
import { Color } from 'three';

export function paintPlates(painted, rng, { base = '#8b8a84', size = 512, cols = 4, rows = 3, seam = 0.55, rivets = true, grime = 0.35, scuffs = 40, seed = 3 } = {}) {
  const random = rng(seed);
  const plates = [];
  const screws = [];
  const scratches = [];
  for (let j = 0; j < rows; j++) {
    const widths = Array.from({ length: cols }, () => 0.72 + random() * 0.56);
    const span = widths.reduce((a, b) => a + b, 0);
    const y = (size * j) / rows;
    const h = size / rows;
    let x = 0;
    for (const width of widths) {
      const w = (size * width) / span;
      const tone = 0.9 + random() * 0.18;
      const weather = random();
      plates.push({ x, y, w, h, tone, weather });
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
    scratches.push([x, y, horizontal ? len : 0.8, horizontal ? 0.8 : len]);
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
    g.strokeStyle = `rgba(15,16,17,${seam})`;
    edges(g, 1.7);
    g.fillStyle = '#989794';
    wornEdges(g);
    g.fillStyle = 'rgba(20,22,24,0.72)';
    fasteners(g, 2.35);
    g.fillStyle = '#858586';
    fasteners(g, 1.55);
    g.fillStyle = '#38393a';
    for (const [x, y] of screws) g.fillRect(x - 1.1, y - 0.4, 2.2, 0.8);
  });

  const bump = painted(size, size, (g) => {
    g.fillStyle = '#aaa';
    g.fillRect(0, 0, size, size);
    g.strokeStyle = '#565656';
    edges(g, 2.5);
    g.strokeStyle = '#282828';
    edges(g, 1.2);
    g.fillStyle = '#505050';
    fasteners(g, 2.35);
    g.fillStyle = '#bbb';
    fasteners(g, 1.55);
  }, { srgb: false });

  const rough = painted(size, size, (g) => {
    for (const { x, y, w, h, weather } of plates) {
      const satin = Math.round(128 + weather * 34);
      const falloff = g.createLinearGradient(x, y + h * 0.55, x, y + h);
      falloff.addColorStop(0, `rgb(0,${satin},0)`);
      falloff.addColorStop(1, `rgb(0,${Math.round(satin + grime * 60)},0)`);
      g.fillStyle = falloff;
      g.fillRect(x, y, w, h);
    }
    g.strokeStyle = 'rgb(0,220,0)';
    edges(g, 1.7);
    g.fillStyle = 'rgb(0,95,245)';
    wornEdges(g);
    g.fillStyle = 'rgb(0,112,250)';
    fasteners(g, 1.55);
  }, { srgb: false });
  return { map, bump, rough };
}
