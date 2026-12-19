import { Bone, Group, Mesh, Skeleton, SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { createLipSync } from './lipSync.js';

function analyser({ level = 0, frequency = 0, sampleRate = 48000 } = {}) {
  return {
    fftSize: 1024,
    context: { sampleRate },
    getFloatTimeDomainData(buffer) {
      buffer.fill(level);
    },
    getFloatFrequencyData(buffer) {
      buffer.fill(-Infinity);
      if (frequency) buffer[Math.round(frequency * this.fftSize / sampleRate)] = -15;
    },
  };
}

function mouth(MeshType) {
  const mesh = new MeshType();
  mesh.morphTargetDictionary = {
    viseme_PP: 0, viseme_FF: 1, viseme_aa: 2, viseme_E: 3, viseme_O: 4, viseme_U: 5,
    jawOpen: 6, mouthOpen: 7, mouthSmile: 8, mouthPucker: 9, browDown: 10,
  };
  mesh.morphTargetInfluences = Array(11).fill(0.5);
  return mesh;
}

describe('createLipSync', () => {
  it('closes below the floor even in the presence of spectral energy', () => {
    const driver = createLipSync();
    driver.attach(analyser({ level: 0.01, frequency: 2800 }));
    expect(driver.sample(0.1)).toEqual({
      open: 0, wide: 0, round: 0, viseme_PP: 1, viseme_FF: 0, viseme_aa: 0,
      viseme_E: 0, viseme_O: 0, viseme_U: 0, jawAngle: 0,
    });
  });

  it.each([44100, 48000])('uses the low bins for rounded vowels at %i Hz', (sampleRate) => {
    const driver = createLipSync();
    const source = analyser({ level: 0.25, frequency: 250, sampleRate });
    driver.attach(source);
    const weights = driver.sample(0.2);
    expect(source.fftSize).toBe(256);
    expect(weights.open).toBeGreaterThan(0.7);
    expect(weights.viseme_PP).toBe(0);
    expect(weights.viseme_aa).toBeGreaterThan(0.5);
    expect(weights.viseme_O).toBeGreaterThan(0.4);
    expect(weights.viseme_U).toBeGreaterThan(0.2);
    expect(weights.round).toBeGreaterThan(weights.wide);
  });

  it('uses the configured FFT and favours E for the mid band', () => {
    const driver = createLipSync({ fftSize: 512 });
    const source = analyser({ level: 0.25, frequency: 850 });
    driver.attach(source);
    const weights = driver.sample(0.2);
    expect(source.fftSize).toBe(512);
    expect(weights.viseme_E).toBeGreaterThan(weights.viseme_aa);
    expect(weights.viseme_FF).toBe(0);
    expect(weights.viseme_O).toBe(0);
  });

  it('uses time-domain RMS across positive and negative samples and reuses both input buffers', () => {
    const driver = createLipSync({ floor: 0, gain: 1 });
    let timeBuffer;
    let frequencyBuffer;
    driver.attach({
      getFloatTimeDomainData(buffer) {
        if (timeBuffer) expect(buffer).toBe(timeBuffer);
        timeBuffer = buffer;
        for (let i = 0; i < buffer.length; i += 4) {
          buffer[i] = 0.5;
          buffer[i + 1] = -0.5;
        }
      },
      getFloatFrequencyData(buffer) {
        if (frequencyBuffer) expect(buffer).toBe(frequencyBuffer);
        frequencyBuffer = buffer;
        buffer.fill(-Infinity);
      },
    });
    const weights = driver.sample(2);
    expect(driver.sample(2)).toBe(weights);
    expect(weights.open).toBeCloseTo(Math.sqrt(0.125), 12);
    expect(weights.viseme_aa).toBeGreaterThan(0);
  });

  it('uses high-band energy for FF and E with a smaller jaw opening', () => {
    const driver = createLipSync();
    driver.attach(analyser({ level: 0.25, frequency: 2800 }));
    const weights = driver.sample(0.2);
    expect(weights.viseme_FF).toBeGreaterThan(0.6);
    expect(weights.viseme_E).toBeGreaterThan(0.4);
    expect(weights.viseme_aa).toBe(0);
    expect(weights.wide).toBeGreaterThan(weights.round);
    expect(weights.jawAngle).toBeLessThan(weights.open * 0.22);
  });

  it('uses asymmetric exponential smoothing and reuses one weights object', () => {
    const driver = createLipSync({ floor: 0, gain: 1 });
    const weights = driver.sample(0.05, 1);
    const raised = 1 - Math.exp(-22 * 0.05);
    expect(weights.open).toBeCloseTo(raised, 12);
    expect(driver.sample(0.05, 0)).toBe(weights);
    expect(weights.open).toBeCloseTo(raised * Math.exp(-14 * 0.05), 12);
    expect(weights.viseme_aa).toBeGreaterThan(0);
    driver.reset();
    expect(weights.viseme_PP).toBe(1);
    expect(Object.entries(weights).filter(([key]) => key !== 'viseme_PP').every(([, value]) => value === 0)).toBe(true);
  });

  it('remains finite with bad timing, absent analyser, or nonfinite audio samples', () => {
    const driver = createLipSync();
    driver.attach(null);
    expect(driver.sample(0.2).viseme_PP).toBe(1);
    const weights = driver.sample(0.2, 0.3);
    const pose = { ...weights };
    for (const dt of [NaN, -1, 0, Infinity, undefined]) {
      expect(driver.sample(dt, 0)).toBe(weights);
      expect(weights).toEqual(pose);
    }
    driver.attach(analyser({ level: NaN }));
    driver.sample(0.1, Infinity);
    expect(Object.values(weights).every(Number.isFinite)).toBe(true);
    expect(weights.open).toBeLessThan(pose.open);
  });

  it.each(['jaw', 'Jaw', 'FACIAL_C_Jaw', 'FACIAL_LOD1_C_Jaw'])(
    'drives mesh and skinned mesh morphs plus %s and restores the current pose', (name) => {
      const driver = createLipSync();
      const root = new Group();
      const mesh = mouth(Mesh);
      const skinned = mouth(SkinnedMesh);
      const jaw = new Bone();
      const head = new Bone();
      jaw.name = name;
      head.name = 'Head';
      jaw.rotation.x = 0.3;
      head.rotation.x = 0.2;
      head.add(jaw);
      root.add(head, mesh, skinned);

      const weights = driver.sample(0.2, 0.3);
      driver.applyToObject(root, weights);
      driver.applyToObject(root, weights);
      expect(jaw.rotation.x).toBeCloseTo(0.3 + weights.jawAngle, 12);
      expect(head.rotation.x).toBe(0.2);
      expect(mesh.morphTargetInfluences).toEqual([
        weights.viseme_PP, weights.viseme_FF, weights.viseme_aa, weights.viseme_E,
        weights.viseme_O, weights.viseme_U, weights.open, weights.open,
        weights.wide, weights.round, 0.5,
      ]);
      expect(skinned.morphTargetInfluences).toEqual(mesh.morphTargetInfluences);

      jaw.rotation.x = 0.4;
      driver.applyToObject(root, weights);
      expect(jaw.rotation.x).toBeCloseTo(0.4 + weights.jawAngle, 12);
      driver.reset();
      driver.applyToObject(root, weights);
      expect(jaw.rotation.x).toBeCloseTo(0.4, 12);
      expect(mesh.morphTargetInfluences.slice(0, 8)).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
    },
  );

  it('leaves a head-only rig still', () => {
    const driver = createLipSync();
    const head = new Bone();
    head.name = 'Head';
    driver.applyToObject(head, driver.sample(1, 1));
    expect(head.rotation.x).toBe(0);
  });

  it('finds a jaw in a skinned mesh skeleton when it is outside the mesh subtree', () => {
    const driver = createLipSync();
    const jaw = new Bone();
    jaw.name = 'Jaw';
    const skinned = new SkinnedMesh();
    skinned.skeleton = new Skeleton([jaw]);
    const weights = driver.sample(1, 1);
    driver.applyToObject(skinned, weights);
    expect(jaw.rotation.x).toBeCloseTo(weights.jawAngle, 12);
  });
});
