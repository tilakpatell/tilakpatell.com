import { describe, expect, it } from 'vitest';
import { createSaberSynth } from './saberSynth';

// a stand-in audio context: every node made is kept, with what was started and stopped
function fake() {
  const made = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = (kind) => {
    const n = { kind, started: false, stopped: false, frequency: param(), gain: param(), Q: param(), connect: (to) => to, start: () => (n.started = true), stop: () => (n.stopped = true) };
    made.push(n);
    return n;
  };
  return { made, ac: { currentTime: 0, createOscillator: () => node('osc'), createGain: () => node('gain'), createBiquadFilter: () => node('filter') }, out: node('out') };
}
const oscs = (made) => made.filter((n) => n.kind === 'osc');

describe('a lightsaber’s sounds', () => {
  it('hums from the moment it is lit until it is put out, with a snap-hiss each way', () => {
    const { ac, out, made } = fake();
    const saber = createSaberSynth(ac, out);
    saber('ignite');
    // (the hum's two saws, left running, and the hiss, which ends itself)
    expect(oscs(made)).toHaveLength(3);
    expect(oscs(made).filter((o) => o.started && !o.stopped)).toHaveLength(2);
    saber('ignite'); // (lit already: no second hum, only the hiss)
    expect(oscs(made).filter((o) => o.started && !o.stopped)).toHaveLength(2);
    saber('off');
    expect(oscs(made).filter((o) => o.started && !o.stopped)).toHaveLength(0);
  });

  it('sweeps the hum for a swing, and makes no sound of a swing with the blade out', () => {
    const { ac, out, made } = fake();
    const saber = createSaberSynth(ac, out);
    saber('swing');
    expect(made.filter((n) => n.kind !== 'out')).toHaveLength(0);
    saber('ignite');
    const before = made.length;
    saber('swing');
    saber('throw');
    expect(made.length).toBe(before); // (the same two saws, swept: nothing new)
  });

  it('cracks on a clash or a deflected bolt, lit or not, and leaves any other word alone', () => {
    const { ac, out, made } = fake();
    const saber = createSaberSynth(ac, out);
    saber('clash');
    saber('deflect');
    expect(oscs(made)).toHaveLength(2);
    expect(oscs(made).every((o) => o.started && o.stopped)).toBe(true);
    saber('heavy');
    saber(undefined);
    expect(oscs(made)).toHaveLength(2);
  });

  it('is put out at once by stop, and can be lit again', () => {
    const { ac, out, made } = fake();
    const saber = createSaberSynth(ac, out);
    saber('ignite');
    saber.stop();
    expect(oscs(made).filter((o) => o.started && !o.stopped)).toHaveLength(0);
    saber.stop();
    saber('ignite');
    expect(oscs(made).filter((o) => o.started && !o.stopped)).toHaveLength(2);
  });
});
