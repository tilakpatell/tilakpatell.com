// Measured on the clips themselves, as the site ships them (their own skeletons:
// no textures to load in node).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { describe, expect, it } from 'vitest'
import { MESHY, ROLES } from './rig.js'
import { fitClip, sampleClip } from './sample.js'
import { strideOf } from './stride.js'

const pub = resolve(import.meta.dirname, '../../../public')
const load = (url) =>
  new Promise((ok, no) => {
    const b = readFileSync(pub + url)
    const L = new GLTFLoader()
    L.setMeshoptDecoder(MeshoptDecoder)
    L.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', ok, no)
  })
const measured = async (role) => {
  const g = await load(ROLES[role].url)
  const hipsY = g.scene.getObjectByName(MESHY.hips).position.y
  const clip = fitClip(g.animations[0], MESHY, hipsY)
  const s = sampleClip(g.scene, clip, MESHY, 240)
  return { ...s, stride: strideOf(s.feet, clip.duration), clip }
}

describe('the clips measured on their skeleton', () => {
  it('keeps only the turns and the hips’ place', async () => {
    const { clip } = await measured('walk')
    expect(clip.tracks.every((t) => t.name.endsWith('.quaternion') || t.name === 'Hips.position')).toBe(true)
  })

  it('reads a walk forward, a run and a sprint far faster (their order is the figure’s: figure.test.js)', async () => {
    const [walk, run, sprint] = await Promise.all(['walk', 'run', 'sprint'].map(measured))
    expect(walk.stride.speed).toBeGreaterThan(1)
    expect(walk.stride.speed).toBeLessThan(1.6)
    expect(Math.abs(walk.stride.dir)).toBeLessThan(0.1)
    expect(run.stride.speed).toBeGreaterThan(walk.stride.speed * 1.8)
    expect(sprint.stride.speed).toBeGreaterThan(walk.stride.speed * 1.8)
    expect(walk.ankle).toBeGreaterThan(0.05)
  })

  it('reads the backs going back and the sides to their side', async () => {
    const [back, left, right] = await Promise.all(['walkBack', 'runLeft', 'walkRight'].map(measured))
    expect(Math.abs(back.stride.dir)).toBeGreaterThan(Math.PI - 0.2)
    expect(left.stride.dir).toBeGreaterThan(Math.PI / 2 - 0.3)
    expect(left.stride.dir).toBeLessThan(Math.PI / 2 + 0.3)
    expect(right.stride.dir).toBeLessThan(-Math.PI / 2 + 0.3)
  })

  it('reads a turn on the spot turning its way', async () => {
    const [l, r] = await Promise.all(['turnLeft', 'turnRight'].map(measured))
    const net = (s) => s.yaw[s.yaw.length - 1] - s.yaw[0]
    expect(net(l)).toBeGreaterThan(0.5)
    expect(net(r)).toBeLessThan(-0.5)
  })
})
