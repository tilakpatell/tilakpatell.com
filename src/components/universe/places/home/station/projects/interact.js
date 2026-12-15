// The Projects station’s hangar consoles, the ship’s inspection and the
// markers over what can be used. The owner’s reference station’s
// interact.js, converted one for one onto the site’s kit.

import * as THREE from 'three';
import { mesh, glow, screenMat, hot, lerp, canvasTex, FONT_D, FONT_M } from '../../../../../../lib/three/built/kit';

function consoleProp(ctx, Z, x, z, ry, accent, title, sub) {
  const L = ctx.L,
    g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  Z.group.add(g);
  mesh(g, new THREE.BoxGeometry(0.74, 0.96, 0.46), L.brushedDark, 0, 0.48, 0);
  mesh(g, new THREE.BoxGeometry(0.9, 0.05, 0.6), L.blackMetal, 0, 0.03, 0);
  mesh(g, new THREE.BoxGeometry(0.92, 0.07, 0.6), L.blackMetal, 0, 1.04, 0.04, { rx: 0.55 });
  mesh(g, new THREE.BoxGeometry(0.76, 0.02, 0.02), glow(accent, 4), 0, 0.86, 0.235, { cast: false });
  const tex = canvasTex(512, 320, (c, w, h) => {
    c.fillStyle = '#060a0f';
    c.fillRect(0, 0, w, h);
    c.fillStyle = accent;
    c.fillRect(0, 0, w, 10);
    c.fillStyle = '#f2f6fa';
    c.font = `700 64px ${FONT_D}`;
    c.textAlign = 'center';
    c.fillText(title, w / 2, 128);
    c.fillStyle = '#9fb3c6';
    c.font = `500 30px ${FONT_M}`;
    c.fillText(sub, w / 2, 190);
    c.strokeStyle = accent;
    c.lineWidth = 4;
    c.strokeRect(w / 2 - 90, 226, 180, 62);
    c.fillStyle = accent;
    c.font = `600 34px ${FONT_M}`;
    c.fillText('USE', w / 2, 270);
  });
  const s = mesh(g, new THREE.PlaneGeometry(0.8, 0.5), screenMat(tex, 1.5, { transparent: false, side: THREE.FrontSide }), 0, 1.083, 0.06, { rx: -Math.PI / 2 + 0.55, cast: false });
  s.material.depthWrite = true;
  ctx.blocks.push([x, 0, z, 0.7]);
  return g;
}

export function buildHangarControls(ctx) {
  const Z = ctx.zones.hangar,
    lamp = glow(0xfff0dc, 4.5),
    lampBase = lamp.color.clone();
  // lighting console
  let night = 0,
    nv = 0;
  // (by the promenade’s door, clear of pad 01’s paint: the reference’s stood where the bigger pad now is)
  const c1 = consoleProp(ctx, Z, 12, 20, 0.68, '#ffb454', 'BAY LIGHTS', 'day shift / night shift');
  hot(
    ctx,
    'hangar',
    c1,
    [1.1, 1.5, 0.9],
    [0, 0.8, 0],
    () => (night ? 'Bring the bay lights up' : 'Dim the bay to night shift'),
    () => {
      night = night ? 0 : 1;
      return night ? 'Night shift: the sun through the field does the lighting.' : 'Day shift: bay lights at full.';
    },
    8,
  );
  Z.dim = 1;
  Z.tick.push((t, dt) => {
    if (Math.abs(nv - night) < 0.001) return;
    nv = Math.abs(nv - night) < 0.01 ? night : lerp(nv, night, Math.min(1, dt * 2.4));
    lamp.color.copy(lampBase).multiplyScalar(lerp(1, 0.03, nv));
    Z.dim = lerp(1, 0.1, nv);
    ctx.zones.ext.dim = Z.dim;
    const k = lerp(1, 0.22, nv);
    for (const m of Z.mats.values()) m.envMapIntensity = (m.userData.envI ?? 1) * Z.envIntensity * k;
  });
  // airlock console by the field
  const c2 = consoleProp(ctx, Z, 13.2, -25.4, -0.35, '#6fd6ff', 'EVA', 'step outside the station');
  hot(
    ctx,
    'hangar',
    c2,
    [1.1, 1.5, 0.9],
    [0, 0.8, 0],
    'Go outside',
    () => {
      ctx.act.stop('ext');
    },
    8,
  );
  // the ship: cycle three inspection views
  if (ctx.ship) {
    const ry = ctx.ship.rotation.y,
      d = [Math.sin(ry), Math.cos(ry)],
      s = [Math.cos(ry), -Math.sin(ry)],
      cx = ctx.ship.position.x,
      cz = ctx.ship.position.z;
    const at = (a, b, y) => [cx + d[0] * a + s[0] * b, y, cz + d[1] * a + s[1] * b];
    const views = [
      [at(13.5, 4.5, 2.0), at(2, 0, 2.6)],
      [at(1, -11.5, 3.2), at(0, 0, 2.2)],
      [at(-13, 4, 4.6), at(-2, 0, 2.4)],
      [at(3, 11, 1.7), at(1, 0, 2.6)],
    ];
    let vi = 0;
    const hb = hot(
      ctx,
      'hangar',
      Z.group,
      [8.5, 5, 19],
      [cx, 2.5, cz],
      'Inspect the interceptor',
      () => {
        const v = views[vi++ % views.length];
        ctx.act.fly(v[0], v[1]);
      },
      30,
    );
    hb.rotation.y = ry;
  }
}

// A small floating marker over every interactive thing, brighter when it is in focus.
export function buildMarkers(ctx) {
  const tex = canvasTex(128, 128, (c) => {
    c.clearRect(0, 0, 128, 128);
    c.strokeStyle = '#fff';
    c.lineWidth = 7;
    c.beginPath();
    c.arc(64, 64, 44, 0, 7);
    c.stroke();
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(64, 64, 15, 0, 7);
    c.fill();
  });
  const v = new THREE.Vector3();
  for (const h of ctx.hots) {
    const m = new THREE.SpriteMaterial({ map: tex, color: 0x9fdcff, transparent: true, depthWrite: false, opacity: 0.0 }),
      s = new THREE.Sprite(m);
    const p = h.geometry.parameters;
    h.updateWorldMatrix(true, false);
    v.set(0, 0, 0).applyMatrix4(h.matrixWorld);
    const off = h.userData.hot.markOff;
    if (off) s.position.set(off[0], off[1], off[2]).applyMatrix4(h.matrixWorld);
    else {
      s.position.copy(v);
      s.position.y += Math.min(p.height / 2 + 0.28, 2.4);
      if (p.depth > 10) s.position.y = 8.6;
    }
    s.scale.setScalar(0.2);
    s.renderOrder = 5;
    // (found in the world; kept where the station is)
    ctx.scene.updateWorldMatrix(true, false);
    ctx.scene.worldToLocal(s.position);
    ctx.scene.add(s);
    ctx.noAO.push(s);
    ctx.noProbe.push(s);
    h.userData.hot.marker = s;
  }
}
