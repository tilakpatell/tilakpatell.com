// Textures for the 3D Death Star, painted at start on canvases (no image
// downloads). The plating is drawn twice in step: once in colour and once as
// a height field, and the height becomes a normal map, so panel edges,
// insets, vents, rivets and pipes catch the light as real relief.
import { heightToNormal } from '../../lib/texture';
import { seeded } from '../../lib/seeded';

export { heightToNormal };

const rng = (seed) => seeded(seed >>> 0 || 1);

const canvas = (w, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
const grey = (v) => {
  const n = Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${n},${n},${n})`;
};
const tone = (v, blue = 6) => `rgb(${Math.round(v)},${Math.round(v + blue * 0.4)},${Math.round(v + blue)})`;

// Station plating: `kind` 'surface' (big plates, some windows) or 'wall' (the
// trench's sides: denser, with vents and pipe runs).
export function paintPlating({ seed = 1, size = 1024, kind = 'surface' } = {}) {
  const rand = rng(seed);
  const color = canvas(size);
  const height = canvas(size);
  const lit = canvas(size);
  const c = color.getContext('2d');
  const hgt = height.getContext('2d');
  const l = lit.getContext('2d');
  const k = size / 512;
  const cells = 8;
  const cell = size / cells;
  const wall = kind === 'wall';

  // both maps at once: a rectangle at a height, in a colour
  const box = (x, y, w, h, z, col) => {
    hgt.fillStyle = grey(z * 255);
    hgt.fillRect(x, y, w, h);
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };
  // a raised plate with a lit top-left lip and a shadowed bottom-right one
  const plate = (x, y, w, h, z, v) => {
    box(x, y, w, h, z, tone(v));
    const e = Math.max(1, 1.5 * k);
    c.fillStyle = tone(v + 18);
    c.fillRect(x, y, w, e);
    c.fillRect(x, y, e, h);
    c.fillStyle = tone(v - 22);
    c.fillRect(x, y + h - e, w, e);
    c.fillRect(x + w - e, y, e, h);
  };
  // a pipe across: a rounded height profile, light along its top
  const pipe = (x, y, w, h, v) => {
    for (let i = 0; i < h; i++) {
      const p = Math.sin((i / Math.max(1, h - 1)) * Math.PI);
      hgt.fillStyle = grey((0.55 + p * 0.35) * 255);
      hgt.fillRect(x, y + i, w, 1);
      c.fillStyle = tone(v - 20 + p * 46, 10);
      c.fillRect(x, y + i, w, 1);
    }
  };

  // the seams under everything
  box(0, 0, size, size, 0.18, tone(34, 4));
  l.fillStyle = '#000';
  l.fillRect(0, 0, size, size);

  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      const x = i * cell;
      const y = j * cell;
      const gap = 2.5 * k;
      const v = 74 + rand() * 38 - (wall ? 8 : 0);
      plate(x + gap, y + gap, cell - gap * 2, cell - gap * 2, 0.55 + rand() * 0.08, v);
      const r = rand();
      const pad = cell * 0.14;
      if (r < 0.2) {
        // an inset hatch
        const w = cell * (0.35 + rand() * 0.35);
        const h = cell * (0.25 + rand() * 0.35);
        const ix = x + pad + rand() * (cell - w - pad * 2);
        const iy = y + pad + rand() * (cell - h - pad * 2);
        box(ix, iy, w, h, 0.38, tone(v - 26));
        box(ix + 2 * k, iy + 2 * k, w - 4 * k, 1.5 * k, 0.32, tone(v - 40));
      } else if (r < 0.42) {
        // a raised block
        const w = cell * (0.25 + rand() * 0.4);
        const h = cell * (0.2 + rand() * 0.4);
        plate(x + pad + rand() * (cell - w - pad * 2), y + pad + rand() * (cell - h - pad * 2), w, h, 0.78, v + 10);
      } else if (r < (wall ? 0.66 : 0.54)) {
        // a vent: slats
        const w = cell * (0.4 + rand() * 0.4);
        const n = 4 + Math.floor(rand() * 5);
        const sh = (cell * 0.5) / n;
        const vx = x + (cell - w) / 2;
        const vy = y + cell * 0.25;
        box(vx - k, vy - k, w + 2 * k, sh * n + 2 * k, 0.3, tone(28));
        for (let s = 0; s < n; s++) box(vx, vy + s * sh, w, sh * 0.55, 0.62, tone(v - 12));
      } else if (r < 0.62) {
        // a grid of small squares
        const n = 3;
        const s = cell * 0.13;
        for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) plate(x + pad + a * s * 1.6, y + pad + b * s * 1.6, s, s, 0.7, v - 6);
      }
      // rivets at the plate's corners, on some
      if (rand() < 0.35) {
        const rr = 1.6 * k;
        for (const [ax, ay] of [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88]]) {
          hgt.fillStyle = grey(0.85 * 255);
          hgt.beginPath();
          hgt.arc(x + cell * ax, y + cell * ay, rr, 0, Math.PI * 2);
          hgt.fill();
          c.fillStyle = tone(v + 26);
          c.beginPath();
          c.arc(x + cell * ax, y + cell * ay, rr, 0, Math.PI * 2);
          c.fill();
        }
      }
      // lit windows, a few
      if (rand() < (wall ? 0.12 : 0.16)) {
        const n = 1 + Math.floor(rand() * 4);
        const wy = y + cell * (0.2 + rand() * 0.6);
        for (let s = 0; s < n; s++) {
          const wx = x + cell * 0.18 + s * cell * 0.16;
          const ww = cell * 0.09;
          const wh = cell * 0.05;
          box(wx, wy, ww, wh, 0.4, tone(22));
          l.fillStyle = rand() < 0.75 ? '#ffd9a0' : '#bcd8ff';
          l.fillRect(wx, wy, ww, wh);
        }
      }
    }
  }
  // pipe runs along the trench walls
  if (wall) {
    for (const py of [0.3, 0.62]) {
      if (rand() < 0.8) pipe(0, size * py, size, Math.round(cell * 0.16), 96);
    }
  }
  // grime: soft blotches darken the colour a little, unevenly
  c.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 160; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const gr = (20 + rand() * 90) * k;
    const grad = c.createRadialGradient(gx, gy, 0, gx, gy, gr);
    const a = 0.08 + rand() * 0.14;
    grad.addColorStop(0, `rgba(70,64,60,${a})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = grad;
    c.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
  }
  c.globalCompositeOperation = 'source-over';

  // the normal map from the height, and roughness: seams and vents rougher
  const hd = hgt.getImageData(0, 0, size, size).data;
  const normal = canvas(size);
  const nctx = normal.getContext('2d');
  const nimg = nctx.createImageData(size, size);
  nimg.data.set(heightToNormal(hd, size, size, 3.2 * (size / 1024) + 1.2));
  nctx.putImageData(nimg, 0, 0);
  const rough = canvas(size);
  const rctx = rough.getContext('2d');
  const rimg = rctx.createImageData(size, size);
  for (let i = 0; i < hd.length; i += 4) {
    const r = 255 - hd[i] * 0.55;
    rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = Math.max(110, Math.min(250, r));
    rimg.data[i + 3] = 255;
  }
  rctx.putImageData(rimg, 0, 0);
  return { color, normal, rough, lit };
}

// Yavin: a banded gas giant, stretched round a sphere.
export function paintGasGiant({ seed = 3, w = 1024, h = 512, palette: given = null } = {}) {
  const rand = rng(seed);
  const cv = canvas(w, h);
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(w, h);
  const bands = Array.from({ length: 14 }, () => ({ f: 2 + rand() * 18, p: rand() * 6, a: rand() }));
  const palette = given ?? [
    [196, 140, 92],
    [228, 186, 138],
    [168, 112, 74],
    [214, 162, 116],
    [140, 92, 64],
  ];
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      let s = v * 9;
      for (const b of bands) s += Math.sin(u * Math.PI * 2 * Math.round(b.f / 4 + 1) + b.p + v * b.f) * 0.06 * b.a;
      const t = ((s % palette.length) + palette.length) % palette.length;
      const i0 = Math.floor(t);
      const f = t - i0;
      const c0 = palette[i0];
      const c1 = palette[(i0 + 1) % palette.length];
      const i = (y * w + x) * 4;
      img.data[i] = c0[0] + (c1[0] - c0[0]) * f;
      img.data[i + 1] = c0[1] + (c1[1] - c0[1]) * f;
      img.data[i + 2] = c0[2] + (c1[2] - c0[2]) * f;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// A soft round dot, for stars.
export function starSprite(size = 64) {
  const cv = canvas(size);
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return cv;
}

// The whole station as the films show it from afar: an even, dark hull grey
// (a touch blue-green, as ILM painted it), divided like a globe into bands
// of latitude and sectors along the meridians, so from across the scene it
// reads as fine surface detail rather than tiles. Painted equirectangular
// (longitude across, latitude down), with a height for relief and a scatter
// of lights for the night side.
export function paintStation({ seed = 4, w = 2048, h = 1024 } = {}) {
  const rand = rng(seed);
  const color = canvas(w, h);
  const height = canvas(w, h);
  const lit = canvas(w, h);
  const c = color.getContext('2d');
  const hc = height.getContext('2d');
  const l = lit.getContext('2d');
  const k = w / 2048;
  c.fillStyle = 'rgb(116,120,122)';
  c.fillRect(0, 0, w, h);
  hc.fillStyle = grey(150);
  hc.fillRect(0, 0, w, h);
  l.fillStyle = '#000';
  l.fillRect(0, 0, w, h);
  const bands = 36; // every 5 degrees of latitude
  const bh = h / bands;
  for (let b = 0; b < bands; b++) {
    const y = b * bh;
    // sectors are narrower in pixels toward the poles' squeeze, so the same
    // count all round keeps them square-ish on the sphere
    const lat = Math.abs((b + 0.5) / bands - 0.5) * Math.PI;
    const sectors = Math.max(12, Math.round(72 * Math.cos(lat)));
    const sw = w / sectors;
    for (let i = 0; i < sectors; i++) {
      const x = i * sw;
      const v = 116 + (rand() - 0.5) * 7;
      c.fillStyle = `rgb(${v | 0},${(v + 4) | 0},${(v + 6) | 0})`;
      c.fillRect(x, y, sw, bh);
      // inside each sector: a few long low strips and small blocks, faint
      const strips = 1 + Math.floor(rand() * 3);
      for (let j = 0; j < strips; j++) {
        const sy = y + bh * (0.15 + rand() * 0.7);
        c.fillStyle = `rgba(52,55,58,${0.06 + rand() * 0.08})`;
        c.fillRect(x + sw * 0.08, sy, sw * (0.3 + rand() * 0.6), Math.max(1, k * 1.5));
        hc.fillStyle = grey(132);
        hc.fillRect(x + sw * 0.08, sy, sw * (0.3 + rand() * 0.6), Math.max(1, k * 1.5));
      }
      const blocks = Math.floor(rand() * 6);
      for (let j = 0; j < blocks; j++) {
        const bw = sw * (0.05 + rand() * 0.16);
        const bhh = bh * (0.08 + rand() * 0.22);
        const bx = x + rand() * (sw - bw);
        const by = y + rand() * (bh - bhh);
        const raised = rand() < 0.5;
        c.fillStyle = raised ? `rgba(168,172,175,${0.1 + rand() * 0.08})` : `rgba(40,43,46,${0.16 + rand() * 0.14})`;
        c.fillRect(bx, by, bw, bhh);
        hc.fillStyle = grey(raised ? 172 : 128);
        hc.fillRect(bx, by, bw, bhh);
      }
      // the seam down the sector's side
      c.fillStyle = 'rgba(58,61,64,0.14)';
      c.fillRect(x, y, Math.max(1, k), bh);
      hc.fillStyle = grey(124);
      hc.fillRect(x, y, Math.max(1, k), bh);
    }
    // and the line between bands of latitude
    c.fillStyle = 'rgba(50,53,56,0.24)';
    c.fillRect(0, y, w, Math.max(1, 1.2 * k));
    hc.fillStyle = grey(116);
    hc.fillRect(0, y, w, Math.max(1, 1.4 * k));
  }
  // fine grain, so up close the grey isn't flat
  for (let i = 0; i < w * h * 0.006; i++) {
    const dark = rand() < 0.6;
    c.fillStyle = dark ? `rgba(36,39,42,${0.06 + rand() * 0.08})` : `rgba(180,184,186,${0.04 + rand() * 0.06})`;
    c.fillRect(rand() * w, rand() * h, Math.max(1, (1 + rand() * 2) * k), Math.max(1, k));
  }
  // lights, sparse, that show on the side in shadow
  for (let i = 0; i < 1400 * k * k; i++) {
    l.fillStyle = rand() < 0.8 ? 'rgba(255,226,170,1)' : 'rgba(200,220,255,1)';
    l.fillRect(rand() * w, rand() * h, Math.max(1, k * 1.2), Math.max(1, k));
  }
  const hd = hc.getImageData(0, 0, w, h).data;
  const normal = canvas(w, h);
  const nctx = normal.getContext('2d');
  const nimg = nctx.createImageData(w, h);
  nimg.data.set(heightToNormal(hd, w, h, 1.4));
  nctx.putImageData(nimg, 0, 0);
  return { color, normal, lit };
}
