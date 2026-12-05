import { describe, expect, it } from 'vitest';
import { paintGround } from '../../../lib/three/groundmap';
import { groundArrays } from './groundArrays';
import { createGroundJobs, siteSlice } from './groundJob';
import { groundPainter } from './groundPaint';
import { areaAt, roamGround, roamOn } from './roam';
import { LANDABLE, siteOf } from './sites';
import { gridFrom, heightGrid, makeHeight } from './terrain';

const GRID = { n: 32, grow: 1.5 };
const MAP = { size: 16, heightSize: 8 };

describe('siteSlice', () => {
  it('is plain data a worker can be sent, for every world the free roam walks', () => {
    for (const id of LANDABLE) {
      const site = siteOf(id);
      if (!roamOn(site, null)) continue;
      const slice = siteSlice(site, roamGround(site.ground, site));
      expect(structuredClone(slice), id).toEqual(slice);
    }
  });

  it('keeps what the paint and the grass read: the pads and the places’ flats', () => {
    const site = { id: 'x', ground: { seed: 2 }, land: { at: [3, 4] }, things: [{ kind: 'pad', at: [1, 2], opts: { r: 9 }, quest: () => {} }, { kind: 'crates', at: [0, 0] }], places: [{ at: [10, 10], flat: { r: 20 }, things: [{ kind: 'pad', at: [0, 1] }], quests: [() => {}] }] };
    expect(siteSlice(site)).toEqual({ id: 'x', ground: { seed: 2 }, grass: null, water: null, paving: null, land: { at: [3, 4] }, things: [{ kind: 'pad', at: [1, 2], opts: { r: 9, shape: undefined } }], places: [{ at: [10, 10], flat: { r: 20 }, things: [{ kind: 'pad', at: [0, 1], opts: { r: undefined, shape: undefined } }] }] });
  });
});

describe('createGroundJobs', () => {
  // (a world with grass, water's edge and a far land: Lothal's, as the roam has it)
  const site = siteOf('lothal');
  const slice = structuredClone(siteSlice(site, roamGround(site.ground, site)));
  const shade = [{ at: [1290, 40], r: 30 }];
  const centre = [1280, 0];
  const out = createGroundJobs({ site: slice, grid: GRID, map: MAP, shade })(centre);

  it('samples the grid the frame’s own path would', () => {
    const grid = heightGrid(makeHeight(roamGround(site.ground, site)), { ...GRID, centre });
    expect(out.heights).toEqual(grid.heights);
    const back = gridFrom(out.heights, { ...GRID, centre });
    expect(back.centre).toEqual(centre);
    for (const [x, z] of [[1280, 0], [1000.5, 333.25], [4000, -2000]]) expect(back.heightAt(x, z)).toBe(grid.heightAt(x, z));
  });

  it('makes the mesh’s arrays of it', () => {
    const arrays = groundArrays(gridFrom(out.heights, { ...GRID, centre }));
    arrays.step(Infinity);
    expect(out.pos).toEqual(arrays.pos);
    expect(out.nor).toEqual(arrays.nor);
    expect(out.index).toEqual(arrays.index);
  });

  it('paints the map’s square as the ground map does, byte for byte, and lifts its heights', () => {
    const grid = gridFrom(out.heights, { ...GRID, centre });
    const painter = groundPainter(site, grid, { shade });
    const area = areaAt(centre);
    expect(out.texels).toEqual(paintGround({ area, size: MAP.size, paint: painter.paint }));
    expect(out.lifted).toHaveLength(64);
    expect(out.lifted[0]).toBe(Math.fround(grid.heightAt(area.x0 + area.w / 16, area.z0 + area.d / 16)));
  });

  it('makes no map where there is none', () => {
    const bare = createGroundJobs({ site: slice, grid: GRID })(centre);
    expect(bare.texels).toBeNull();
    expect(bare.lifted).toBeNull();
    expect(bare.heights).toEqual(out.heights);
  });
});
