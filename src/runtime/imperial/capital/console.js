// A station's console: a worn metal desk with one lit display, looked at where it stands, in place
// of numbers pasted on the glass. The display is a canvas drawn only when what it says changes;
// its light is the screen's own (emissive, under the bloom's threshold: a readout, not a lamp).
//
//   createConsole({ width = 0.9, depth = 0.42 }) → { object, write(rows), dispose() }
//     rows: [{ label, value, bar (0 … 1, optional), warn (bool) }], with `title` and `note` on the array's
//     first row where given: write({ title, note, rows })
//   consoleText({ title, note, rows }) → a string of all it shows, for knowing when to draw again (pure)

import * as T from 'three';

export const consoleText = ({ title = '', note = '', rows = [] } = {}) =>
  [title, note, ...rows.map((r) => `${r.label}:${r.value}:${r.bar == null ? '' : Math.round(r.bar * 100)}:${r.warn ? 1 : 0}`)].join('|');

const INK = '#bfe6ff';
const DIM = '#5f89a6';
const WARN = '#ffb27a';

function paint(ctx, w, h, { title = '', note = '', rows = [] }) {
  ctx.fillStyle = '#04090d';
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = DIM;
  ctx.font = '600 34px Arial, Helvetica, sans-serif';
  ctx.fillText(title.toUpperCase(), 40, 44);
  ctx.fillRect(40, 74, w - 80, 2);
  const step = Math.min(84, (h - 170) / Math.max(1, rows.length));
  rows.forEach((r, i) => {
    const y = 120 + i * step;
    ctx.fillStyle = DIM;
    ctx.font = '500 30px Arial, Helvetica, sans-serif';
    ctx.fillText(r.label, 40, y);
    ctx.fillStyle = r.warn ? WARN : INK;
    ctx.font = '600 44px Menlo, Consolas, "DejaVu Sans Mono", monospace';
    ctx.fillText(String(r.value), 330, y);
    if (r.bar != null) {
      ctx.fillStyle = '#11222e';
      ctx.fillRect(620, y - 10, 360, 20);
      ctx.fillStyle = r.warn ? WARN : INK;
      ctx.fillRect(620, y - 10, 360 * Math.max(0, Math.min(1, r.bar)), 20);
    }
  });
  if (note) {
    ctx.fillStyle = WARN;
    ctx.font = '600 34px Arial, Helvetica, sans-serif';
    ctx.fillText(note, 40, h - 44);
  }
}

export function createConsole({ width = 0.9, depth = 0.42 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const object = new T.Group();
  const metal = new T.MeshStandardMaterial({ color: 0x23282e, metalness: 0.85, roughness: 0.42 });
  const desk = new T.Mesh(new T.BoxGeometry(width + 0.12, 0.06, depth + 0.1), metal);
  const lip = new T.Mesh(new T.BoxGeometry(width + 0.12, 0.035, 0.03), metal);
  lip.position.set(0, 0.045, depth / 2 + 0.035);
  const screen = new T.Mesh(
    new T.PlaneGeometry(width, depth),
    new T.MeshStandardMaterial({ color: 0x05080a, metalness: 0, roughness: 0.7, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.85 }),
  );
  screen.rotation.x = -Math.PI / 2;
  screen.position.y = 0.0315;
  object.add(desk, lip, screen);
  let shown = null;
  return {
    object,
    write(what) {
      const text = consoleText(what);
      if (text === shown) return false;
      shown = text;
      paint(ctx, canvas.width, canvas.height, what);
      map.needsUpdate = true;
      return true;
    },
    dispose() {
      map.dispose();
      desk.geometry.dispose();
      lip.geometry.dispose();
      screen.geometry.dispose();
      screen.material.dispose();
      metal.dispose();
    },
  };
}
