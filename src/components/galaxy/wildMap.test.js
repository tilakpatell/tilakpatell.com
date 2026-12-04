import { describe, expect, it } from 'vitest';
import { SYSTEMS } from './systems';
import { allWilds, wildsIn } from './wilds';
import { FIT, FRAME, toBox } from './mapView';
import { WILD_NAMES_AT, everySystem, mapAt, wildAt, wildHands, wildItems, wildPaths } from './wildMap';

const wilds = allWilds();
const BOX = 600;
// (a view zoomed in on a map point, k times the whole map: the stage's)
const zoomedOn = ([x, z], k) => {
  const [u, w] = [(x - FRAME.x0) / FRAME.size, (z - FRAME.z0) / FRAME.size];
  return { k, x: 0.5 - k * u, y: 0.5 - k * w };
};
const inBox = (view, p) => toBox(view, p).map((v) => v * BOX);
// (a crowded square's middle: the Core's)
const crowded = wilds.reduce((best, s) => (wildsIn(Math.floor(s.pos[0]), Math.floor(s.pos[1])).length > wildsIn(Math.floor(best.pos[0]), Math.floor(best.pos[1])).length ? s : best));
const square = [Math.floor(crowded.pos[0]) + 0.5, Math.floor(crowded.pos[1]) + 0.5];

describe('the uncharted systems on the galaxy map', () => {
  it('draw every one as a dot, one path a colour a block of squares: hundreds of elements, not thousands', () => {
    const paths = wildPaths();
    expect(new Set(paths.map((p) => p.color))).toEqual(new Set(wilds.map((s) => s.accent)));
    expect(new Set(paths.map((p) => p.key)).size).toBe(paths.length);
    expect(paths.length).toBeLessThan(600);
    expect(paths.reduce((n, p) => n + p.d.split('M').length - 1, 0)).toBe(wilds.length);
    const s = wilds[0];
    expect(paths.filter((p) => p.d.includes(`M${s.pos[0]} ${s.pos[1]}h0`)).map((p) => p.color)).toEqual([s.accent]);
  });

  it('are found after the films’ worlds and the charted ones', () => {
    const every = everySystem();
    expect(every.slice(0, SYSTEMS.length)).toEqual(SYSTEMS);
    expect(every.length).toBe(SYSTEMS.length + wilds.length);
  });

  it('turn a point in the box back into the map point under it', () => {
    const view = zoomedOn([12, 10], 2.5);
    for (const p of [[12, 10], [3.2, 17.9], [20.1, 4]]) {
      const back = mapAt(view, BOX, inBox(view, p));
      expect(back[0]).toBeCloseTo(p[0], 6);
      expect(back[1]).toBeCloseTo(p[1], 6);
    }
  });

  it('go unnamed on the whole galaxy, but for the one picked and where you are, named as any', () => {
    expect(wildItems(FIT, BOX)).toEqual([]);
    const [a, b] = [wilds[10], wilds[400]];
    const items = wildItems(FIT, BOX, { pick: a.id, current: b.id });
    expect(items.map((i) => [i.id, i.prio, Boolean(i.optional)])).toEqual([
      [b.id, 100, false],
      [a.id, 90, false],
    ]);
    // (a canon pick is HoloMap.jsx's own)
    expect(wildItems(FIT, BOX, { pick: 'tatooine', current: 'hoth' })).toEqual([]);
  });

  it('come in zoomed, a few a square and more the closer you are, the official map’s first, each only if it has room', () => {
    const k = Math.max(1, (WILD_NAMES_AT * FRAME.size) / BOX + 0.01);
    const near = wildItems(zoomedOn(square, k), BOX);
    const nearer = wildItems(zoomedOn(square, 4), BOX);
    expect(near.length).toBeGreaterThan(0);
    for (const items of [near, nearer]) {
      for (const it of items) {
        expect(it.optional).toBe(true);
        expect(it.prio).toBeLessThanOrEqual(0);
        expect(it.x).toBeGreaterThanOrEqual(0);
        expect(it.x).toBeLessThanOrEqual(BOX);
        expect(it.y).toBeGreaterThanOrEqual(0);
        expect(it.y).toBeLessThanOrEqual(BOX);
      }
      // (never every system on the view: a bounded few to place, however crowded)
      expect(items.length).toBeLessThan(400);
    }
    const inSquare = (items) => items.filter((it) => wildsIn(Math.floor(crowded.pos[0]), Math.floor(crowded.pos[1])).some((s) => s.id === it.id));
    expect(inSquare(nearer).length).toBeGreaterThan(inSquare(near).length);
    const listed = wildsIn(Math.floor(crowded.pos[0]), Math.floor(crowded.pos[1])).some((s) => s.listed);
    if (listed) for (const it of inSquare(nearer)) expect(wilds.find((s) => s.id === it.id).listed).toBe(true);
    expect(wildItems(zoomedOn(square, 1.2), 300)).toEqual([]); // (a phone's map, not zoomed enough)
  });

  it('are pressed by the nearest to the point, within reach', () => {
    const view = zoomedOn(crowded.pos, 3);
    expect(wildAt(view, BOX, inBox(view, crowded.pos), 10)).toBe(crowded.id);
    // (out past the rim, nothing)
    expect(wildAt(FIT, BOX, [2, 2], 10)).toBeNull();
  });

  it('take a press on the map near a dot, and leave a system button’s press to it', () => {
    const view = zoomedOn(crowded.pos, 3);
    const [x, y] = inBox(view, crowded.pos);
    const box = { current: { getBoundingClientRect: () => ({ left: 10, top: 20, width: BOX, height: BOX }) } };
    const picked = [];
    const hovered = [];
    const on = (hover) => wildHands({ box, view, hover, onChoose: (id) => picked.push(id), onHover: (id) => hovered.push(id) });
    const map = { closest: () => null };
    const button = { closest: (sel) => (sel === '.holomap-system' ? {} : null) };
    const ev = (target, extra = {}) => ({ target, clientX: x + 10, clientY: y + 20, ...extra });
    on(null).onClick(ev({ ...map }, { nativeEvent: { pointerType: 'mouse' } }));
    on(null).onClick(ev({ ...button }));
    expect(picked).toEqual([crowded.id]);
    on(null).onPointerMove(ev({ ...map }, { pointerType: 'mouse' }));
    on(crowded.id).onPointerMove(ev({ ...map }, { pointerType: 'mouse' })); // (already hovered: no change)
    on(crowded.id).onPointerMove(ev({ ...map }, { pointerType: 'mouse', clientX: -500 })); // (off it: let go)
    on('tatooine').onPointerMove(ev({ ...map }, { pointerType: 'mouse', clientX: -500 })); // (a film's world's hover is its button's)
    on(crowded.id).onPointerLeave();
    expect(hovered).toEqual([crowded.id, null, null]);
  });
});
