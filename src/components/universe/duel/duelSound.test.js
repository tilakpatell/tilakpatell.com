import { afterEach, describe, expect, it, vi } from 'vitest';

// a Web Audio graph that records what is made and scheduled, enough for the duel's sound to run on
function fakeAudio() {
  const made = { osc: [], src: [] };
  const param = (value = 0) => ({
    value,
    ramps: [],
    setValueAtTime(v) { this.value = v; this.ramps.push(['set', v]); },
    exponentialRampToValueAtTime(v) { this.ramps.push(['exp', v]); },
    setTargetAtTime(v) { this.value = v; },
  });
  const node = (extra = {}) => ({ connect: (n) => n, disconnect() {}, ...extra });
  const ac = {
    currentTime: 0,
    sampleRate: 8000,
    createGain: () => node({ gain: param(1) }),
    createStereoPanner: () => node({ pan: param(0) }),
    createBiquadFilter: () => node({ frequency: param(350), Q: param(1), type: 'lowpass' }),
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
    createBufferSource: () => {
      const s = node({ buffer: null, loop: false, start() { this.started = true; }, stop() {} });
      made.src.push(s);
      return s;
    },
    createOscillator: () => {
      const o = node({ type: 'sine', frequency: param(440), detune: param(0), start() { this.started = true; }, stop() {} });
      made.osc.push(o);
      return o;
    },
  };
  return { ac, made };
}

describe('the duel’s sound', () => {
  afterEach(() => {
    vi.doUnmock('../../../lib/audio');
    vi.resetModules();
  });

  it('swings by the tip’s speed, all of it at SWING.full', async () => {
    const { SWING, swingShare } = await import('./duelSound');
    expect(swingShare(0)).toBe(0);
    expect(swingShare(SWING.full / 2)).toBeCloseTo(0.5);
    expect(swingShare(SWING.full * 3)).toBe(1);
    expect(swingShare(-1)).toBe(0);
  });

  it('is quiet where there is no Web Audio', async () => {
    const { createDuelSound } = await import('./duelSound');
    expect(createDuelSound()).toBeNull();
  });

  it('lights a blade with its pitch climbing, puts it away falling, and plays the Force, the riposte, a turned bolt and the remote', async () => {
    const { ac, made } = fakeAudio();
    vi.doMock('../../../lib/audio', () => ({ audioContext: () => ac, output: () => ({ connect: (n) => n }) }));
    const { IGNITE, RETRACT, FORCE_KINDS, createDuelSound } = await import('./duelSound');
    const sound = createDuelSound(2);
    expect(sound).not.toBeNull();
    const sweep = (fn) => {
      const before = made.osc.length;
      fn();
      const o = made.osc[before];
      const [, from] = o.frequency.ramps.find((r) => r[0] === 'set');
      const [, to] = o.frequency.ramps.find((r) => r[0] === 'exp');
      return [from, to, made.osc.length - before];
    };
    const lit = sweep(() => sound.ignite(0.3));
    expect(lit[0]).toBe(IGNITE.from);
    expect(lit[1]).toBeGreaterThan(lit[0]);
    const put = sweep(() => sound.retract(-0.3));
    expect(put[0]).toBe(RETRACT.from);
    expect(put[1]).toBeLessThan(put[0]);
    for (const kind of FORCE_KINDS) expect(sweep(() => sound.force(kind, 1))[2]).toBeGreaterThan(0);
    expect(sweep(() => sound.riposte())[2]).toBe(3);
    // (a perfect return rings the riposte's chord over the zap)
    expect(sweep(() => sound.deflect(true))[2]).toBeGreaterThan(sweep(() => sound.deflect(false))[2]);
    expect(sweep(() => sound.zap(0.5))[2]).toBeGreaterThan(0);
    const sources = made.src.length;
    sound.sting();
    expect(made.src.length).toBe(sources + 1);
    expect(made.osc.every((o) => o.started)).toBe(true);
  });
});
