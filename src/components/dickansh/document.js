// The list itself, in 3D: Dickansh_List.docx as it looks open in Word, its
// pages tall as a building, hung in the void beside the island in Word's
// own window (the blue title bar, the ribbon, the grey desk the pages lie
// on, the status bar) with a brass frame round it, as the museum frames
// everything. Every line is one of the exhibits' (the sealed exhibits'
// `doc`): point at a line and it lights up; click it and the camera flies
// to its exhibit, or a line that's a link opens it.
//
// The type is set by ./docLayout.js: as large as the pages allow, since it
// is read from across the island.
//
// build({ doc }) → { group, pages, lineAt(hit), setHover(line), mark(exhibit), ready, dispose }
// (`mark`: the lines of one exhibit picked out on the page, as you visit it)
// `lineAt` takes a raycast hit on one of `pages` and gives the line under it
// ({ t, x: the exhibit's index, link?, h?: a heading }) or null.

import * as THREE from 'three';
import { budget } from '../../lib/device';
import { sharpen } from '../../lib/three/textures';
import { PAGE, columnsFor, layout, pageOf, slot } from './docLayout';
import { rng } from './textures';

const WORLD_W = 8.2; // metres
const WORLD_H = WORLD_W * (PAGE.h / PAGE.w);
const GAP = 0.7; // between pages
const FONT = "Aptos, Calibri, Carlito, 'Segoe UI', Arial, sans-serif";
// Word's window round the pages, in metres: [title bar, ribbon, status bar, the desk showing round the pages]
const CHROME = { title: 0.72, ribbon: 0.95, status: 0.5, desk: 0.75 };

async function fonts() {
  try {
    await document.fonts?.ready;
  } catch {
    /* whatever's there will do */
  }
}

// the sheet itself, once: warm white, a little fibre in it, darker at the edges
function paperCanvas(k) {
  const c = document.createElement('canvas');
  c.width = PAGE.w * k;
  c.height = PAGE.h * k;
  const g = c.getContext('2d');
  g.scale(k, k);
  g.fillStyle = '#fbf9f3';
  g.fillRect(0, 0, PAGE.w, PAGE.h);
  const r = rng(29);
  for (let i = 0; i < 2600; i++) {
    g.strokeStyle = `rgba(${r() < 0.5 ? '120,104,80' : '255,255,255'},${0.03 + r() * 0.05})`;
    g.lineWidth = 0.6 + r();
    const x = r() * PAGE.w;
    const y = r() * PAGE.h;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (r() - 0.5) * 26, y + (r() - 0.5) * 26);
    g.stroke();
  }
  const edge = g.createRadialGradient(PAGE.w / 2, PAGE.h / 2, PAGE.h * 0.42, PAGE.w / 2, PAGE.h / 2, PAGE.h * 0.74);
  edge.addColorStop(0, 'rgba(90,70,40,0)');
  edge.addColorStop(1, 'rgba(90,70,40,0.1)');
  g.fillStyle = edge;
  g.fillRect(0, 0, PAGE.w, PAGE.h);
  return c;
}

// one page: the sheet, Word's margins, the lines as a bulleted list (the
// headings bold, and the lists under them indented), the link blue and underlined
function drawPage(lines, l, { first, count }, pages, paper, k, mark = -1, c = document.createElement('canvas')) {
  c.width = PAGE.w * k;
  c.height = PAGE.h * k;
  const g = c.getContext('2d');
  g.drawImage(paper, 0, 0);
  g.scale(k, k);
  g.textBaseline = 'middle';
  const rects = [];
  let under = false; // under one of the headings: indented
  for (let i = 0; i < first; i++) if (lines[i].h) under = true;
  for (let i = 0; i < count; i++) {
    const at = first + i;
    const line = lines[at];
    if (line.h) under = true;
    const { col, row } = slot(l, i);
    const left = PAGE.marginX + col * (l.column + PAGE.gutter);
    const right = left + l.column;
    const y = PAGE.top + row * l.line + l.line / 2;
    const x = left + (under && !line.h ? l.indent : 0);
    if (line.x === mark) {
      // Word's yellow highlighter
      g.fillStyle = '#ffe98a';
      g.fillRect(x - 8, y - l.line / 2 + 2, right - x + 16, l.line - 4);
    }
    g.fillStyle = '#16140f';
    if (!line.h) {
      g.beginPath();
      g.arc(x + l.bullet * 2, y, l.bullet, 0, Math.PI * 2);
      g.fill();
    }
    // (a touch heavier than Word sets it: it is read small, from far off)
    g.font = `${line.h ? 700 : 500} ${l.size}px ${FONT}`;
    const tx = x + (line.h ? 0 : l.size * 1.25);
    let text = line.t;
    const max = right - tx;
    while (g.measureText(text).width > max && text.length > 4) text = `${text.slice(0, -2)}…`;
    if (line.link) {
      g.fillStyle = '#0563c1';
      g.fillText(text, tx, y);
      g.fillRect(tx, y + l.size * 0.48, g.measureText(text).width, Math.max(1.6, l.size * 0.07));
    } else g.fillText(text, tx, y);
    rects.push({ line: at, y0: y - l.line / 2, y1: y + l.line / 2, x0: tx - l.size * 1.5, x1: Math.min(right, tx + g.measureText(text).width + 12), right });
  }
  // the page number, at the foot
  g.fillStyle = '#6b6b6b';
  g.font = `400 20px ${FONT}`;
  g.textAlign = 'center';
  g.fillText(`Page ${pages.i + 1} of ${pages.n}`, PAGE.w / 2, PAGE.h - 46);
  return { rects, canvas: c };
}

// Word's window, drawn on one sheet `w` by `h` metres: the title bar (blue,
// the W, the file's name), the ribbon's tabs and tools, the grey desk, the
// status bar with the list's count
function windowTexture(title, w, h, { pages, lines }) {
  const px = 2048 / w; // pixels to a metre
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = Math.round(h * px);
  const g = c.getContext('2d');
  const m = (v) => v * px;
  g.fillStyle = '#48484b';
  g.fillRect(0, 0, c.width, c.height);
  const desk = g.createLinearGradient(0, m(CHROME.title + CHROME.ribbon), 0, m(CHROME.title + CHROME.ribbon + 0.5));
  desk.addColorStop(0, 'rgba(0,0,0,0.3)');
  desk.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = desk;
  g.fillRect(0, m(CHROME.title + CHROME.ribbon), c.width, m(0.5));
  // the title bar
  g.fillStyle = '#2b579a';
  g.fillRect(0, 0, c.width, m(CHROME.title));
  const bar = m(CHROME.title);
  g.fillStyle = '#ffffff';
  g.fillRect(bar * 0.24, bar * 0.2, bar * 0.6, bar * 0.6);
  g.fillStyle = '#2b579a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${bar * 0.5}px Arial, sans-serif`;
  g.fillText('W', bar * 0.54, bar * 0.53);
  g.fillStyle = '#ffffff';
  g.font = `500 ${bar * 0.42}px Arial, sans-serif`;
  g.fillText(`${title} - Word`, c.width / 2, bar * 0.53);
  g.textAlign = 'right';
  g.font = `400 ${bar * 0.4}px Arial, sans-serif`;
  g.fillText('—     ☐     ✕', c.width - bar * 0.4, bar * 0.5);
  // the ribbon: its tabs (Home under the eye), a row of tools as plain marks
  const top = m(CHROME.title);
  const rib = m(CHROME.ribbon);
  g.fillStyle = '#f3f2f1';
  g.fillRect(0, top, c.width, rib);
  g.fillStyle = '#2b579a';
  g.fillRect(0, top, c.width, rib * 0.36);
  g.textAlign = 'left';
  g.font = `500 ${rib * 0.2}px Arial, sans-serif`;
  let x = bar * 0.3;
  for (const tab of ['File', 'Home', 'Insert', 'Draw', 'Design', 'Layout', 'References', 'Review', 'View', 'Help']) {
    const tw = g.measureText(tab).width + rib * 0.36;
    if (tab === 'Home') {
      g.fillStyle = '#f3f2f1';
      g.fillRect(x, top + rib * 0.06, tw, rib * 0.3);
      g.fillStyle = '#2b579a';
    } else g.fillStyle = '#ffffff';
    g.fillText(tab, x + rib * 0.18, top + rib * 0.2);
    x += tw;
  }
  g.fillStyle = '#5c5b5a';
  const r = rng(13);
  x = bar * 0.4;
  while (x < c.width - bar) {
    const tw = rib * (0.14 + r() * 0.5);
    g.globalAlpha = 0.25 + r() * 0.5;
    g.fillRect(x, top + rib * 0.5, tw, rib * 0.14);
    g.fillRect(x, top + rib * 0.72, tw * (0.5 + r() * 0.5), rib * 0.1);
    x += tw + rib * (0.12 + (r() < 0.2 ? 0.5 : 0));
  }
  g.globalAlpha = 1;
  g.fillStyle = '#c8c6c4';
  g.fillRect(0, top + rib - 2, c.width, 2);
  // the status bar
  const st = m(CHROME.status);
  g.fillStyle = '#2b579a';
  g.fillRect(0, c.height - st, c.width, st);
  g.fillStyle = '#ffffff';
  g.font = `400 ${st * 0.44}px Arial, sans-serif`;
  g.textAlign = 'left';
  g.fillText(`Page 1 of ${pages}     ${lines} lines     English (United Kingdom)`, st * 0.6, c.height - st * 0.48);
  g.textAlign = 'right';
  g.fillText('Read Mode     Print Layout     ─────●─────  100%', c.width - st * 0.6, c.height - st * 0.48);
  const tex = new THREE.CanvasTexture(c);
  sharpen(tex, { color: true });
  return tex;
}

export function build({ doc }) {
  const group = new THREE.Group();
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const lines = doc?.lines ?? [];
  // (its columns want the lines measured, which wants the fonts: `l` is set
  // once they're in; the page count is the same either way)
  let l = layout(lines.length);
  const n = l.pages;
  // (drawn at twice the sheet's pixels where the device can hold them: the type stays clean when the camera comes close)
  const k = budget().tier === 'high' ? 2 : 1;
  const pages = [];
  const highlights = [];
  const span = n * WORLD_W + (n - 1) * GAP;
  const paper = keep(new THREE.BoxGeometry(WORLD_W, WORLD_H, 0.06));
  const edge = keep(new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.9 }));
  const hlGeo = keep(new THREE.PlaneGeometry(1, 1));
  const shadowGeo = keep(new THREE.PlaneGeometry(WORLD_W + 0.5, WORLD_H + 0.5));
  const shadowMat = keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));

  // the window: wide enough for the pages as they stand, a desk's margin round them
  const winW = span + CHROME.desk * 2;
  const winH = WORLD_H + CHROME.desk * 2 + CHROME.title + CHROME.ribbon + CHROME.status;
  const winY = (CHROME.title + CHROME.ribbon - CHROME.status) / 2;
  const BACK = -0.45; // behind the pages' middle

  // (the window's dark board and brass wait for its pages: a black slab
  // hung over the island while the fonts come in reads as something broken)
  group.visible = false;
  const ready = fonts().then(() => {
    const sheet = paperCanvas(k);
    const rule = sheet.getContext('2d');
    rule.font = `500 100px ${FONT}`;
    l = layout(lines.length, columnsFor(lines.map((line) => rule.measureText(line.t).width / 100)));
    for (let p = 0; p < n; p++) {
      const part = pageOf(l, lines.length, p);
      const { rects, canvas } = drawPage(lines, l, part, { i: p, n }, sheet, k);
      const tex = keep(new THREE.CanvasTexture(canvas));
      sharpen(tex, { color: true });
      // (its own light, so it reads in the dark of the void; a little under white, so it's paper and not a lamp)
      const face = keep(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: 0xe9e5dc }));
      // the paper: the printed face to the front, plain stock round the edges and back
      const page = new THREE.Mesh(paper, [edge, edge, edge, edge, face, edge]);
      const x = -span / 2 + WORLD_W / 2 + p * (WORLD_W + GAP);
      page.position.set(x, 0, Math.abs(x) * 0.18);
      page.rotation.y = -x * 0.022;
      page.userData.rects = rects;
      page.userData.paint = (mark) => {
        drawPage(lines, l, part, { i: p, n }, sheet, k, mark, canvas);
        tex.needsUpdate = true;
      };
      group.add(page);
      pages.push(page);
      // its shadow on the desk behind it
      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.position.set(x + 0.12, -0.14, BACK + 0.02);
      shadow.raycast = () => {};
      group.add(shadow);
      const hl = new THREE.Mesh(hlGeo, keep(new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false })));
      hl.visible = false;
      hl.raycast = () => {}; // (the pointer reads the page under it)
      hl.position.z = 0.032;
      page.add(hl);
      highlights.push(hl);
    }
    const win = new THREE.Mesh(keep(new THREE.PlaneGeometry(winW, winH)), keep(new THREE.MeshBasicMaterial({ map: keep(windowTexture(doc?.title ?? 'Document.docx', winW, winH, { pages: n, lines: lines.length })), toneMapped: false, color: 0xd8d8d8 })));
    win.position.set(0, winY, BACK);
    win.raycast = () => {};
    group.add(win);
    group.visible = true;
  });
  // the brass round the window, and a dark board behind it (so its back isn't a mirrored Word)
  const brass = keep(new THREE.MeshStandardMaterial({ color: 0xe0aa3e, metalness: 1, roughness: 0.5, envMapIntensity: 0.5 }));
  const T = 0.16;
  for (const [w, h, x, y] of [[winW + T * 2, T, 0, winH / 2 + T / 2], [winW + T * 2, T, 0, -winH / 2 - T / 2], [T, winH, -winW / 2 - T / 2, 0], [T, winH, winW / 2 + T / 2, 0]]) {
    const bar = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, 0.22)), brass);
    bar.position.set(x, winY + y, BACK);
    group.add(bar);
  }
  const board = new THREE.Mesh(keep(new THREE.BoxGeometry(winW, winH, 0.08)), keep(new THREE.MeshStandardMaterial({ color: 0x1a0c0a, roughness: 0.6 })));
  board.position.set(0, winY, BACK - 0.05);
  group.add(board);

  let marked = -1;
  const toPx = (rect) => ({ cx: ((rect.x0 + rect.x1) / 2 / PAGE.w - 0.5) * WORLD_W, cy: (0.5 - (rect.y0 + rect.y1) / 2 / PAGE.h) * WORLD_H, w: ((rect.x1 - rect.x0) / PAGE.w) * WORLD_W, h: (l.line / PAGE.h) * WORLD_H });

  return {
    group,
    pages,
    ready,
    lineAt(hit) {
      // only the printed face: the back and the edges have no lines
      if (!hit?.uv || !hit.object?.userData.rects || hit.face?.materialIndex !== 4) return null;
      const px = hit.uv.x * PAGE.w;
      const py = (1 - hit.uv.y) * PAGE.h;
      const r = hit.object.userData.rects.find((q) => py >= q.y0 && py < q.y1 && px >= q.x0 - 40 && px <= q.right + 20);
      return r ? { ...lines[r.line], i: r.line } : null;
    },
    // light up line `i` (a doc line's index), or none
    setHover(i) {
      pages.forEach((page, p) => {
        const hl = highlights[p];
        const r = page.userData.rects.find((q) => q.line === i);
        hl.visible = Boolean(r);
        if (!r) return;
        const b = toPx(r);
        hl.position.set(b.cx, b.cy, 0.032);
        hl.scale.set(b.w, b.h * 1.05, 1);
      });
    },
    mark(x) {
      if (x === marked) return;
      marked = x;
      for (const page of pages) page.userData.paint?.(x);
    },
    dispose() {
      for (const d of disposables) d.dispose?.();
    },
  };
}

export const DOC_SIZE = { w: WORLD_W, h: WORLD_H };
