import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import MiniMap from './MiniMap';
import NavChart from './chart/NavChart';
import { DESTINATIONS } from './nav';
import { byId } from './universes';
import { FRAMES, project, toFrame } from './chart/projection';
import { HAND_MARKS } from './chart/marks';
import { miniView } from './chart/place';
import { stageFrame } from './chart/stage';

const ids = (html) => [...html.matchAll(/<li[^>]*data-id="([^"]+)"/g)].map((m) => m[1]);
const uv = (html, id, f) => {
  const tag = html.match(new RegExp(`<li[^>]*data-id="${id}"[^>]*>`))[0];
  const [, l, t] = /left:([-\d.e]+)%;top:([-\d.e]+)%/.exec(tag);
  return [((l / 100) * f.w - f.cx) / f.r, ((t / 100) * f.h - f.cy) / f.r];
};

describe('the mini-map', () => {
  it('shows every hand-made place, wonder and moon, and no orbit rings', () => {
    const html = renderToStaticMarkup(<MiniMap onSelect={() => {}} />);
    expect(ids(html)).toEqual(expect.arrayContaining(DESTINATIONS.filter((d) => d.kind !== 'system').map((d) => d.id)));
    expect(ids(html).filter((id) => id === 'sun')).toHaveLength(1);
    expect(html).not.toContain('minimap-orbit');
    expect(html).not.toContain('minimap-ship');
  });
  it('keeps the teaser to the worlds, by their own labels', () => {
    const html = renderToStaticMarkup(<MemoryRouter><MiniMap kind="fandom" linkTo={(id) => `/universe/${id}`} /></MemoryRouter>);
    expect(ids(html).every((id) => byId(id)?.kind === 'fandom')).toBe(true);
    expect(html).toContain(byId('marvel').label);
  });
  it('renders label offsets on both sides of the marks and names a selected mark in a crowd', () => {
    const html = renderToStaticMarkup(<MiniMap onSelect={() => {}} />);
    const offsets = [...html.matchAll(/class="minimap-name" style="--name-x:([^;]+);--name-y:([^;]+);[^"]+"(?! data-off)/g)];
    expect(offsets.some(([, x]) => parseFloat(x) < 0)).toBe(true);
    expect(offsets.some(([, x]) => parseFloat(x) > 0)).toBe(true);

    const crowded = html.split('</li>').find((item) => item.includes('data-off'));
    const id = crowded?.match(/<li[^>]*data-id="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    const selected = renderToStaticMarkup(<MiniMap selected={id} onSelect={() => {}} />);
    const item = selected.split('</li>').find((part) => part.includes(`data-id="${id}"`));
    expect(item).toContain('aria-pressed="true"');
    expect(item).not.toContain('data-off');
    expect(ids(selected)).toEqual(ids(html));
  });
  it('keeps the pointer area at each dot clear of nearby distinct centres', () => {
    const html = renderToStaticMarkup(<MiniMap selected="home" onSelect={() => {}} />);
    const frame = FRAMES.mini;
    const footprints = [...html.matchAll(/<li style="[^"]*--dot-hit-radius:([^"]+)px"[^>]*data-id="([^"]+)"/g)].map(([, radius, id]) => ({
      radius: Number(radius),
      at: uv(html, id, frame),
    }));
    expect(footprints).toHaveLength(ids(html).length);
    for (const { at: [x, y], radius } of footprints) {
      const distinct = footprints.map(({ at: [a, b] }) => Math.hypot(x - a, y - b) * frame.r).filter((d) => d >= 1);
      expect(radius).toBeGreaterThan(0);
      expect(radius * 2).toBeLessThanOrEqual(Math.min(...distinct) + 1e-9);
    }
  });
  it('places each mark where the nav map would on the same view: one projection', () => {
    const mini = renderToStaticMarkup(<MiniMap onSelect={() => {}} />);
    const shown = HAND_MARKS.filter((m) => m.pickable);
    // (the nav map's chart on the mini-map's own view, which has no lens: the radial scale, on a stage big enough for all of it)
    const stage = stageFrame({ w: 2400, h: 2400 });
    const nav = renderToStaticMarkup(<NavChart view={miniView(shown)} frame={stage} marks={shown} />);
    const both = ids(mini).filter((id) => ids(nav).includes(id));
    expect(both.length).toBeGreaterThan(10);
    // (a mark past either frame's edge is pinned to it, chart/projection.js's toFrame, each frame's own way: the Solar
    // System's outer planets, high on the ecliptic's tilt, are past the nav stage's clear box)
    let compared = 0;
    for (const id of both) {
      const mark = shown.find((m) => m.id === id);
      const p = project(miniView(shown), mark.at);
      if (toFrame(FRAMES.mini, [p.u, p.v]).edge || toFrame(stage, [p.u, p.v]).edge) continue;
      const a = uv(mini, id, FRAMES.mini);
      compared++;
      const b = uv(nav, id, stage);
      expect(a[0]).toBeCloseTo(b[0], 9);
      expect(a[1], id).toBeCloseTo(b[1], 9);
    }
    expect(compared).toBeGreaterThan(10);
  });
  it('keeps a far ship on the map when it is given one', () => {
    const html = renderToStaticMarkup(<MiniMap onSelect={() => {}} ship={{ x: 5e6, y: 0, z: 0, heading: 0 }} />);
    expect(html.match(/<g[^>]*class="minimap-ship"[^>]*>/)?.[0]).toContain('data-edge');
  });
});
