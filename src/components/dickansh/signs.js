// The painted signs of a Telugu picture hall: a cloth banner, a marquee, a
// HOUSE FULL board, the band of words round the island's rim. They are drawn
// on canvases in Telugu, in Noto Sans Telugu, which the world serves itself
// (its 600 and 700, imported with the page, src/pages/Dickansh.jsx) so every
// device draws it the same; teluguReady() waits for it, and the scene waits
// on that before it paints a sign (./scene.js). If it never comes (offline,
// blocked), every letter would be the same empty box, so canTelugu() looks
// first and each line carries its Latin spelling to fall back on.
//
// teluguReady() → a promise, settled once the face has loaded or given up
//   (WAIT at most); canTelugu() → whether a Telugu letter can be drawn here
//
// paintSign({ w, h, bg, edge, lines }) → a CanvasTexture; a line is
//   { te?, en, y, size, color?, stroke?, weight?, max? } (y and size in canvas px)
// tickerTexture(words) → the rim's band, its words repeated end to end
// catenary(a, b, sag, n) → n + 1 points of a rope hung from a to b

import * as THREE from 'three';
import { anisoFor } from './filtering';

const TELUGU = "'Noto Sans Telugu', 'Kohinoor Telugu', 'Telugu Sangam MN', 'Nirmala UI', Gautami, 'Lohit Telugu', sans-serif";
const LATIN = 'Cinzel, Georgia, serif';

export const WORDS = {
  never: { te: 'తగ్గేదే లే', en: 'THAGGEDHE LE' },
  film: { te: 'పుష్ప 2 · ది రూల్', en: 'PUSHPA 2 · THE RULE' },
  today: { te: 'నేడే విడుదల', en: 'RELEASING TODAY' },
  shows: { te: 'రోజూ 4 ఆటలు', en: '4 SHOWS DAILY' },
  full: { te: 'హౌస్ ఫుల్', en: 'HOUSE FULL' },
  towels: { te: 'టవల్ సెంటర్', en: 'TOWEL CENTRE' },
  net: { te: 'ఇంటర్నెట్ సెంటర్', en: 'NET CENTRE' },
  hall: { te: 'సినిమా హాలు', en: 'PICTURE HALL' },
  tiffin: { te: 'టిఫిన్ సెంటర్', en: 'TIFFIN CENTRE' },
  wildfire: { te: 'వైల్డ్ ఫైర్', en: 'WILDFIRE' },
};

const WAIT = 2500; // ms: the longest the world waits for its Telugu face
let telugu = null;
let settled = false; // (the served face has loaded, or won't)
let ready = null;

export function teluguReady() {
  if (ready) return ready;
  const fonts = typeof document === 'undefined' ? null : document.fonts;
  if (!fonts?.load) {
    settled = true;
    return (ready = Promise.resolve());
  }
  const load = Promise.all(['600', '700'].map((w) => fonts.load(`${w} 32px 'Noto Sans Telugu'`, 'క'))).catch(() => {});
  ready = Promise.race([load, new Promise((done) => setTimeout(done, WAIT))]).then(() => {
    settled = true;
    if (telugu === false) telugu = null; // (asked too early: ask again)
  });
  return ready;
}

// is there a Telugu face here? A letter and a code point that is no letter
// are drawn and measured: without a face both are the missing-glyph box (the
// same picture in one browser, the same width in another). A no is only kept
// once the served face has had its chance: asked before, it's asked again.
export function canTelugu() {
  if (telugu !== null) return telugu;
  if (typeof document === 'undefined') return (telugu = false);
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 48;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.font = `32px ${TELUGU}`;
    g.textBaseline = 'middle';
    const ink = (ch) => {
      g.clearRect(0, 0, 48, 48);
      g.fillText(ch, 6, 24);
      return g.getImageData(0, 0, 48, 48).data.join();
    };
    const letter = 'క';
    const none = '఍';
    const can = ink(letter) !== ink(none) && Math.abs(g.measureText(letter).width - g.measureText(none).width) > 0.01;
    if (can || settled) telugu = can;
    return can;
  } catch {
    return (telugu = false);
  }
}

// a line's words and face: Telugu where it can be drawn, else as spelt in
// Latin. A line already said ({ text, family }, as a sign spreads say()'s
// answer into its line) is kept as it is; a line with no Latin keeps its
// Telugu; and a line with neither is blank, never the word "undefined"
export function say(line) {
  if (typeof line?.text === 'string') return { text: line.text, family: line.family ?? LATIN };
  if (line?.te && (canTelugu() || line.en == null)) return { text: line.te, family: TELUGU };
  return { text: line?.en ?? '', family: LATIN };
}

async function fonts() {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.all([document.fonts.load('700 64px Cinzel'), document.fonts.load(`700 64px ${TELUGU}`, WORDS.never.te)]);
  } catch {
    /* whatever's there will do */
  }
}

function fit(g, text, max, size, weight, family) {
  let s = size;
  do {
    g.font = `${weight} ${s}px ${family}`;
    s -= 2;
  } while (g.measureText(text).width > max && s > 12);
}

function finish(c, repeat = null) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisoFor('text');
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(repeat, 1);
  }
  return t;
}

export async function paintSign({ w = 1024, h = 256, bg = '#8f0f1a', edge = '#f2c562', lines = [] }) {
  await fonts();
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  // hand-painted: the ground a little uneven, a double line round it
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, bg);
  grd.addColorStop(1, '#000');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.28;
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 1;
  g.strokeStyle = edge;
  g.lineWidth = Math.max(4, h * 0.035);
  g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9);
  g.lineWidth = Math.max(1.5, h * 0.01);
  g.strokeRect(h * 0.1, h * 0.1, w - h * 0.2, h * 0.8);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  for (const line of lines) {
    const { text, family } = say(line);
    fit(g, text, line.max ?? w - h * 0.5, line.size, line.weight ?? 700, family);
    if (line.stroke) {
      g.strokeStyle = line.stroke;
      g.lineWidth = line.size * 0.14;
      g.strokeText(text, w / 2, line.y);
    }
    g.fillStyle = line.color ?? '#ffd84a';
    g.fillText(text, w / 2, line.y);
  }
  return finish(c);
}

// the band round the rim: the words one after another, a star between, gold on red
export async function tickerTexture(words, { repeat = 4 } = {}) {
  await fonts();
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#5e0a12';
  g.fillRect(0, 0, 2048, 128);
  g.fillStyle = '#e8b44c';
  g.fillRect(0, 0, 2048, 7);
  g.fillRect(0, 121, 2048, 7);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const cell = 2048 / words.length;
  words.forEach((word, i) => {
    const { text, family } = say(word);
    fit(g, text, cell - 130, 70, 700, family);
    g.fillStyle = i % 2 ? '#fff1c4' : '#ffd24a';
    g.fillText(text, cell * (i + 0.5) + 26, 66);
    g.fillStyle = '#ff8a1e';
    g.font = `700 44px ${LATIN}`;
    g.fillText('✦', cell * i + 36, 64);
  });
  return finish(c, repeat);
}

export function catenary(a, b, sag, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= sag * 4 * t * (1 - t);
    pts.push(p);
  }
  return pts;
}
