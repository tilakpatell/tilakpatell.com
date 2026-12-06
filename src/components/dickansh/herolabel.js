// His title (./names.js's `king`, read as the plate is painted, after the
// world has opened), on a gold-edged plate floating over his head
// wherever he goes (the carpet, the dais), and a crown on the head itself,
// set on his skeleton's top-of-the-head bone once ./herofigure.js has him
// in, so it stays on through every walk and dance.
//
// crownHero(figure) → { label, crown, dispose }
//   figure: ./herofigure.js's ({ group, ready })
// paintPlate(name, kicker) → a texture: the plate itself

import * as THREE from 'three';
import { paint } from './herokit';
import { nameOf } from './names';

const KICKER = 'His Majesty · హీరో';
const OVER = 2.32; // metres up from his feet: the plate's middle
const PLATE = { w: 1024, h: 288 };
const TELUGU = "'Noto Sans Telugu', 'Kohinoor Telugu', 'Telugu Sangam MN', 'Nirmala UI', Gautami, 'Lohit Telugu', sans-serif"; // (./signs.js's)

// the plate: a crown, the kicker, the title in gold on maroon velvet
export function paintPlate(name = nameOf('king'), kicker = KICKER) {
  return paint(PLATE.w, PLATE.h, (g, w, h) => {
    const r = 54;
    const edge = (inset) => {
      g.beginPath();
      g.roundRect(inset, inset + 34, w - inset * 2, h - inset * 2 - 34, r - inset);
    };
    // the velvet, its gold edge and a fine inner line
    const velvet = g.createLinearGradient(0, 34, 0, h);
    velvet.addColorStop(0, '#7a0a24');
    velvet.addColorStop(1, '#2a0310');
    edge(6);
    g.fillStyle = velvet;
    g.fill();
    const gold = g.createLinearGradient(0, 0, 0, h);
    gold.addColorStop(0, '#fff1b8');
    gold.addColorStop(0.45, '#f2c25a');
    gold.addColorStop(1, '#a8701e');
    g.lineWidth = 10;
    g.strokeStyle = gold;
    g.stroke();
    edge(20);
    g.lineWidth = 2;
    g.strokeStyle = 'rgb(255 217 138 / 0.55)';
    g.stroke();
    // the crown on the plate's top edge
    const cx = w / 2;
    g.beginPath();
    g.moveTo(cx - 70, 74);
    g.lineTo(cx - 80, 14);
    g.lineTo(cx - 38, 46);
    g.lineTo(cx, 2);
    g.lineTo(cx + 38, 46);
    g.lineTo(cx + 80, 14);
    g.lineTo(cx + 70, 74);
    g.closePath();
    g.fillStyle = gold;
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = '#7a4a10';
    g.stroke();
    for (const [x, y, c] of [
      [cx, 50, '#e0115f'],
      [cx - 44, 58, '#2fb8ff'],
      [cx + 44, 58, '#2fb8ff'],
    ]) {
      g.beginPath();
      g.arc(x, y, 9, 0, Math.PI * 2);
      g.fillStyle = c;
      g.fill();
    }
    // the kicker and the title
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffd98a';
    g.font = `600 34px Cinzel, ${TELUGU}`;
    g.fillText(kicker.toUpperCase(), cx, 122);
    g.font = '700 92px Cinzel, Georgia, serif';
    g.shadowColor = 'rgb(255 190 80 / 0.7)';
    g.shadowBlur = 18;
    g.fillStyle = gold;
    g.fillText(name.toUpperCase(), cx, 202, w - 110);
    g.shadowBlur = 0;
  });
}

// a crown a head wide: a band of gold, its points, a jewel on each, a ruby in front
function makeCrown() {
  const crown = new THREE.Group();
  crown.name = 'crown';
  const gold = new THREE.MeshStandardMaterial({ color: 0xf2c04a, metalness: 1, roughness: 0.28, emissive: 0x3a2400, emissiveIntensity: 0.6 });
  const ruby = new THREE.MeshStandardMaterial({ color: 0xe0115f, metalness: 0.2, roughness: 0.15, emissive: 0x500020, emissiveIntensity: 0.8 });
  const sapphire = new THREE.MeshStandardMaterial({ color: 0x2f8cff, metalness: 0.2, roughness: 0.15, emissive: 0x001a50, emissiveIntensity: 0.8 });
  const R = 0.105;
  crown.add(new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.95, 0.05, 32, 1, true), gold));
  crown.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.008, 6, 40).rotateX(Math.PI / 2), gold));
  const point = new THREE.ConeGeometry(0.022, 0.07, 4);
  const jewel = new THREE.SphereGeometry(0.011, 10, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = new THREE.Mesh(point, gold);
    p.position.set(Math.sin(a) * R, 0.058, Math.cos(a) * R);
    crown.add(p);
    const j = new THREE.Mesh(jewel, i % 2 ? sapphire : ruby);
    j.position.set(Math.sin(a) * (R + 0.004), 0.098, Math.cos(a) * (R + 0.004));
    crown.add(j);
  }
  const front = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), ruby);
  front.position.set(0, 0.005, R + 0.006);
  crown.add(front);
  crown.traverse((o) => o.isMesh && (o.castShadow = true));
  return crown;
}

export function crownHero(figure) {
  let map = paintPlate();
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
  label.name = 'hero-label';
  label.scale.set(1.9, (1.9 * PLATE.h) / PLATE.w, 1);
  label.position.y = OVER;
  label.renderOrder = 5;
  figure.group.add(label);

  const crown = makeCrown();
  let gone = false;
  // (painted again once the title's face is in, if it wasn't)
  Promise.all([document.fonts?.load('700 92px Cinzel'), document.fonts?.load(`600 34px ${TELUGU}`, 'హీరో')]).then(() => {
    if (gone) return;
    const old = map;
    map = paintPlate();
    label.material.map = map;
    label.material.needsUpdate = true;
    old.dispose();
  }, () => {});
  figure.ready.then((ok) => {
    if (!ok || gone) return;
    // on the top of his head, upright as he stands, a head's width whatever the rig's scale
    const top = figure.group.getObjectByName('head_end') ?? figure.group.getObjectByName('Head');
    if (!top) return;
    figure.group.updateMatrixWorld(true);
    const s = top.getWorldScale(new THREE.Vector3()).x || 1;
    const turn = top.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(figure.group.getWorldQuaternion(new THREE.Quaternion()));
    crown.quaternion.copy(turn);
    crown.scale.setScalar(1 / s);
    crown.position.set(0, 0, 0);
    top.add(crown);
    // (the hair stands a little above the bone: sat down onto it, tipped back a touch)
    crown.position.copy(new THREE.Vector3(0, -0.02, -0.01).applyQuaternion(turn).divideScalar(s));
    crown.rotateX(-0.12);
    // and the plate over the crown
    label.position.y = Math.max(OVER, top.getWorldPosition(new THREE.Vector3()).y - figure.group.position.y + 0.42);
  });

  return {
    label,
    crown,
    dispose() {
      gone = true;
      crown.removeFromParent();
      label.removeFromParent();
      map.dispose();
      label.material.dispose();
      crown.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        o.material.dispose();
      });
    },
  };
}
