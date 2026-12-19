import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { canFirstPerson, canLookOut, eyeOf, eyeOver, eyeUp, headParts, hideAll, hideHead } from './firstPerson';

// a 2017 figure: a Head bone 1.6 m up, a body, a head and hair as their own meshes
const figure = () => {
  const model = new THREE.Group();
  const head = new THREE.Bone();
  head.name = 'Head';
  head.position.y = 1.6;
  model.add(head);
  // (the game's parts are joined per material: told apart by the material's name)
  const part = (name) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ name }));
    model.add(m);
    return m;
  };
  return { fig: { model, rig: 'walrus' }, body: part('M_L_Assault_Orig_DS_01_Body'), face: part('mat_head'), hair: part('M_Headgear_05') };
};

describe('first person', () => {
  it('is a 2017 figure’s, on foot, on a computer', () => {
    const { fig } = figure();
    expect(canFirstPerson(fig, { phone: false, seated: false })).toBe(true);
  });
  it('is refused on a phone, in a seat or on a ride, and for a figure without the game’s head (Review Focus 4)', () => {
    const { fig } = figure();
    expect(canFirstPerson(fig, { phone: true })).toBe(false);
    expect(canFirstPerson(fig, { seated: true })).toBe(false);
    expect(canFirstPerson({ model: new THREE.Group(), rig: 'walrus' }, {})).toBe(false);
    expect(canFirstPerson({ model: figure().fig.model, rig: null }, {})).toBe(false);
    expect(canFirstPerson(null, {})).toBe(false);
  });
  it('puts the eye at the head bone, a little ahead of it', () => {
    const { fig } = figure();
    fig.model.updateMatrixWorld(true);
    const eye = eyeOf(fig, new THREE.Vector3(0, 0, 1), new THREE.Vector3());
    expect(eye.y).toBeCloseTo(1.6);
    // (past the face: a helmet joined into the body's mesh is behind the camera's near plane)
    expect(eye.z).toBeCloseTo(0.22);
  });
  it('hides the head and hair and keeps the body, and puts them back', () => {
    const { fig, body, face, hair } = figure();
    const back = hideHead(fig);
    expect([body.visible, face.visible, hair.visible]).toEqual([true, false, false]);
    back();
    expect([face.visible, hair.visible]).toEqual([true, true]);
    // (a figure with nothing apart: nothing hidden)
    expect(() => hideHead({ model: new THREE.Group() })()).not.toThrow();
  });
  it('finds the head and hair, seen or not, and nothing else', () => {
    const { fig, face, hair } = figure();
    face.visible = false;
    expect(headParts(fig).sort((a, b) => a.id - b.id)).toEqual([face, hair].sort((a, b) => a.id - b.id));
    expect(headParts({ model: new THREE.Group() })).toEqual([]);
    expect(headParts(null)).toEqual([]);
  });
});

describe('seeing out of a figure that isn’t the 2017 game’s', () => {
  // a figure of another rig: a box 1.6 m tall on its feet, stood somewhere
  const other = () => {
    const model = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.6, 0.3), new THREE.MeshBasicMaterial());
    body.position.y = 0.8;
    model.add(body);
    model.position.set(5, 3, 1);
    return { model, rig: 'own' };
  };
  it('is for any figure with a model, on foot, on a computer', () => {
    expect(canLookOut(other())).toBe(true);
    expect(canLookOut(other(), { phone: true })).toBe(false);
    expect(canLookOut(other(), { seated: true })).toBe(false);
    expect(canLookOut({ rig: 'own' })).toBe(false);
    expect(canLookOut(null)).toBe(false);
  });
  it('finds its eyes near the top of it, over its feet wherever it stands', () => {
    const fig = other();
    const up = eyeUp(fig);
    expect(up).toBeGreaterThan(1.3);
    expect(up).toBeLessThan(1.6);
    const eye = eyeOver(fig, up, new THREE.Vector3(0, 0, 1), new THREE.Vector3());
    expect(eye.x).toBeCloseTo(5);
    expect(eye.y).toBeCloseTo(3 + up);
    expect(eye.z).toBeGreaterThan(1);
    expect(eyeUp({ model: new THREE.Group() })).toBe(0);
    expect(eyeOver(null, 1, new THREE.Vector3())).toBe(null);
  });
  it('hides the whole of it and puts it back', () => {
    const fig = other();
    const back = hideAll(fig);
    expect(fig.model.visible).toBe(false);
    back();
    expect(fig.model.visible).toBe(true);
    expect(() => hideAll(null)()).not.toThrow();
  });
});

describe('the head hidden, counted', () => {
  it('says how many parts it hid, and none for a figure whose head is not a part of its own', () => {
    const { fig } = figure();
    const back = hideHead(fig);
    expect(back.count).toBe(2);
    back();
    const plain = { model: new THREE.Group() };
    plain.model.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ name: 'suit' })));
    expect(hideHead(plain).count).toBe(0);
  });
});
