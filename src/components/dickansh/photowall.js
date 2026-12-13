// A place's frames, his photos in them: one picture for every frame of the
// place (an atlas, one square slot a frame), so his photos cost the place
// no draw more than its painted stand-ins did. Each frame is laid in its slot
// at its own shape; a photo is cover-cropped to it round the photo's focus,
// so a face is never cut (./photofit.js). Until his photos have opened
// (./photostore.js), and wherever none may show, the frame shows the stand-in it
// had, drawn from the place's own painted sheet.
//
// createPhotoWall({ slots, use, standIn, standInCell, tier, onPaint }) → { texture, cell(w, h), view(uv), repaint(), dispose() }
//   slots: how many frames the place hangs; use: the kinds of photo it may
//   show (./photofit.js USES); standIn: the place's painted texture (read
//   once into the atlas, then let go), standInCell(i) → its uv rect for
//   frame i; tier: lib/device's, for the slot's size (CELL_PX); onPaint(shown):
//   after each painting, for each frame whether it got a photo
//   cell(w, h, use?) → the next frame's uv rect [u0, v0, u1, v1] (./housekit.js
//   cellOf's), for a frame w × h; `use`, the kinds this frame takes, if not the place's

import * as THREE from 'three';
import { budget } from '../../lib/device';
import { anisoFor } from './filtering';
import { assign, coverCrop, fitIn, grid, slotRect } from './photofit';
import { onPhotos, worldPhotos } from './photostore';

// a slot's side, px: a frame a metre or two across seen from a few metres
// wants no more (mid's 20 slots are 1280 × 1024, the 1024 × 512 sheet they
// replace a third of that; low's 9 are 480 × 480)
export const CELL_PX = { low: 160, mid: 256, high: 384 };
const PAD = 6; // (px round each frame in its slot, the bleed drawn into, so a far mip doesn't mix two)
const BLEED = 4;

export function createPhotoWall({ slots, use = ['wall'], standIn = null, standInCell = null, tier = budget().tier, onPaint = null } = {}) {
  const { cols, rows } = grid(slots);
  const side = CELL_PX[tier] ?? CELL_PX.mid;
  const canvas = document.createElement('canvas');
  canvas.width = cols * side;
  canvas.height = rows * side;
  const g = canvas.getContext('2d');
  g.fillStyle = '#2a2018';
  g.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisoFor('any');
  const sheet = standIn?.image ?? null;
  standIn?.dispose?.();
  const frames = [];
  const views = []; // (textures on the atlas's one picture, a cell each: ./islandphotos.js's)
  const images = new Map(); // url → a loaded image, or a promise of one
  let photos = [];
  let painted = 0;
  let queued = false;
  let gone = false;

  // the frame's rect in the canvas, the bleed round it
  const outer = (f) => ({ x: f.x - BLEED, y: f.y - BLEED, w: f.w + 2 * BLEED, h: f.h + 2 * BLEED });
  const drawStandIn = (f) => {
    const r = outer(f);
    if (!sheet || !standInCell) {
      g.fillStyle = '#5a4630';
      g.fillRect(r.x, r.y, r.w, r.h);
      return;
    }
    const [u0, v0, u1, v1] = standInCell(f.i);
    const W = sheet.width;
    const H = sheet.height;
    g.drawImage(sheet, u0 * W, (1 - v1) * H, (u1 - u0) * W, (v1 - v0) * H, r.x, r.y, r.w, r.h);
  };
  const drawPhoto = (f, img, p) => {
    const r = outer(f);
    const c = coverCrop({ w: img.naturalWidth || p.w, h: img.naturalHeight || p.h, focus: p.focus }, r.w / r.h);
    g.drawImage(img, c.sx, c.sy, c.sw, c.sh, r.x, r.y, r.w, r.h);
  };
  const load = (url) => {
    if (!images.has(url))
      images.set(
        url,
        new Promise((ok) => {
          const img = new Image();
          img.decoding = 'async';
          img.onload = () => ok(img);
          img.onerror = () => ok(null);
          img.src = url;
        }),
      );
    return images.get(url);
  };

  let generation = 0;
  async function paint() {
    queued = false;
    const gen = ++generation;
    const list = photos;
    const picks = assign(frames, list, use);
    const loaded = await Promise.all(picks.map((k) => (k >= 0 ? load(list[k].url) : null)));
    if (gone || gen !== generation) return;
    frames.forEach((f, n) => {
      const img = loaded[n];
      if (img) drawPhoto(f, img, list[picks[n]]);
      else drawStandIn(f);
    });
    painted = frames.length;
    texture.needsUpdate = true;
    for (const v of views) v.needsUpdate = true;
    onPaint?.(picks.map((k) => k >= 0));
  }
  // (after the place has hung every frame it builds in one go)
  const schedule = () => {
    if (queued || gone) return;
    queued = true;
    queueMicrotask(paint);
  };
  const stop = onPhotos((list) => {
    photos = list;
    images.clear();
    schedule();
  });
  photos = worldPhotos();

  return {
    texture,
    cell(w, h, frameUse = null) {
      const i = Math.min(frames.length, cols * rows - 1);
      const s = slotRect(i, cols, side);
      const fit = fitIn(w, h, side, PAD);
      const f = { i: frames.length, w, h, x: s.x + fit.x, y: s.y + fit.y };
      f.w = fit.w;
      f.h = fit.h;
      f.aspect = w / h;
      if (frameUse) f.use = frameUse;
      if (frames.length < cols * rows) frames.push(f);
      drawStandIn(f);
      texture.needsUpdate = true;
      if (photos.length && painted < frames.length) schedule();
      const W = canvas.width;
      const H = canvas.height;
      return [f.x / W, 1 - (f.y + f.h) / H, (f.x + f.w) / W, 1 - f.y / H];
    },
    // a texture on the atlas's picture showing one cell (uv as cell() gives it),
    // for a material of its own: the picture is uploaded once for all of them
    view([u0, v0, u1, v1]) {
      const v = texture.clone();
      v.offset.set(u0, v0);
      v.repeat.set(u1 - u0, v1 - v0);
      v.needsUpdate = true;
      views.push(v);
      return v;
    },
    repaint: schedule,
    dispose() {
      gone = true;
      stop();
      images.clear();
      for (const v of views) v.dispose();
      texture.dispose();
      canvas.width = canvas.height = 0;
    },
  };
}
