// The generated places' name tags over the flight: a pool of spans in the
// scene's tag box (the pilots' own box, .universe-tags), each the place's
// name and how far it is, set as text and never as markup. One sample tag
// supplies the current font metrics without a layout read each frame.
// Each tag is written only when what it shows changes. They are laid out by the
// nav map's own placer (chartLabels.js), the frame as its box, the most
// important first: a name with no clear side is left off.
//
// createPlaceTags(box, { onPick, doc = box.ownerDocument }) → { show(list,
//   frame) → the places whose tags were shown, dispose() }
//   list: [{ id, name, dist, x, y, r? }] in screen pixels, most important first
//   (r: how far round its point no tag may cover, the highlight's ring round
//   the one aimed at, sky/twinkle.js's RING_CLEAR; its own point's 4 else);
//   frame: { w, h, rect?, obstacles? }, the scene's size in CSS pixels,
//   its open part and any visible signs and names
// tagSize(name, distText) → [w, h], in the mono face at 12 px

import { placeLabels } from '../chartLabels';
import { shortDistance } from '../nav';

export const TAG_H = 34;
export const tagSize = (name, distText, { advance = 7.5, height = TAG_H } = {}) => [18 + advance * Math.max(name.length, distText.length), height];
const DOT = 4; // (the place's own point, which no other tag may cover)
const SAMPLE = '0000000000';

export function createPlaceTags(box, { onPick = () => {}, doc = box?.ownerDocument } = {}) {
  const pool = []; // { el, name, small, id, text, far, at, on }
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
    const tag = { el, name, small, id: null, text: null, far: null, at: null, on: false };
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
      const height = entry.borderBoxSize?.[0]?.blockSize ?? sample.offsetHeight;
      if (entry.contentRect.width > 0 && height > 0) metrics = { advance: entry.contentRect.width / SAMPLE.length, height: Math.ceil(height) };
    });
    observer.observe(sample);
  }
  const off = (tag) => {
    if (!tag.on) return;
    tag.on = false;
    tag.el.toggleAttribute('data-on', false);
  };
  return {
    show(list, frame) {
      if (!box || !doc) return [];
      const items = list.map((p) => {
        const far = shortDistance(p.dist);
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
