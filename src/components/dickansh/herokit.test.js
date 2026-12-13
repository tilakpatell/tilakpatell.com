import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BEAD_MIN_PX, beadGrow, createKit, flatten, shadeTexture } from './herokit';

const tris = (mesh) => mesh.geometry.attributes.position.count / 3;

describe('the party’s kit', () => {
  it('strings beads in one draw, rounder the more detail there is', () => {
    const points = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(2, 0, 0)];
    const round = createKit();
    const plain = createKit({ bead: 0 });
    const a = round.beads(points, ['#ffb000']);
    const b = plain.beads(points, ['#ffb000']);
    expect(a.count).toBe(3);
    expect(b.count).toBe(3);
    expect(tris(a)).toBe(80);
    expect(tris(b)).toBe(20);
    round.dispose();
    plain.dispose();
  });

  it('strings the fewest-sided beads of all for the party on low, and rounds them out near the eye', () => {
    const kit = createKit({ bead: -1 });
    const s = kit.beads([new THREE.Vector3(0, 2.4, 0), new THREE.Vector3(1, 2.4, 0)], ['#ff8a00']);
    expect(tris(s)).toBe(8);
    kit.near(new THREE.Vector3(0.5, 1.6, 1.4));
    expect(tris(s)).toBe(80);
    kit.near(new THREE.Vector3(0.5, 1.6, 20));
    expect(tris(s)).toBe(8);
    kit.dispose();
  });
});

describe('the low strings up close', () => {
  it('rounds out a low string near the eye, and only that one', () => {
    const kit = createKit({ bead: 0 });
    const nearBy = kit.beads([new THREE.Vector3(0, 2.4, 0), new THREE.Vector3(1, 2.4, 0)], ['#ff8a00']);
    const far = kit.beads([new THREE.Vector3(0, 2.4, 40), new THREE.Vector3(1, 2.4, 40)], ['#ff8a00']);
    kit.near(new THREE.Vector3(0.5, 1.6, 1.4));
    expect(tris(nearBy)).toBe(80);
    expect(tris(far)).toBe(20);
    // walked away from, it's the low bead again
    kit.near(new THREE.Vector3(0.5, 1.6, 20));
    expect(tris(nearBy)).toBe(20);
    kit.dispose();
  });

  it('leaves a full-detail kit as it is', () => {
    const kit = createKit();
    const s = kit.beads([new THREE.Vector3(0, 0, 0)], ['#ff8a00']);
    kit.near(new THREE.Vector3(0, 0, 0));
    expect(tris(s)).toBe(80);
    kit.dispose();
  });
});

describe('the kit on low detail: a few draws', () => {
  const meshes = (parent) => parent.children.filter((o) => o.isMesh && !o.isInstancedMesh);

  it('puts the plain materials that differ in colour into one draw, coloured in the vertices', () => {
    const kit = createKit({ few: true });
    const a = kit.mat('a', { color: 0xff0000, roughness: 0.6 });
    const b = kit.mat('b', { color: 0x00ff00, roughness: 0.55 });
    const metal = kit.mat('metal', { color: 0xffd23a, metalness: 1, roughness: 0.2 });
    kit.add('box', a, { p: [0, 0, 0] });
    kit.add('box', b, { p: [2, 0, 0] });
    kit.add('box', metal, { p: [4, 0, 0] });
    const g = new THREE.Group();
    kit.build(g);
    const drawn = meshes(g);
    expect(drawn).toHaveLength(2); // (the two paints together, the metal its own)
    const paint = drawn.find((m) => m.material.vertexColors);
    expect(paint.geometry.attributes.color.count).toBe(paint.geometry.attributes.position.count);
    const col = paint.geometry.attributes.color;
    const reds = new Set(Array.from({ length: col.count }, (_, i) => col.getX(i).toFixed(3)));
    expect(reds.size).toBe(2); // (each box its own colour)
    expect(drawn.find((m) => m.material === metal)).toBeTruthy();
    kit.dispose();
  });

  it('keeps a live material, a picture or a see-through one in its own draw', () => {
    const kit = createKit({ few: true });
    const plain = kit.mat('plain', { color: 0x808080 });
    const twin = kit.mat('twin', { color: 0x404040 });
    const changing = kit.live(kit.mat('changing', { color: 0x202020 }));
    const glass = kit.mat('glass', { color: 0xffffff, transparent: true, opacity: 0.5 });
    const pictured = kit.mat('pictured', { color: 0xffffff, map: new THREE.Texture() });
    for (const [i, m] of [plain, twin, changing, glass, pictured].entries()) kit.add('box', m, { p: [i * 2, 0, 0] });
    const g = new THREE.Group();
    kit.build(g);
    const drawn = meshes(g);
    expect(drawn).toHaveLength(4);
    for (const m of [changing, glass, pictured]) expect(drawn.some((d) => d.material === m)).toBe(true);
    kit.dispose();
  });

  it('leaves every other detail as it was: a draw a material', () => {
    const kit = createKit();
    for (const [i, hex] of [0xff0000, 0x00ff00, 0x0000ff].entries()) kit.add('box', kit.mat(`m${i}`, { color: hex }), { p: [i, 0, 0] });
    const g = new THREE.Group();
    kit.build(g);
    expect(meshes(g)).toHaveLength(3);
    expect(meshes(g).every((m) => !m.material.vertexColors)).toBe(true);
    kit.dispose();
  });

  it('joins the long strings standing in the scene into one draw a kind, and leaves the short ones for near()', () => {
    const kit = createKit({ bead: 0, few: true });
    const g = new THREE.Group();
    const line = (z, n) => Array.from({ length: n }, (_, i) => new THREE.Vector3(i * 0.5, 2, z));
    const long1 = kit.beads(line(0, 40), ['#ff8a00']); // (20 m long)
    const long2 = kit.beads(line(10, 30), ['#ffc21a']);
    const lit = kit.beads(line(20, 30), ['#ffffff'], 0.08, 3); // (a glowing one: a kind of its own)
    const short = kit.beads(line(30, 6), ['#ff8a00']); // (2.5 m)
    const twinkle = kit.beads(line(40, 30), ['#ffffff'], 0.08, 3);
    kit.live(twinkle.material);
    g.add(long1, long2, lit, short, twinkle);
    kit.build(g);
    const strings = g.children.filter((o) => o.isInstancedMesh);
    expect(strings).toHaveLength(4); // (the two long marigold strings in one; the glowing one, the short one, the live one)
    const joined = strings.find((o) => o.count === 70);
    expect(joined).toBeTruthy();
    expect(g.children).toContain(short);
    expect(g.children).toContain(twinkle);
    // (each bead where it was, its own colour)
    const c = new THREE.Color();
    joined.getColorAt(40, c);
    expect(c.getHexString()).toBe(new THREE.Color('#ffc21a').getHexString());
    kit.near(new THREE.Vector3(1, 2, 30.5));
    expect(tris(short)).toBe(80);
    kit.dispose();
  });
});

describe('flatten()', () => {
  it('passes a single plain material through as it is', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0xff0000 });
    const geo = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    const out = flatten([[m, geo]]);
    expect(out).toEqual([[m, geo]]);
  });
});

describe('the kit’s shapes on low detail', () => {
  it('makes its round shapes in about half the triangles when coarse', () => {
    const count = (coarse) => {
      const kit = createKit({ coarse });
      const m = kit.mat('m', { color: 0xffffff });
      for (const shape of ['sphere', 'cyl', 'cone', 'half', 'ring']) kit.add(shape, m, {});
      const g = new THREE.Group();
      kit.build(g);
      const n = g.children[0].geometry.attributes.position.count / 3;
      kit.dispose();
      return n;
    };
    expect(count(true)).toBeLessThan(count(false) * 0.55);
  });
});

describe('a short string, round', () => {
  it('counts an arch of bulbs, 6.8 m across, as short: it rounds out near the eye and isn’t joined', () => {
    const kit = createKit({ bead: 0, few: true });
    const g = new THREE.Group();
    const arch = kit.beads(Array.from({ length: 25 }, (_, k) => new THREE.Vector3(Math.cos((k / 24) * Math.PI) * 3.4, Math.sin((k / 24) * Math.PI) * 3.4, 0)), ['#ffffff'], 0.08, 3);
    const other = kit.beads(Array.from({ length: 25 }, (_, k) => new THREE.Vector3(Math.cos((k / 24) * Math.PI) * 3.4, Math.sin((k / 24) * Math.PI) * 3.4, 4)), ['#ffffff'], 0.08, 3);
    g.add(arch, other);
    kit.build(g);
    expect(g.children).toContain(arch);
    expect(g.children).toContain(other);
    kit.near(new THREE.Vector3(0, 1.7, 1.4));
    expect(tris(arch)).toBe(80);
    kit.dispose();
  });

  it('lays every thing’s soft shadow on the ground in one draw', () => {
    const kit = createKit({ few: true, exact: true });
    const scene = new THREE.Scene();
    kit.add('box', kit.mat('a', { color: 0xff0000 }), { p: [0, 0.5, 0] });
    kit.shade(0, 0, 2);
    kit.shade(5, -3, 4, 1.5, Math.PI / 2);
    kit.build(scene);
    const shades = scene.children.filter((o) => o.name === 'shades');
    expect(shades).toHaveLength(1);
    expect(shades[0].count).toBe(2);
    expect(shades[0].material.depthWrite).toBe(false);
    const m = new THREE.Matrix4();
    shades[0].getMatrixAt(1, m);
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();
    m.decompose(p, new THREE.Quaternion(), sc);
    expect(p.x).toBeCloseTo(5);
    expect(p.z).toBeCloseTo(-3);
    expect(p.y).toBeGreaterThan(0); // (just off the ground: no fighting with it)
    expect([sc.x, sc.z].map((v) => +v.toFixed(3))).toEqual([4, 1.5]);
    kit.dispose();
  });

  it('draws the shadow darkest in its middle and gone at its edge', () => {
    const t = shadeTexture(32);
    const a = (x, y) => t.image.data[(y * 32 + x) * 4 + 1]; // (the alpha map reads green)
    expect(a(16, 16)).toBeGreaterThan(240);
    expect(a(0, 16)).toBeLessThan(5);
    expect(a(16, 16)).toBeGreaterThan(a(24, 16));
    t.dispose();
  });
});

describe('a lit bead far off', () => {
  it('is never drawn under BEAD_MIN_PX across, its light dimmed by the area it grew', () => {
    // (a 4.5 cm bulb at 300 m on a 900 px focal: 0.27 px, grown about 5.6 times)
    const far = beadGrow(0.045, 900, 300);
    expect(far.grow * ((2 * 0.045 * 900) / 300)).toBeCloseTo(BEAD_MIN_PX);
    expect(far.dim).toBeCloseTo(1 / far.grow ** 2);
    // (near, already big enough: as it was)
    expect(beadGrow(0.045, 900, 5)).toEqual({ grow: 1, dim: 1 });
  });
});
