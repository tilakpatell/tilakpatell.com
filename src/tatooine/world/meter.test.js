import { describe, expect, it, vi } from 'vitest'

vi.mock('three/webgpu', () => ({ WebGPURenderer: class {} }))
const { createMeter, median } = await import('./renderer.js')

describe("the frame's meter", () => {
  it('takes medians', () => {
    expect(median([])).toBeNull()
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 3, 2])).toBe(2.5)
  })

  it("gives the GPU's whole last frame, not a share of it, and the rate from the frame interval", async () => {
    // three's pool answers with the last whole frame's passes summed: 6 ms render, 1 ms compute
    const renderer = { resolveTimestampsAsync: vi.fn(async (type) => (type === 'render' ? 6 : 1)) }
    const meter = createMeter(renderer, true)
    for (let i = 0; i < 20; i++) {
      meter.frame(i * 10)
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    }
    expect(meter.gpuMs).toBe(7)
    expect(meter.frameMs).toBe(10)
    expect(meter.fps).toBe(100)
    // read every other frame, so three's 128-pass pool never wraps
    expect(renderer.resolveTimestampsAsync.mock.calls.length).toBeGreaterThanOrEqual(10)
  })

  it('has no GPU time without WebGPU', () => {
    const meter = createMeter({}, false)
    meter.frame(0)
    meter.frame(16)
    expect(meter.gpuMs).toBeNull()
    expect(meter.fps).toBeCloseTo(62.5, 9)
  })
})
