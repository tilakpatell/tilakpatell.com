import { describe, expect, it } from 'vitest'
import { calibrate, CLASS_SET, classLayers, layersOf, linear, surfaceFile } from './surfaces.js'

const CLASSES = ['pan', 'hardpan', 'reg', 'sand', 'softRock', 'sandstone', 'damp', 'town']

describe("the ground's scanned surfaces", () => {
  it('gives every baked class a set, the pan its salt crust and the sand the dune sand', () => {
    for (const c of CLASSES) expect(CLASS_SET[c]).toBeTruthy()
    expect(CLASS_SET.pan).toBe('saltcrust')
    expect(CLASS_SET.sand).toBe('sand')
  })
  it('loads each set once, and points every class at its layer', () => {
    const layers = layersOf(CLASSES)
    expect(new Set(layers).size).toBe(layers.length)
    expect(layers.length).toBe(7) // the town shares the hardpan
    const at = classLayers(CLASSES, layers)
    expect(layers[at[CLASSES.indexOf('town')]]).toBe('hardpan')
    expect(at.every((i) => i >= 0)).toBe(true)
  })
  it('names the files the assets lane ships, by size', () => {
    expect(surfaceFile('sand', 'color', 4096)).toBe('sand/color.webp')
    expect(surfaceFile('sand', 'normal', 2048)).toBe('sand/normal.2k.webp')
    expect(surfaceFile('sand', 'height', 1024)).toBe('sand/height.1k.webp')
  })
  it('brings a scan to its class’s albedo, channel by channel', () => {
    const k = calibrate([0.25, 0.2, 0.1], [0.5, 0.4, 0.3])
    expect(k[0]).toBeCloseTo(2)
    expect(k[2]).toBeCloseTo(3)
    expect(calibrate([0, 0.5, 0.5], [0.5, 0.5, 0.5])[0]).toBe(1)
  })
  it('turns sRGB bytes into linear light', () => {
    expect(linear(0)).toBe(0)
    expect(linear(255)).toBeCloseTo(1)
    expect(linear(128)).toBeCloseTo(0.2158, 3)
  })
})
