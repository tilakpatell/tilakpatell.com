/* global window */
// Whether the band's dust reads as dust (scripts/cargo-check-steps.mjs's ring step calls it): in a picture, the lit
// motes on the screen within a quarter of the screen's width of the hull, each one's size in pixels (the dust's own,
// draw.js's moteLook) and how bright it is at its own place against the stars' median, the stars found in the same
// picture with the dust's points shrunk to nothing (bright local peaks, the HUD's panels left out).
//
// readsAsDust(page, debug, frames, sharp, zoom) → { near, sized, bright, starMedian, moteMedian, margin }; zoom: a file
// for the picture's middle round the hull, half its width, at twice the size

const LUM = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];

export async function readsAsDust(page, debug, frames, sharp, zoom = null) {
  // (each lit mote's place on the screen and its size, and the hull's place)
  const motes = await debug(page, () => {
    const d = window.__universeDebug;
    const dust = d.scene.getObjectByName('cargo-dust');
    if (!dust?.visible) return null;
    const now = d.cargo.debug.dust?.() ?? null;
    const pos = dust.geometry.attributes.position;
    const col = dust.geometry.attributes.color;
    const size = dust.geometry.attributes.dSize;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const px = (v) => [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H];
    const s = d.state.ship;
    const hull = px(dust.parent.localToWorld(new d.THREE.Vector3(s.x, s.y, s.z)).project(d.camera));
    const out = [];
    for (let i = 0; i < pos.count; i++) {
      const a = col.itemSize === 4 ? col.getW(i) : col.getX(i) + col.getY(i) + col.getZ(i);
      if (!(a > 0)) continue;
      const v = new d.THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(dust.matrixWorld).project(d.camera);
      if (v.z >= 1 || Math.abs(v.x) >= 1 || Math.abs(v.y) >= 1) continue;
      const [x, y] = px(v);
      out.push({ x: Math.round(x), y: Math.round(y), size: size ? size.getX(i) * dust.material.size : dust.material.size, hull: Math.hypot(x - hull[0], y - hull[1]) / W });
    }
    return { motes: out, hull: hull.map(Math.round), W, H, lit: now?.lit.length ?? null };
  });
  if (!motes) return null;
  const grab = async () => sharp(await page.screenshot()).raw().toBuffer({ resolveWithObject: true });
  const shown = await grab();
  if (zoom) {
    const w = Math.round(shown.info.width / 2);
    const h = Math.round(shown.info.height / 2);
    const left = Math.min(shown.info.width - w, Math.max(0, motes.hull[0] - w / 2));
    const top = Math.min(shown.info.height - h, Math.max(0, motes.hull[1] - h * 0.7));
    await sharp(shown.data, { raw: shown.info }).extract({ left: Math.round(left), top: Math.round(top), width: w, height: h }).resize(w * 2, h * 2, { kernel: 'nearest' }).jpeg({ quality: 85 }).toFile(zoom);
  }
  const was = await debug(page, () => {
    const m = window.__universeDebug.scene.getObjectByName('cargo-dust').material;
    const w = m.size;
    m.size = 0.0001;
    return w;
  });
  await frames(page, 3);
  const hidden = await grab();
  await debug(page, (w) => (window.__universeDebug.scene.getObjectByName('cargo-dust').material.size = w), was);
  await frames(page, 3);
  const { width: W, height: H, channels: ch } = shown.info;
  const lum = (img, x, y) => LUM(img.data, (Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * ch);
  // (the stars: a pixel brighter than all eight round it and than the ground round it by 30, in the picture without
  // the dust, outside the HUD's panels at the corners and along the foot)
  const stars = [];
  for (let y = 60; y < H - 160; y += 1)
    for (let x = 20; x < W - 20; x += 1) {
      const c = lum(hidden, x, y);
      if (c < 40) continue;
      let peak = true;
      for (let dy = -1; dy <= 1 && peak; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && lum(hidden, x + dx, y + dy) >= c) peak = false;
      if (!peak) continue;
      const ground = (lum(hidden, x - 4, y) + lum(hidden, x + 4, y) + lum(hidden, x, y - 4) + lum(hidden, x, y + 4)) / 4;
      if (c - ground >= 30) stars.push(c);
    }
  stars.sort((a, b) => a - b);
  const starMedian = stars.length ? Math.round(stars[Math.floor(stars.length / 2)]) : null;
  const near = motes.motes.filter((m) => m.hull <= 0.25);
  const sized = near.filter((m) => m.size >= 3);
  const moteLums = sized.map((m) => Math.round(lum(shown, m.x, m.y)));
  const margin = 30;
  const bright = starMedian == null ? 0 : moteLums.filter((l) => l >= starMedian + margin).length;
  const sorted = [...moteLums].sort((a, b) => a - b);
  return { onScreen: motes.motes.length, near: near.length, sized: sized.length, bright, starMedian, stars: stars.length, moteMedian: sorted.length ? sorted[Math.floor(sorted.length / 2)] : null, margin };
}
