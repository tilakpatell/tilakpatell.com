// A painted sign hung over each station, in place of a row of buttons: the
// station's name in its own colour, and, when the main ticket wants a dish
// there or a dish is at it, the sign lit up with the dish's picture, its
// name, its ticket and how it's going (wanted, being made, cooking, ready,
// burning). You walk to the one that's lit and step up to it with F.
//
// createStationSigns(anchors, { thumb }) → { update(stations, open, t, { hide }),
//   dispose }. anchors: ./house.js's station anchors (each at its top's
//   middle); thumb(id) → a dish's picture (./thumbs.js url) or ''. stations:
//   ./job.js peek().stations (kind → { phase, id, dish, ticket }); open: the
//   kind you're at (its sign steps aside, out of the close-up's way); hide:
//   none shown (before the day's job).

import * as THREE from 'three';
import { STATIONS } from './plan';

const W = 512;
const H = 256;
const SIZE = [0.84, 0.42]; // metres
const RISE = 1.12; // over the station's top
// (the plating table stands in front of the stove: its sign hangs low, under the stove’s;
// the back-wall stations’ signs hang under the hood)
const RISES = { plating: 0.62, tawa: 0.92, stove: 0.92, fryer: 0.92 };
const NAMES = { tawa: 'TAWA', steamer: 'IDLI', fryer: 'FRYER', stove: 'STOVE', plating: 'PLATE', coffee: 'COFFEE' };
const COLOURS = { tawa: '#f28a1c', steamer: '#1fa3a8', fryer: '#e0412f', stove: '#8c4fd0', plating: '#2f78e0', coffee: '#9a5a2c' };
const PHASE = {
  wanted: { word: 'Wanted', bg: '#ffcd32' },
  working: { word: 'On it', bg: '#fff8e7' },
  cooking: { word: 'Cooking', bg: '#d9f2d4' },
  ready: { word: 'Ready!', bg: '#7ed957' },
  burning: { word: 'Burning!', bg: '#ff8a7a' },
};
const INK = '#3b1d10';
const FONT = "'Luckiest Guy', 'Arial Black', sans-serif";

function rounded(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// (as many words as fit on a line, then the rest on the next)
function lines(g, text, max) {
  const out = [];
  let line = '';
  for (const w of text.split(' ')) {
    const next = line ? `${line} ${w}` : w;
    if (g.measureText(next).width > max && line) {
      out.push(line);
      line = w;
    } else line = next;
  }
  if (line) out.push(line);
  return out.slice(0, 2);
}

function paint(g, kind, s, img) {
  g.clearRect(0, 0, W, H);
  const lit = s && s.phase !== 'idle';
  const ph = lit ? PHASE[s.phase] : null;
  // the board: the station's colour round the edge, cream (or the phase's colour) inside
  rounded(g, 6, 6, W - 12, H - 12, 34);
  g.fillStyle = INK;
  g.fill();
  rounded(g, 16, 14, W - 32, H - 34, 28);
  g.fillStyle = COLOURS[kind];
  g.fill();
  // its name across the top
  g.fillStyle = '#fff';
  g.strokeStyle = INK;
  g.lineWidth = 8;
  g.lineJoin = 'round';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `${lit ? 52 : 92}px ${FONT}`;
  const nameY = lit ? 52 : H / 2 - 6;
  g.strokeText(NAMES[kind], W / 2, nameY);
  g.fillText(NAMES[kind], W / 2, nameY);
  if (!lit) return;
  // the dish: its picture, its name, its ticket and how it's going
  rounded(g, 30, 88, W - 60, H - 118, 20);
  g.fillStyle = ph.bg;
  g.fill();
  g.lineWidth = 5;
  g.stroke();
  if (img?.complete && img.naturalWidth) g.drawImage(img, 36, 88, 132, 132);
  g.textAlign = 'left';
  g.fillStyle = INK;
  g.font = `40px ${FONT}`;
  const name = lines(g, s.dish ?? '', W - 60 - 150 - 10);
  name.forEach((l, i) => g.fillText(l, 176, 124 + i * 40 - (name.length - 1) * 10));
  g.font = `32px ${FONT}`;
  g.fillStyle = s.phase === 'burning' ? '#b3261e' : INK;
  g.fillText(ph.word, 176, 196);
  if (s.ticket != null) {
    g.textAlign = 'right';
    g.fillStyle = '#e2412f';
    g.fillText(`#${String(s.ticket).padStart(2, '0')}`, W - 44, 196);
  }
}

export function createStationSigns(anchors, { thumb = () => '' } = {}) {
  const signs = {};
  for (const [kind, anchor] of Object.entries(anchors)) {
    const at = STATIONS[kind];
    if (!at) continue;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...SIZE), mat);
    mesh.name = `sign-${kind}`;
    mesh.renderOrder = 2;
    // over the station, turned to where the cook comes from
    const cx = (at.box[0] + at.box[1]) / 2;
    const cz = (at.box[2] + at.box[3]) / 2;
    mesh.position.set(0, RISES[kind] ?? RISE, 0);
    mesh.rotation.y = Math.atan2(at.stand[0] - cx, at.stand[1] - cz);
    anchor.add(mesh);
    signs[kind] = { mesh, g, tex, key: null, img: null, imgId: null };
    paint(g, kind, null, null);
    tex.needsUpdate = true;
  }
  return {
    update(stations = {}, open = null, t = 0, { hide = false } = {}) {
      for (const [kind, sg] of Object.entries(signs)) {
        const s = stations[kind] ?? null;
        sg.mesh.visible = !hide && kind !== open;
        const lit = s && s.phase !== 'idle';
        if (lit && s.id !== sg.imgId) {
          sg.imgId = s.id;
          const url = thumb(s.id);
          sg.img = null;
          if (url) {
            const img = new Image();
            img.onload = () => (sg.key = null); // (painted again with it)
            img.src = url;
            sg.img = img;
          }
        }
        const key = lit ? `${s.phase}|${s.id}|${s.ticket}` : 'idle';
        if (key !== sg.key) {
          sg.key = key;
          paint(sg.g, kind, s, sg.img);
          sg.tex.needsUpdate = true;
        }
        // (a lit sign bobs, and a burning one shakes)
        const bob = !lit ? 0 : s.phase === 'burning' ? Math.sin(t * 40) * 0.01 : Math.sin(t * 3) * 0.025;
        sg.mesh.position.y = (RISES[kind] ?? RISE) + bob;
        sg.mesh.scale.setScalar(kind === 'plating' ? (lit ? 0.9 : 0.7) : lit ? 1.3 : 0.86);
      }
    },
    dispose() {
      for (const sg of Object.values(signs)) {
        sg.mesh.removeFromParent();
        sg.mesh.geometry.dispose();
        sg.mesh.material.dispose();
        sg.tex.dispose();
      }
    },
  };
}
