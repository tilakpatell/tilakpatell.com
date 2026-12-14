import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { diveOf, undiveOf } from './dive';

// the scene's fields a dive changes, as scene.js's dive() and undive() change them
const POSE = { target: [10, 2, -40], dist: 120, pitch: 0.4 };
const FLIGHT = { from: { target: [0, 0, 0], dist: 300, pitch: 0.5 }, to: POSE, start: 1000, dur: 900 };
const fields = (state, model) => ({ dive: state.dive, flight: state.flight, pose: state.pose, model: [...model] });
const dive = (state, model, id = 'middleearth') => {
  state.dive = diveOf({ id, now: 5000, pose: state.pose, flight: state.flight, model });
  state.flight = null;
  // (a frame of the dive: the pose moved on, the parked ship drawn toward the planet)
  state.pose = { target: [30, 1, -90], dist: 20, pitch: 0.4 };
  model.splice(0, 3, 12, 3, -50);
};
const undive = (state, model) => {
  const back = undiveOf(state.dive);
  if (!back) return false;
  state.dive = null;
  state.flight = back.flight;
  state.pose = back.pose;
  if (back.model) model.splice(0, 3, ...back.model);
  return true;
};

describe('the map’s dive, undone', () => {
  it('gives back everything the dive changed: the snapshot before it, after it and its undoing, the same', () => {
    for (const flight of [FLIGHT, null]) {
      const state = { dive: null, flight, pose: { ...POSE, target: [...POSE.target] } };
      const model = [4, 0, -8];
      const before = structuredClone(fields(state, model));
      dive(state, model);
      expect(fields(state, model)).not.toEqual(before);
      expect(undive(state, model)).toBe(true);
      expect(fields(state, model)).toEqual(before);
    }
  });

  it('keeps its own copy of the pose: the frames that move it on change nothing kept', () => {
    const pose = { ...POSE, target: [...POSE.target] };
    const d = diveOf({ id: 'x', now: 0, pose, flight: null, model: null });
    pose.target[0] = 999;
    expect(undiveOf(d).pose.target[0]).toBe(10);
  });

  it('is false and changes nothing with no dive, or a landing’s (the air’s, its own)', () => {
    const landing = { id: 'E:1,0:3:0', start: 0, generated: true };
    for (const d of [null, landing]) {
      const state = { dive: d, flight: FLIGHT, pose: POSE };
      const model = [1, 2, 3];
      const before = structuredClone(fields(state, model));
      expect(undive(state, model)).toBe(false);
      expect(fields(state, model)).toEqual(before);
    }
  });

  it('is what scene.js keeps and gives back: dive() through diveOf, undive() through undiveOf', () => {
    const scene = readFileSync(new URL('./scene.js', import.meta.url), 'utf8');
    expect(scene).toMatch(/state\.dive = diveOf\(\{ id, now: performance\.now\(\), pose: state\.pose, flight: state\.flight, model: state\.model \? state\.model\.group\.position\.toArray\(\) : null \}\);/);
    const undo = scene.slice(scene.indexOf('    undive() {'), scene.indexOf('    dispose() {', scene.indexOf('    undive() {')));
    expect(undo).toMatch(/const back = undiveOf\(state\.dive\);\s*if \(!back\) return false;/);
    expect(undo).toMatch(/state\.flight = back\.flight;\s*state\.pose = back\.pose;/);
    expect(undo).toMatch(/state\.model\.group\.position\.fromArray\(back\.model\)/);
  });
});
