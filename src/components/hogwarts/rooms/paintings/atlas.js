// An atlas of the castle’s pictures, painted (./paint.js for each one): off
// the main thread in a worker where the browser has OffscreenCanvas, a cell
// at a time between frames where it hasn’t, so going into a room never
// stalls on its pictures; they come up on the walls when they are done.
//
//   ATLAS: { fine: { size, grid }, coarse: { size, grid } } by tier (a fine cell is sharp at arm’s length)
//   atlasSpec(tier, fine) → { size, grid }
//   jobOf(ids, { size, grid }) → { size, grid, cells: [{ subject, x, y, w, h }], uv: { id: [u0, v0, du, dv] } }
//   paintJob(job, canvas) → the canvas, painted (in a worker or not)
//   paintAtlas(job, { rt }) → Promise<ImageBitmap | canvas | null>

import { cellRect, subjectOf } from '../../rules/paintings';
import { paintSubject } from './paint';

// (2048 at 4 × 4 is 512 texels a picture: a metre-high portrait at arm’s length is sharp; coarse pictures hang
// out of reach and take 256; low paints both at half that)
const ATLAS = {
  low: { fine: { size: 1024, grid: 4 }, coarse: { size: 1024, grid: 8 } },
  mid: { fine: { size: 2048, grid: 4 }, coarse: { size: 2048, grid: 8 } },
  high: { fine: { size: 2048, grid: 4 }, coarse: { size: 2048, grid: 8 } },
};
export const atlasSpec = (tier, fine) => (ATLAS[tier] ?? ATLAS.high)[fine ? 'fine' : 'coarse'];

export function jobOf(ids, { size, grid }) {
  const cells = [];
  const uv = {};
  ids.forEach((id, i) => {
    const subject = subjectOf(id);
    if (!subject) return;
    const r = cellRect(i, { grid, size, aspect: subject.aspect ?? 1 });
    cells.push({ subject, x: r.x, y: r.y, w: r.w, h: r.h });
    uv[id] = r.uv;
  });
  return { size, grid, cells, uv };
}

export function paintJob(job, canvas) {
  const g = canvas.getContext('2d');
  g.fillStyle = '#1a140e';
  g.fillRect(0, 0, job.size, job.size);
  for (const c of job.cells) paintSubject(g, c.subject, c);
  return canvas;
}

const WORKER = 'hogwarts-paintings';
let n = 0;

export async function paintAtlas(job, { rt = null } = {}) {
  const msg = { key: `atlas:${++n}`, size: job.size, cells: job.cells };
  const pool = rt?.workers;
  if (pool && typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
    pool.define(WORKER, () => new Worker(new URL('./paint.worker.js', import.meta.url), { type: 'module' }), { size: 1 });
    const out = await pool.request(WORKER, msg).catch(() => null);
    if (out?.bitmap) return out.bitmap;
  }
  if (typeof document === 'undefined') return null;
  // (no worker: a cell a turn of the page, so a frame is never held for the whole atlas)
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = job.size;
  const g = canvas.getContext('2d');
  g.fillStyle = '#1a140e';
  g.fillRect(0, 0, job.size, job.size);
  for (const c of job.cells) {
    await new Promise((r) => setTimeout(r, 0));
    paintSubject(g, c.subject, c);
  }
  return canvas;
}
