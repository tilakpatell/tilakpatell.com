import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { createWater } from '../water';
import { OCEAN_LEVELS } from './levels';
import { SEA_LIGHT, SEA_VERTEX } from './seaSurface';
import { SEA_ASTRA, SEA_OWN } from './switches';

const spec = { round: {}, seed: 741, palette: { accent: '#337799', skyLow: '#99aaee', skyHigh: '#224477' } };
const make = (kind, extra = {}, astra) => ({ ...spec, astra, water: { kind, level: 0, ...extra } });
function compile(material) {
  const sh = { ...T.ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(sh);
  return sh;
}
const renderer = () => ({
  extensions: { has: () => true }, capabilities: { getMaxAnisotropy: () => 16 }, xr: { enabled: false }, info: { autoReset: true }, shadowMap: { autoUpdate: true },
  getRenderTarget: () => null, setRenderTarget: () => {}, render: vi.fn(),
});

describe('the spectral sea’s surface', () => {
  it('lifts the sheet by the tiles and lights every pixel from them: fresnel, whitecaps, the bed’s depth, the weather’s silt', () => {
    const w = createWater(new T.Scene(), make('sea', { chop: .8, deep: '#123456' }), { tier: 'high', touch: false });
    const sh = compile(w.mesh.material);
    expect(sh.vertexShader).toContain(SEA_VERTEX);
    expect(sh.vertexShader).toContain('attribute float aCell');
    expect(sh.fragmentShader).toContain(SEA_LIGHT);
    for (const piece of ['liquidFresnel', 'whitecap', 'waterPath', 'transmittance', 'silt', 'float shore = contact.x', 'hiddenSlopes']) expect(sh.fragmentShader).toContain(piece);
    expect(w.mesh.receiveShadow).toBe(true);
    expect(sh.uniforms.uDeepSea.value.getHexString()).toBe('123456');
    const free = vi.fn();
    sh.uniforms.uContact.value.addEventListener('dispose', free);
    w.dispose();
    expect(free).toHaveBeenCalledOnce();
  });

  it('reads the bed’s depth for a sea and a lake alike', () => {
    for (const kind of ['sea', 'lake']) {
      const w = createWater(new T.Scene(), make(kind, { chop: .37 }), { tier: 'low', touch: false });
      expect(compile(w.mesh.material).uniforms.uContact.value.format).toBe(T.RGFormat);
      w.dispose();
    }
  });

  it('raises the waves and the whitecaps in a wind and stirs up silt, without moving a crest, the anchor or the mean level', () => {
    const w = createWater(new T.Scene(), make('sea', { chop: .21 }, { gravity: 10, seed: 3.5 }), { tier: 'high', touch: false });
    const u = compile(w.mesh.material).uniforms;
    const place = (weather) => w.place({ x: 80, z: -20, y: 90 }, [0, 3, 0], 71, weather);
    place();
    const calm = { metres: u.uMetres.value.clone(), force: u.uSeaForce.value.clone(), train: u.uTrain.value.clone(), anchor: u.uAnchor.value.clone(), modes: w.sea.tiles.sea[1].modes.slice(), table0: w.sea.tiles.table[0] };
    place({ wind: .9, wet: .68, runoff: .72, snow: .2, dust: .13 });
    expect(u.uMetres.value.y).toBeGreaterThan(calm.metres.y);
    expect(u.uSeaForce.value.x).toBeGreaterThan(calm.force.x);
    expect(u.uSeaForce.value.y).toBeGreaterThan(calm.force.y);
    // (the long trains' phases and the tiles' anchor are the clock's and the place's alone)
    expect(u.uTrain.value).toEqual(calm.train);
    expect(u.uAnchor.value).toEqual(calm.anchor);
    // (each wave keeps its direction and its frequency: only its share of the energy has moved)
    const windy = w.sea.tiles.sea[1].modes;
    for (let i = 0; i < windy.length; i += 4) expect([windy[i], windy[i + 1], windy[i + 2]]).toEqual([calm.modes[i], calm.modes[i + 1], calm.modes[i + 2]]);
    expect(w.mesh.position.y).toBe(-3);
    expect(u.uWaterWeather.value.toArray()).toEqual([.68, .2, .72, .13]);
    // (and the glint's table is rougher at every cut-off)
    expect(w.sea.tiles.table[0]).toBeGreaterThan(calm.table0);
    expect(u.uVarTable.value).toBe(w.sea.tiles.variance);
    place();
    expect(u.uMetres.value).toEqual(calm.metres);
    expect(u.uWaterWeather.value.toArray()).toEqual([0, 0, 0, 0]);
    w.dispose();
  });

  it('slows every wave on a low-gravity world', () => {
    const omega = (gravity) => {
      const w = createWater(new T.Scene(), make('lake', { chop: .4 }, { gravity, seed: 3.5 }), { tier: 'mid', touch: false });
      w.place({ x: 0, z: 0, y: 50 }, [0, 2, 0], 1);
      expect(w.mesh.position.y).toBe(-2);
      const m = w.sea.tiles.sea[1].modes[2];
      w.dispose();
      return m;
    };
    expect(omega(2)).toBeCloseTo(omega(8) / 2, 5);
  });

  it('gives a lake a lake’s waves: no swell, and the flag its foam reads', () => {
    const w = createWater(new T.Scene(), make('lake', { chop: .4 }), { tier: 'mid', touch: false });
    const u = compile(w.mesh.material).uniforms;
    w.place({ x: 0, z: 0, y: 50 }, [0, 0, 0], 1);
    expect(u.uMetres.value.x).toBe(0);
    expect(u.uSeaForce.value.w).toBe(1);
    expect(w.sea.state().fresh).toBe(true);
    w.dispose();
  });

  it('holds the water still under a hull low over it, and lets it run under one flying', () => {
    const w = createWater(new T.Scene(), make('sea', { chop: .5 }), { tier: 'mid', touch: false });
    const u = compile(w.mesh.material).uniforms;
    w.place({ x: 0, z: 0, y: 2 }, [0, 0, 0], 1);
    expect(u.uReach.value.y).toBe(1);
    w.place({ x: 0, z: 0, y: 60 }, [0, 0, 0], 1);
    expect(u.uReach.value.y).toBe(0);
    w.dispose();
  });

  it('carries its switches to the shader and the tiles: the sea’s own by default, Astra’s when asked', () => {
    const own = createWater(new T.Scene(), make('sea', { chop: .5 }), { tier: 'mid', touch: false, switches: SEA_OWN });
    expect(compile(own.mesh.material).uniforms.uSeaSwitch.value.toArray()).toEqual([1, 1, 1]);
    own.dispose();
    const astra = createWater(new T.Scene(), make('sea', { chop: .5 }), { tier: 'mid', touch: false, switches: SEA_ASTRA });
    const u = compile(astra.mesh.material).uniforms;
    expect(u.uSeaSwitch.value.toArray()).toEqual([0, 0, 0]);
    astra.place({ x: 0, z: 0, y: 50 }, [0, 0, 0], 1);
    expect(u.uMetres.value.x).toBe(0);
    expect(astra.mesh.userData.sea.switches).toBe(SEA_ASTRA);
    // (one program either way: a switch is a uniform)
    expect(astra.mesh.material.customProgramCacheKey()).toBe(own.mesh.material.customProgramCacheKey());
    astra.dispose();
  });

  it('draws its tiles as the sheet is drawn, once a frame, and hands them to the shader', () => {
    const w = createWater(new T.Scene(), make('sea', { chop: .5 }), { tier: 'high', touch: false });
    const u = compile(w.mesh.material).uniforms;
    const r = renderer();
    expect(u.uTileSea.value).toBeNull();
    w.place({ x: 0, z: 0, y: 60 }, [0, 0, 0], 1);
    w.mesh.onBeforeRender(r);
    expect(r.render).toHaveBeenCalledTimes(3);
    expect(u.uTileSwell.value.image.width).toBe(OCEAN_LEVELS.high.tile);
    expect(u.uTileSea.value).toBe(w.sea.tiles.textures[1]);
    // (the scene drawn a second time in the frame: the tiles are not)
    w.mesh.onBeforeRender(r);
    expect(r.render).toHaveBeenCalledTimes(3);
    const freed = vi.spyOn(w.sea.tiles, 'dispose');
    w.dispose();
    expect(freed).toHaveBeenCalledOnce();
  });
});
