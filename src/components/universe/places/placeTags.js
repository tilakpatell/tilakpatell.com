// The generated places' name tags over the flight: a pool of spans in the
// scene's tag box (the pilots' own box, .universe-tags), each the place's
// name and how far it is on one line, set as text and never as markup. One
// sample tag supplies the current font metrics without a layout read each
// frame. Each tag is written only when what it shows changes. They are laid
// out by the nav map's own placer (chartLabels.js), the frame as its box, the
// most important first: a name with no clear side is left off. The light the
// nose is on (`aim`) is marked, so the one J jumps to reads first.
//
// createPlaceTags(box, { onPick, doc = box.ownerDocument }) → { show(list,
//   frame) → the places whose tags were shown, dispose() }
//   list: [{ id, name, dist, x, y, r?, aim? }] in screen pixels, most important first
//   (r: how far round its point no tag may cover, the highlight's ring round
//   the one aimed at, sky/twinkle.js's RING_CLEAR; its own point's 4 else;
//   aim: the one the nose is on, marked data-aim);
//   frame: { w, h, rect?, obstacles? }, the scene's size in CSS pixels,
//   its open part and any visible signs, names and the nose's reticle
// farText(dist) → the distance as the tag says it, '' once it would read 0 (in its reach, parked at it)
// tagSize(name, distText) → [w, h]: one line, the name and the distance in the mono face (no gap with none)
//   at 12 px (the HUD’s label, hud.css), a gap between, in the chip's padding and border (TAG)

import { placeLabels } from '../chartLabels';
import { shortDistance } from '../nav';

// (the chip round the words, in pixels: hud.css's .universe-place-tag, kept in step. The owner, 2026-12-08: the
// sky's labels were “too large and sometimes weird”: two lines 36 tall, now one 20 tall)
export const TAG = Object.freeze({ h: 20, pad: 6, border: 1, gap: 5, advance: 6.6 });
export const TAG_H = TAG.h;
// (how far, as the tag says it: nothing once it would read 0, parked at it or in its reach, where a 0 read as a fault)
export const farText = (dist) => {
  const t = shortDistance(dist);
  return t === '0' ? '' : t;
};
export const tagSize = (name, distText, { advance = TAG.advance, height = TAG.h } = {}) => [2 * (TAG.pad + TAG.border) + (distText ? TAG.gap : 0) + advance * (name.length + distText.length), height];
const DOT = 4; // (the place's own point, which no other tag may cover)
const SAMPLE = '0000000000';

export function createPlaceTags(box, { onPick = () => {}, doc = box?.ownerDocument } = {}) {
  const pool = []; // { el, name, small, id, text, far, at, on, aim }
  const nodes = () => {
    const el = doc.createElement('span');
    el.className = 'universe-place-tag';
    const name = doc.createElement('b');
    const small = doc.createElement('small');
    el.appendChild(name);
    el.appendChild(small);
    return { el, name, small };
  };
  const make = () => {
    const { el, name, small } = nodes();
    const tag = { el, name, small, id: null, text: null, far: null, at: null, on: false, aim: false };
    el.addEventListener('click', () => tag.id && onPick(tag.id));
    box.appendChild(el);
    pool.push(tag);
    return tag;
  };
  let metrics;
  let sample;
  let observer;
  const Observe = doc?.defaultView?.ResizeObserver;
  if (box && Observe) {
    const { el, name, small } = nodes();
    sample = el;
    sample.className += ' universe-place-tag-measure';
    name.textContent = small.textContent = SAMPLE;
    box.appendChild(sample);
    observer = new Observe(([entry]) => {
      // (the sample is the name and the distance, ten figures each, on its one line with the gap between)
      const height = entry.borderBoxSize?.[0]?.blockSize ?? sample.offsetHeight;
      if (entry.contentRect.width > TAG.gap && height > 0) metrics = { advance: (entry.contentRect.width - TAG.gap) / (2 * SAMPLE.length), height: Math.ceil(height) };
    });
    observer.observe(sample);
  }
  const off = (tag) => {
    if (!tag.on) return;
    tag.on = false;
    tag.el.toggleAttribute('data-on', false);
    if (tag.aim) tag.el.toggleAttribute('data-aim', (tag.aim = false));
  };
  return {
    show(list, frame) {
      if (!box || !doc) return [];
      const items = list.map((p) => {
        const far = farText(p.dist);
        const [w, h] = tagSize(p.name, far, metrics);
        return { id: p.id, x: p.x, y: p.y, w, h, r: p.r ?? DOT, far };
      });
      const { x = 0, y = 0, w = frame.w, h = frame.h } = frame.rect ?? {};
      const spots = placeLabels(items, { box: { x0: x, y0: y, x1: x + w, y1: y + h }, obstacles: frame.obstacles });
      const visible = [];
      while (pool.length < list.length) make();
      for (let i = 0; i < pool.length; i++) {
        const tag = pool[i];
        const p = list[i];
        const spot = p ? spots.get(p.id) : null;
        if (!p || !spot || spot.off) {
          off(tag);
          continue;
        }
        visible.push(p);
        tag.id = p.id;
        if (tag.text !== p.name) tag.name.textContent = tag.text = p.name;
        const far = items[i].far;
        if (tag.far !== far) tag.small.textContent = tag.far = far;
        const at = `translate(${Math.round(p.x + spot.dx)}px, ${Math.round(p.y + spot.dy)}px)`;
        if (tag.at !== at) tag.el.style.transform = tag.at = at;
        const aim = Boolean(p.aim);
        if (tag.aim !== aim) tag.el.toggleAttribute('data-aim', (tag.aim = aim));
        if (!tag.on) {
          tag.on = true;
          tag.el.toggleAttribute('data-on', true);
        }
      }
      return visible;
    },
    dispose() {
      observer?.disconnect();
      sample?.remove();
      for (const tag of pool) tag.el.remove();
      pool.length = 0;
    },
  };
}
