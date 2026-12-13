import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import { createSchoolSocial, consumeSocialPad } from './social';
import { registerSpeaker } from './speakers';
import { newCurfew, step } from '../rules/curfew';

function fixture(saved = { house: 'hufflepuff' }) {
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  const room = new Group();
  const body = new Group();
  body.position.z = -2;
  room.add(body);
  scene.add(room);
  const rt = { saves: { get: () => saved, set: (_, s) => { saved = s; } } };
  const tell = vi.fn();
  const talk = vi.fn();
  const remove = registerSpeaker(rt, body, { id: 'snape', talk }, [0, 0, 0]);
  const social = createSchoolSocial({ rt, scene, camera, tell, objective: () => null });
  const poll = (pad, eligible = true) => social.step(0.16, { pad, tapped: pad }, eligible, room);
  poll({});
  return { room, body, scene, tell, remove, saved: () => saved, poll, talk, social };
}

describe('addressing a Hogwarts character', () => {
  it('lets a teacher refuse later meetings, remembers across visits, and allows a reconciliation', () => {
    const f = fixture();
    f.poll({ lt: true });
    f.poll({ lt: true, a: true });
    expect(f.talk).toHaveBeenCalledOnce();
    f.poll({ lt: true, y: true });
    f.poll({ lt: true, a: true });
    expect(f.talk).toHaveBeenCalledOnce();
    expect(f.saved()).toMatchObject({ house: 'hufflepuff', rapport: { snape: -1 } });
    const next = fixture(f.saved());
    next.poll({ lt: true, a: true });
    expect(next.talk).not.toHaveBeenCalled();
    next.poll({ lt: true, x: true });
    next.poll({ lt: true, a: true });
    expect(next.talk).toHaveBeenCalledOnce();
  });

  it('rejects a speaker across a wall, hidden, beyond reach, or removed while a button is held', () => {
    const f = fixture();
    const wall = new Mesh(new BoxGeometry(4, 4, 0.2), new MeshBasicMaterial());
    wall.position.z = -1;
    f.room.add(wall);
    f.scene.updateMatrixWorld(true);
    expect(f.poll({ lt: true, a: true })).toBe(false);
    wall.visible = false;
    f.poll({});
    f.body.visible = false;
    expect(f.poll({ lt: true, a: true })).toBe(false);
    f.poll({});
    f.body.visible = true;
    f.body.position.z = -8;
    expect(f.poll({ lt: true, a: true })).toBe(false);
    f.poll({});
    f.body.position.z = -2;
    expect(f.poll({ lt: true })).toBe(true);
    f.remove();
    f.poll({ lt: true, a: true });
    expect(f.talk).not.toHaveBeenCalled();
  });

  it('keeps controller choices out of room actions, including through a focus transition', () => {
    const f = fixture();
    f.poll({ lt: true, x: true }, false);
    f.poll({ lt: true, x: true });
    expect(f.saved().rapport).toBeUndefined();
    f.poll({});
    f.poll({ lt: true, x: true });
    const input = { keys: new Set(['KeyW']), pad: { lt: true, x: true, a: true, rt: true, lx: 0.7 }, tapped: { a: true, x: true } };
    const clean = consumeSocialPad(input);
    expect(clean.pad).toMatchObject({ lt: false, x: false, rt: false, lx: 0.7 });
    expect(clean.tapped.a).toBe(false);
    expect(clean.keys).toBe(input.keys);
    expect(f.social.attitude('snape')).toBe(1);
  });

  it('changes the time a watcher gives the player without changing another watcher', () => {
    const figures = [{ id: 'snape', inside: 'potions', round: 'snape', x: 0, z: 0, dx: 0, dz: 1 }];
    const check = (id, n) => step(newCurfew(), { dt: 0.1, hour: 22, figures, player: { x: 0, z: 2, inside: 'potions' }, attitude: (who) => who === id ? n : 0 }).state.alert;
    expect(check('snape', 1)).toBeLessThan(check('other', 1));
    expect(check('snape', -1)).toBeGreaterThan(check('other', -1));
  });
});

it('resolves a desktop gesture against the camera and drops a decision when the actor leaves', () => {
  const f = fixture();
  const win = new EventTarget();
  win.document = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true });
  const detach = f.social.attach(win);
  const key = (type, code) => win.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code }));
  f.poll(null);
  key('keydown', 'AltLeft');
  key('keydown', 'Digit1');
  f.poll(null);
  expect(f.talk).toHaveBeenCalledOnce();
  key('keydown', 'Digit3');
  f.remove();
  f.poll(null);
  expect(f.saved().rapport).toBeUndefined();
  detach();
});
