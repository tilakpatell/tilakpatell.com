import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ENGINE_KINDS, LEVELS, brightness } from '../flight/engineKinds';
import { thrust } from '../flight/nozzle';
import { inside } from './nozzleFaces';
import { taughtNozzles } from './nozzleGlow';
import { DARK_AT, LIGHT_K, bankOf, createEngineBank, depthsOf, dimsOf, lightsOf, stateOf, uniformsOf } from './engineBank';
import { imperialNozzles } from './imperial';

// a hull with two bells: a stern plate, and in each bell a throat plate two units down it
function model() {
  const root = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(20, 6, 30), new THREE.MeshStandardMaterial({ name: 'hull' }));
  const throats = new THREE.Group();
  const core = new THREE.MeshStandardMaterial({ name: 'Engine core', emissive: new THREE.Color(1, 1, 1), emissiveMap: new THREE.Texture() });
  for (const x of [-5, 5]) {
    const plate = new THREE.Mesh(new THREE.CircleGeometry(1.9, 12), core);
    plate.position.set(x, 0, 13);
    throats.add(plate);
  }
  root.add(hull, throats);
  root.updateMatrixWorld(true);
  return { root, hull, core };
}
const nozzles = [-5, 5].map((x) => ({ at: [x, 0, 15], aft: [0, 0, 1], r: 2 }));

describe('a ship’s engines as one bank on its own model', () => {
  it('makes a light a nozzle, each in the middle of its own mouth, inside its bounds', () => {
    for (const table of [nozzles, imperialNozzles('destroyer')]) {
      const lights = lightsOf(table, 'destroyer', LEVELS.cruise);
      expect(lights).toHaveLength(table.length);
      for (const [i, l] of lights.entries()) {
        expect(inside(l.at, table[i])).toBe(true);
        for (const [j, other] of table.entries()) if (j !== i) expect(inside(l.at, other)).toBe(false);
        expect(l.reach).toBe(ENGINE_KINDS.ion.light.reach * table[i].r);
        expect(l.colour[2]).toBeGreaterThan(l.colour[0]); // (a Star Destroyer's blue-white)
      }
    }
  });

  it('follows thrust: idle dull, cruise steady, boost brightest, the light as the thrust itself', () => {
    const [idle, cruise, boost] = [thrust(0, 0), thrust(1, 0), thrust(1, 1)].map((k) => lightsOf(nozzles, 'destroyer', k)[0].strength);
    expect(idle).toBeGreaterThan(0);
    // (the light goes as the thrust, the glow as its square: the hull beside a nozzle takes its light at idle and cruise)
    expect(idle).toBeCloseTo(LIGHT_K * LEVELS.idle);
    expect(cruise).toBeCloseTo(LIGHT_K * LEVELS.cruise);
    expect(idle).toBeLessThan(cruise * 0.4);
    expect(cruise).toBeLessThan(boost * 0.65);
    expect(boost).toBe(LIGHT_K);
    const u = [LEVELS.idle, LEVELS.cruise, LEVELS.boost].map((k) => uniformsOf('destroyer', stateOf('destroyer', k)));
    expect(u[0].glow[0]).toBeLessThan(u[1].glow[0]);
    expect(u[1].glow[0]).toBeLessThan(u[2].glow[0]);
    expect(u[2].glow[0]).toBe(ENGINE_KINDS.ion.glow.throat);
    expect(u[2].light[0]).toBe(LIGHT_K);
    expect(u[2].glow[3]).toBe(ENGINE_KINDS.ion.flicker.depth);
    expect(lightsOf(nozzles, 'destroyer', 0)[0].strength).toBe(0);
  });

  it('burns a slot as a sheet of light: brighter by its gain, each section lit as a disc of its own area', () => {
    const slot = { at: [0, 0, 15], aft: [0, 0, 1], r: 0.5, depth: 0.12, side: [1, 0, 0], wide: 2 };
    expect(lightsOf([slot], 'falcon', LEVELS.boost)[0].r).toBeCloseTo(1);
    const plain = uniformsOf('falcon', stateOf('falcon', LEVELS.boost));
    const sheet = uniformsOf('falcon', stateOf('falcon', LEVELS.boost), 2.4);
    expect(sheet.glow[0]).toBeCloseTo(plain.glow[0] * 2.4);
    expect(sheet.light[0]).toBeCloseTo(plain.light[0] * 2.4);
    expect(sheet.glow[3]).toBe(plain.glow[3]);
    const { root } = model();
    const bank = createEngineBank(root, { kind: 'falcon', nozzles: [slot], gain: 2.4, colour: '#8fd0ff' });
    expect(bank.nozzles[0]).toMatchObject({ side: [1, 0, 0], wide: 2, depth: 0.12 });
    const u = taughtNozzles(root.children[0].material).uniforms;
    expect(u.uBankSide.value[0].toArray()).toEqual([1, 0, 0, 2]);
    expect(u.uBankColour.value.z).toBeGreaterThan(u.uBankColour.value.x);
    bank.clock = () => 5;
    bank.set(LEVELS.boost);
    bank.step();
    expect(u.uBankGlow.value.x).toBeCloseTo(sheet.glow[0]);
  });

  it('cools after shutdown: the glow in the kind’s time, the bell’s metal more slowly, and neither steps', () => {
    let s = stateOf('destroyer', LEVELS.boost);
    expect(s.glow).toBe(1);
    for (let i = 0; i < 60; i++) s = stateOf('destroyer', LEVELS.boost, s, 1 / 30); // (two seconds at boost: the metal is hot)
    expect(s.heat).toBeGreaterThan(0.99);
    const cool = ENGINE_KINDS.ion.cool;
    let last = s;
    for (let i = 0; i < Math.round(cool * 30); i++) {
      s = stateOf('destroyer', 0, s, 1 / 30);
      expect(s.glow).toBeLessThanOrEqual(last.glow);
      expect(last.glow - s.glow).toBeLessThan(0.05);
      expect(s.heat).toBeGreaterThanOrEqual(s.glow);
      last = s;
    }
    expect(s.glow).toBeCloseTo(Math.exp(-3), 2);
    expect(s.heat).toBeGreaterThan(0.3);
    // it lights again at once (the spool is the caller's), and one long step is as many short ones
    expect(stateOf('destroyer', LEVELS.cruise, s, 1 / 30).glow).toBe(brightness('ion', LEVELS.cruise));
    expect(stateOf('destroyer', 0, { glow: 1, heat: 1 }, cool).glow).toBeCloseTo(Math.exp(-3), 6);
  });

  it('takes each bell’s depth from the faces found in it', () => {
    expect(depthsOf([0.55, 0], nozzles)).toEqual([0.55, 0.35]);
    expect(depthsOf([9, 0.2], nozzles)).toEqual([4, 0.35]);
    expect(depthsOf([1, 1], [{ ...nozzles[0], depth: 2 }, nozzles[1]])).toEqual([2, 1]);
  });

  it('maps its nozzles onto the model’s own faces, and says which found none', () => {
    const { root, hull, core } = model();
    const bank = createEngineBank(root, { kind: 'destroyer', nozzles: [...nozzles, { at: [0, 40, 15], aft: [0, 0, 1], r: 2 }] });
    expect(bank.nozzles).toHaveLength(3);
    expect(bank.found.count[0]).toBeGreaterThan(0);
    expect(bank.found.count[1]).toBeGreaterThan(0);
    expect(bank.found.unmapped).toEqual([2]);
    // each bell as deep as its throat plate: two units down a bell two units across
    expect(bank.nozzles[0].depth).toBeCloseTo(1, 1);
    // the model's own engine layer gives way to the bank's glow; the hull is taught the light
    // (it stays exactly as its file made it, colour, map and strength: the shader draws the glow in place of its flat emissive, in its own colour)
    expect(core.userData.engineLayer).toBe(true);
    expect(core.emissiveIntensity).toBe(1);
    expect(core.emissive.getHex()).toBe(0xffffff);
    expect(core.emissiveMap).not.toBeNull();
    expect(bank.authored).toEqual([1, 1, 1]);
    expect(taughtNozzles(core).uniforms.uBankColour.value.toArray()).toEqual([1, 1, 1]);
    // a colour the caller names is taken over the file's; a model with no layer takes its kind's
    expect(createEngineBank(model().root, { kind: 'destroyer', nozzles, colour: '#ff0000' }).driver.parent.children[0].material.userData.engineBank.uniforms.uBankColour.value.toArray()).toEqual([1, 0, 0]);
    expect(taughtNozzles(hull.material)?.count).toBe(3);
    expect(taughtNozzles(core)?.count).toBe(3);
    expect(hull.material.userData.engineLayer).toBeUndefined();
    expect(createEngineBank(root, { kind: 'destroyer', nozzles: [] })).toBeNull();
  });

  it('adds no mesh, light, sprite, plane or cone to the ship: one mark that draws nothing', () => {
    const { root, hull } = model();
    const before = [];
    root.traverse((o) => before.push(o));
    const bank = createEngineBank(root, { kind: 'destroyer', nozzles });
    const added = [];
    root.traverse((o) => !before.includes(o) && added.push(o));
    expect(added).toEqual([bank.driver]);
    expect(bank.driver.isMesh ?? false).toBe(false);
    expect(bank.driver.isLight ?? false).toBe(false);
    expect(bank.driver.userData.imperialExhaust).toBe(true);
    // (for a caller that frees or fades the part it is handed: a geometry and a material of nothing)
    expect(bank.driver.geometry.isBufferGeometry).toBe(true);
    expect(bank.driver.material.visible).toBe(false);
    expect(bankOf(root)).toBe(bank);
    // its clock is stepped as one of its own materials is drawn
    expect(Object.hasOwn(hull.material, 'onBeforeRender')).toBe(true);
    bank.dispose();
    expect(bankOf(root)).toBeNull();
    expect(root.children).not.toContain(bank.driver);
  });

  it('steps once a frame by its clock, and writes what the shader reads', () => {
    const { root, hull } = model();
    const bank = createEngineBank(root, { kind: 'destroyer', nozzles, level: LEVELS.cruise });
    let t = 10;
    bank.clock = () => t;
    const glow = taughtNozzles(hull.material).uniforms.uBankGlow.value;
    const light = taughtNozzles(hull.material).uniforms.uBankLight.value;
    bank.step();
    expect(glow.x).toBeCloseTo(ENGINE_KINDS.ion.glow.throat * brightness('ion', LEVELS.cruise));
    bank.set(LEVELS.boost);
    t += 1 / 60;
    hull.material.onBeforeRender();
    hull.material.onBeforeRender(); // (drawn twice in a frame: one step)
    expect(glow.x).toBeCloseTo(ENGINE_KINDS.ion.glow.throat);
    expect(light.x).toBeCloseTo(LIGHT_K);
    bank.set(0);
    t += ENGINE_KINDS.ion.cool;
    bank.step();
    expect(glow.x).toBeCloseTo(ENGINE_KINDS.ion.glow.throat * Math.exp(-3), 3);
    expect(glow.z).toBeGreaterThan(0); // (the metal still warm)
  });

  it('gives a copy of the model its own materials and its own thrust, and teaches what a livery copied', () => {
    const { root, hull } = model();
    const bank = createEngineBank(root, { kind: 'destroyer', nozzles });
    const copy = root.clone();
    expect(bankOf(copy)).toBe(bank); // (a plain clone shares its template's)
    const own = bank.copy(copy);
    expect(bankOf(copy)).toBe(own);
    expect(own.driver.parent).toBe(copy); // (where the template's driver was: the nozzles' own frame)
    const copied = copy.children[0].material;
    expect(copied).not.toBe(hull.material);
    expect(copied.onBeforeCompile).toBe(hull.material.onBeforeCompile);
    expect(taughtNozzles(copied).uniforms.uBankGlow).not.toBe(taughtNozzles(hull.material).uniforms.uBankGlow);
    expect(taughtNozzles(copied).uniforms.uBankAt).toBe(taughtNozzles(hull.material).uniforms.uBankAt);
    let t = 1;
    own.clock = bank.clock = () => t;
    own.set(LEVELS.boost);
    bank.set(LEVELS.idle);
    own.step();
    bank.step();
    t += 60; // (long enough for the template's bells to cool from cruise to idle)
    own.step();
    bank.step();
    expect(taughtNozzles(copied).uniforms.uBankGlow.value.x).toBeGreaterThan(taughtNozzles(hull.material).uniforms.uBankGlow.value.x * 10);
    // what the copy's shader is given is the copy's own
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    copied.onBeforeCompile(sh, null);
    expect(sh.uniforms.uBankGlow).toBe(taughtNozzles(copied).uniforms.uBankGlow);
    // a livery that copies the hull's material leaves an untaught copy: teach() takes it in
    hull.material = hull.material.clone();
    expect(taughtNozzles(hull.material)).toBeNull();
    expect(bank.teach()).toBe(1);
    expect(taughtNozzles(hull.material).uniforms.uBankGlow).toBe(taughtNozzles(root.children[1].children[0].material).uniforms.uBankGlow);
    expect(bank.teach()).toBe(0);
  });
});

describe('a damaged bank (combat): its nozzles dim by the engines’ health', () => {
  it('dims every nozzle by the health, and under a quarter one bell goes dark', () => {
    expect(dimsOf(3, 1)).toEqual([1, 1, 1]);
    expect(dimsOf(3, 0.4)).toEqual([0.4, 0.4, 0.4]);
    expect(dimsOf(3, DARK_AT - 0.05)).toEqual([0.2, 0.2, 0]);
    expect(dimsOf(2, Number.NaN)).toEqual([1, 1]);
  });

  it('dims one nozzle’s glow and its light, and a copy keeps its own', () => {
    const { root } = model();
    const bank = createEngineBank(root, { kind: 'destroyer', nozzles, level: LEVELS.boost });
    expect(bank.dims).toEqual([1, 1]);
    const whole = bank.lights();
    bank.dim(1, 0);
    expect(bank.dims).toEqual([1, 0]);
    expect(bank.lights()[0].strength).toBeCloseTo(whole[0].strength);
    expect(bank.lights()[1].strength).toBe(0);
    bank.dim(5, 0.3); // (no such nozzle: nothing)
    expect(bank.dims).toEqual([1, 0]);
    bank.damaged(0.4);
    expect(bank.dims).toEqual([0.4, 0.4]);
    const twin = bank.copy(root.clone());
    expect(twin.dims).toEqual([1, 1]);
  });
  it('carries a nozzle on a part that moves (a wing): its place, its direction and its faces’ frame, posed each frame', () => {
    const { root, hull } = model();
    // (the starboard bell's throat on a pivot of its own, at the model's origin)
    const pivot = new THREE.Group();
    pivot.name = 'foil-upper-port';
    const plate = root.children[1].children[1];
    pivot.add(plate);
    plate.userData.moves = true;
    root.add(pivot);
    root.updateMatrixWorld(true);
    const rows = nozzles.map((n, i) => (i === 1 ? { ...n, node: pivot } : n));
    const bank = createEngineBank(root, { kind: 'destroyer', nozzles: rows });
    const u = taughtNozzles(hull.material).uniforms;
    expect(u.uBankAt.value[1].toArray().slice(0, 3)).toEqual([5, 0, 15]);
    // (the moving plate's material is its own, with a frame of its own; the still bell's is the file's)
    const own = taughtNozzles(plate.material);
    const still = taughtNozzles(root.children[1].children[0].material);
    expect(own.frame).not.toBe(still.frame);
    pivot.rotation.z = Math.PI / 2;
    root.updateMatrixWorld(true);
    bank.pose();
    const at = u.uBankAt.value[1];
    expect(at.x).toBeCloseTo(0, 6);
    expect(at.y).toBeCloseTo(5, 6);
    expect(at.z).toBeCloseTo(15, 6);
    expect(at.w).toBe(2);
    expect(u.uBankAft.value[1].z).toBeCloseTo(1, 6);
    expect(u.uBankAt.value[0].toArray().slice(0, 3)).toEqual([-5, 0, 15]);
    // (the plate sits at (5, 0, 13) on its pivot: a point a unit to its port, turned a quarter, is at y 6)
    expect(new THREE.Vector3(1, 0, 0).applyMatrix4(own.frame.uBankFromModel.value).y).toBeCloseTo(6, 6);
    expect(still.frame.uBankFromModel.value.equals(new THREE.Matrix4().makeTranslation(-5, 0, 13))).toBe(true);
    // the lights go with it
    expect(bank.lights()[1].at[1]).toBeGreaterThan(4);
    // a copy rides its own pivots, found by name
    const twinRoot = root.clone();
    const twin = bank.copy(twinRoot);
    const twinPivot = twinRoot.getObjectByName('foil-upper-port');
    twinPivot.rotation.z = 0;
    twinRoot.updateMatrixWorld(true);
    twin.pose();
    const twinPlate = twinPivot.children[0];
    const tu = taughtNozzles(twinPlate.material);
    expect(tu.uniforms.uBankAt.value[1].x).toBeCloseTo(5, 6);
    expect(tu.frame).not.toBe(own.frame);
    expect(tu.frame.uBankFromModel.value.equals(new THREE.Matrix4().makeTranslation(5, 0, 13))).toBe(true);
    expect(at.y).toBeCloseTo(5, 6);
  });
});
