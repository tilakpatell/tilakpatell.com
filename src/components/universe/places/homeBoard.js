// The board of a home station’s things to do (homeDo.js), on its lobby’s
// wall (homePlan.js places it): the station’s list, a tick by each one
// done, how far along the rest are and the count, painted again as
// something is done. A slab on the wall in its own frame, its face unlit
// (as the station’s panels are: it glows, and nothing lights it), one
// canvas of its own since it changes. E at it opens the same list on the
// HUD (HomeDo.jsx).
//
//   createHomeBoard(at, { doing, accent, name }) → { mesh, paint(), dispose() }
//     at: homeThingsOf(id).board ({ x, y, z, yaw, w, h }); doing: homeDo.at(id); name: the station’s
//   paintBoard(ctx, size, { name, accent, quests, count }): the face alone (a canvas’s context, its side in
//     pixels), for a look at it without a scene

import * as THREE from 'three';
import { creased, grain } from '../../../lib/three/grain';
import { wrap } from './homeDraw';
import { homeDo } from './homeDo';
import { HOME_WORDS } from '../words';

const SANS = '"Archivo Variable", Archivo, system-ui, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
const SIDE = 768; // pixels: 320 a metre on a 2.4 m board, read from 2 m
const FRAME = 0.09; // metres the frame stands round the face, and off the wall

export function paintBoard(ctx, size, { name = '', accent = '#cfe8ff', quests = [], count = { done: 0, all: 0 } } = {}) {
  const pad = size * 0.07;
  ctx.fillStyle = '#080c14';
  ctx.fillRect(0, 0, size, size);
  // the head: what this is, whose, and the count
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, size, size * 0.012);
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 ${size * 0.034}px ${SANS}`;
  ctx.fillStyle = 'rgba(214, 224, 240, 0.72)';
  ctx.fillText(name, pad, pad + size * 0.03);
  ctx.font = `800 ${size * 0.074}px ${SANS}`;
  ctx.fillStyle = '#f4f7fc';
  ctx.fillText(HOME_WORDS.todo, pad, pad + size * 0.125);
  ctx.font = `600 ${size * 0.062}px ${MONO}`;
  ctx.fillStyle = count.all > 0 && count.done === count.all ? accent : '#f4f7fc';
  const tally = HOME_WORDS.todoCount(count.done, count.all);
  ctx.fillText(tally, size - pad - ctx.measureText(tally).width, pad + size * 0.125);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(pad, pad + size * 0.165, size - 2 * pad, 2);
  // the rows: a box ticked when done, the name, and under it where and how far along
  const top = pad + size * 0.2;
  const rowH = Math.min(size * 0.2, (size - top - pad * 0.6) / Math.max(1, quests.length));
  const box = Math.min(size * 0.06, rowH * 0.4);
  quests.forEach((q, i) => {
    const y = top + i * rowH;
    ctx.lineWidth = Math.max(2, size * 0.005);
    ctx.strokeStyle = q.done ? accent : 'rgba(214, 224, 240, 0.6)';
    ctx.fillStyle = q.done ? accent : 'rgba(255, 255, 255, 0.04)';
    ctx.beginPath();
    ctx.rect(pad, y + rowH * 0.12, box, box);
    ctx.fill();
    ctx.stroke();
    if (q.done) {
      ctx.strokeStyle = '#080c14';
      ctx.lineWidth = Math.max(3, size * 0.009);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pad + box * 0.22, y + rowH * 0.12 + box * 0.54);
      ctx.lineTo(pad + box * 0.43, y + rowH * 0.12 + box * 0.74);
      ctx.lineTo(pad + box * 0.8, y + rowH * 0.12 + box * 0.28);
      ctx.stroke();
    }
    const x = pad + box + size * 0.035;
    const w = size - pad - x;
    ctx.font = `700 ${Math.min(size * 0.048, rowH * 0.3)}px ${SANS}`;
    ctx.fillStyle = q.done ? 'rgba(244, 247, 252, 0.72)' : '#f4f7fc';
    ctx.fillText(q.name, x, y + rowH * 0.12 + box * 0.78, w);
    const sub = [q.where, q.blurb].filter(Boolean).join('. ');
    if (!sub) return;
    const px = Math.min(size * 0.033, rowH * 0.2);
    ctx.font = `500 ${px}px ${SANS}`;
    ctx.fillStyle = 'rgba(214, 224, 240, 0.74)';
    wrap(ctx, sub, w)
      .slice(0, 2)
      .forEach((line, j) => ctx.fillText(line, x, y + rowH * 0.12 + box * 0.78 + px * 1.5 * (j + 1), w));
  });
}

export function createHomeBoard(at, { doing, accent = '#cfe8ff', name = '' } = {}) {
  const mesh = new THREE.Group();
  mesh.name = 'home-board';
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const ctx = canvas?.getContext?.('2d') ?? null;
  if (canvas) canvas.width = canvas.height = SIDE;
  const texture = canvas ? new THREE.CanvasTexture(canvas) : null;
  if (texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
  }
  const faceGeo = new THREE.PlaneGeometry(at.w, at.h);
  const faceMat = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  const face = new THREE.Mesh(faceGeo, faceMat);
  face.position.z = FRAME + 0.004;
  // its frame: a dark metal slab behind the face, a lip of the station’s colour under it
  const frameGeo = creased(new THREE.BoxGeometry(at.w + 2 * FRAME, at.h + 2 * FRAME, FRAME));
  const frameMat = grain(new THREE.MeshStandardMaterial({ color: '#1a1f29', metalness: 0.7, roughness: 0.45 }), 'metal');
  const frame = new THREE.Mesh(frameGeo, frameMat);
  frame.position.z = FRAME / 2;
  const lipGeo = new THREE.BoxGeometry(at.w * 0.5, 0.035, FRAME + 0.02);
  const lipMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(1.6), toneMapped: false });
  const lip = new THREE.Mesh(lipGeo, lipMat);
  lip.position.set(0, -at.h / 2 - FRAME - 0.05, (FRAME + 0.02) / 2);
  mesh.add(frame, face, lip);
  mesh.position.set(at.x, at.y, at.z);
  mesh.rotation.y = at.yaw;

  const paint = () => {
    if (!ctx || !doing) return;
    paintBoard(ctx, SIDE, { name, accent, quests: doing.list().quests, count: doing.count() });
    texture.needsUpdate = true;
  };
  paint();
  // (painted again once the site’s faces are in, and as anything is done here)
  let gone = false;
  if (typeof document !== 'undefined') {
    Promise.all(['700 24px "Archivo Variable"', '500 24px "JetBrains Mono"'].map((f) => document.fonts?.load?.(f)))
      .catch(() => null)
      .then(() => !gone && paint());
  }
  const off = homeDo.on(() => paint());
  return {
    mesh,
    paint,
    dispose() {
      gone = true;
      off();
      mesh.removeFromParent();
      for (const x of [faceGeo, faceMat, frameGeo, frameMat, lipGeo, lipMat, texture]) x?.dispose();
    },
  };
}
