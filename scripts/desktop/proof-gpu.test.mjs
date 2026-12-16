import { describe, expect, it } from 'vitest';
import { addressOf, foldVram, frameStats, gpuArgs, gpuLine, isBlank, isSoftware, measurementOf, shotName, verdict } from './proof-gpu.mjs';

describe('a desktop proof on the chip', () => {
  it('moves a script’s SwiftShader launch onto Direct3D 11, WebGPU on', () => {
    const a = gpuArgs(['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=9000', '--disable-gpu', '--window-size=10,10'], { uncapped: true });
    expect(a).toContain('--use-angle=d3d11');
    expect(a).toContain('--enable-unsafe-webgpu');
    expect(a).toContain('--disable-gpu-vsync');
    expect(a).toContain('--window-size=10,10');
    expect(a).toContain('--js-flags=--max-old-space-size=4096');
    expect(a.filter((x) => /swiftshader|^--disable-gpu$/.test(x))).toEqual([]);
    expect(a.filter((x) => x === '--ignore-gpu-blocklist')).toHaveLength(1);
    expect(gpuArgs([])).not.toContain('--disable-gpu-vsync');
  });
  it('knows software from the chip', () => {
    for (const r of ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'llvmpipe (LLVM 15.0.7, 256 bits)', 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)', null, '']) expect(isSoftware(r)).toBe(true);
    expect(isSoftware('ANGLE (NVIDIA, NVIDIA GeForce RTX 5090 (0x00002B85) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe(false);
  });
  it('sums the frames: median, p95, p99, worst and those over budget', () => {
    const d = [...Array(98).fill(10), 20, 40];
    expect(frameStats(d, 16.7)).toMatchObject({ frames: 100, median: 10, p95: 10, p99: 40, worst: 40, overBudget: 2 });
    expect(frameStats([])).toEqual({ frames: 0 });
  });
  it('reads the GPU’s line from nvidia-smi', () => {
    expect(gpuLine('NVIDIA GeForce RTX 5090, 591.44, 32607, 31500\r\n')).toEqual({ name: 'NVIDIA GeForce RTX 5090', driver: '591.44', totalMb: 32607, usedMb: 31500 });
    expect(gpuLine('')).toBeNull();
  });
  it('opens the route at its level, calibration off, and names its picture', () => {
    expect(addressOf('http://127.0.0.1:5174', '/galaxy/hoth/surface', 'ultra')).toBe('http://127.0.0.1:5174/?quality=ultra&calibrate=off#/galaxy/hoth/surface');
    expect(shotName('/galaxy/yavin/surface', 'low')).toBe('galaxy-yavin-surface.as-opened.low');
    expect(shotName('/', 'ultra')).toBe('home.as-opened.ultra');
    expect(shotName('/universe', 'high', 'stern')).toBe('universe.stern.high');
  });
  it('fails a run that drew in software, drew nothing, or broke', () => {
    const chip = { renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 5090 Direct3D11, D3D11)' };
    expect(verdict({ renderers: [chip] })).toEqual({ pass: true, why: [] });
    expect(verdict({ renderers: [] }).why[0]).toMatch(/no renderer/);
    expect(verdict({ renderers: [], draws: false }).pass).toBe(true);
    expect(verdict({ renderers: [chip, { renderer: 'SwiftShader', where: '/x' }] }).why[0]).toMatch(/software renderer: SwiftShader \(\/x\)/);
    expect(verdict({ renderers: [chip], rows: [{ route: '/x', level: 'ultra', error: 'no canvas' }] }).why[0]).toMatch(/\/x at ultra: no canvas/);
    expect(verdict({ renderers: [chip], exit: 1 }).pass).toBe(false);
  });
  it('fails a lost context or a blank picture', () => {
    const chip = { renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 5090 Direct3D11, D3D11)' };
    expect(verdict({ renderers: [chip], lost: [{ where: '/universe ultra' }] }).why).toEqual(['GL context lost (/universe ultra)']);
    expect(verdict({ renderers: [chip], blank: ['universe.ultra'] }).why).toEqual(['blank picture: universe.ultra']);
    // a script that exits 0 having written nothing where the runner looks is no pass
    expect(verdict({ renderers: [chip], pictures: 0 }).why).toEqual(['no pictures: a script writes its pictures under process.env.OUT, where the runner collects them']);
    expect(verdict({ renderers: [chip], pictures: 3 }).pass).toBe(true);
    expect(verdict({ renderers: [], draws: false, pictures: 0 }).pass).toBe(true); // a measure-only script draws nothing
  });
  it('knows a flat picture from a scene', () => {
    expect(isBlank({ channels: [{ stdev: 0 }, { stdev: 0.4 }, { stdev: 1 }, { stdev: 0 }] })).toBe(true);
    expect(isBlank({ channels: [{ stdev: 0 }, { stdev: 30 }, { stdev: 1 }] })).toBe(false);
    expect(isBlank(null)).toBe(false);
  });
  it('says when the frame times are not a performance measurement', () => {
    expect(measurementOf(16000)).toBe('performance');
    expect(measurementOf(1126)).toMatch(/^not a performance measurement: 1\.1 GB of VRAM free/);
    expect(measurementOf(null)).toMatch(/unknown/);
  });
  it('keeps the peaks of the adapter’s and the browser’s dedicated and shared memory', () => {
    let m = {};
    m = foldVram(m, JSON.stringify({ ad: 30 * 2 ** 30, as: 2 ** 30, bd: 512 * 2 ** 20, bs: 0 }));
    m = foldVram(m, JSON.stringify({ ad: 31 * 2 ** 30, as: 0.5 * 2 ** 30, bd: 900 * 2 ** 20, bs: 3 * 2 ** 30 }));
    m = foldVram(m, 'not json');
    expect(m).toEqual({ adapterDedicatedPeakMb: 31744, adapterSharedPeakMb: 1024, browserDedicatedPeakMb: 900, browserSharedPeakMb: 3072 });
  });
});
