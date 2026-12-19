// The drawn body proved headless: quill herself (her textures left out, which
// node cannot decode) walked by the rules (move.js, gait.js) over the test
// grounds, at 60 frames a second, and measured as the path film measures.
import { Buffer } from 'node:buffer'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { beforeAll, describe, expect, it } from 'vitest'
import { gaitOf, newGait } from '../gait.js'
import { flatGround, slopeGround } from '../ground.js'
import { NO_INTENT } from '../intent.js'
import { newBody, step, wishOf } from '../move.js'
import { makeFigure } from './figure.js'
import { FIGURE, ROLES } from './rig.js'

const pub = resolve(import.meta.dirname, '../../../public')

// a GLB's bytes with its pictures taken out
function bare(buf) {
  const len = buf.readUInt32LE(12)
  const j = JSON.parse(buf.subarray(20, 20 + len).toString())
  delete j.images
  delete j.textures
  delete j.samplers
  for (const m of j.materials ?? []) {
    const pbr = m.pbrMetallicRoughness ?? {}
    delete pbr.baseColorTexture
    delete pbr.metallicRoughnessTexture
    delete m.normalTexture
    delete m.occlusionTexture
    delete m.emissiveTexture
  }
  j.extensionsUsed = (j.extensionsUsed ?? []).filter((e) => !/texture/i.test(e))
  j.extensionsRequired = (j.extensionsRequired ?? []).filter((e) => !/texture/i.test(e))
  let text = Buffer.from(JSON.stringify(j))
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)])
  const rest = buf.subarray(20 + len)
  const head = Buffer.alloc(20)
  head.write('glTF', 0)
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(20 + text.length + rest.length, 8)
  head.writeUInt32LE(text.length, 12)
  head.writeUInt32LE(0x4e4f534a, 16)
  return Buffer.concat([head, text, rest])
}
const load = (url, strip = false) =>
  new Promise((ok, no) => {
    let b = readFileSync(pub + url)
    if (strip) b = bare(b)
    const L = new GLTFLoader()
    L.setMeshoptDecoder(MeshoptDecoder)
    L.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', ok, no)
  })

let raw
beforeAll(async () => {
  const roles = Object.keys(ROLES)
  const files = await Promise.all(roles.map((r) => load(ROLES[r].url)))
  raw = Object.fromEntries(roles.map((r, i) => [r, files[i].animations[0]]))
})
const figure = async (opts) => makeFigure((await load(FIGURE.url, true)).scene, raw, opts)

const angle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])))

/**
 * The body walked by `hands(t)` over `ground` for `seconds`, drawn every frame, and measured;
 * beside it the same clips with no feet held (`base`), so what the holding adds is seen apart
 * from what the clips do themselves.
 */
export async function walked(ground, hands, seconds, { fps = 60, yaw = 0 } = {}) {
  const fig = await figure(), base = await figure({ hold: false })
  const dt = 1 / fps
  let body = newBody({ at: [0, ground.heightAt(0, 0, 0), 0], yaw }), gait = newGait()
  const frames = []
  for (let i = 0; i < seconds * fps; i++) {
    const intent = { ...NO_INTENT, ...hands(i * dt) }
    const view = { yaw: 0, locked: false }
    const next = step(body, intent, view, ground, dt)
    const wish = wishOf(intent, view, next)
    gait = gaitOf(gait, body, next, fig.clips, dt, wish)
    body = next
    fig.update(body, gait, ground, dt, wish)
    base.update(body, gait, ground, dt, wish)
    frames.push({ t: i * dt, body, gait, ...fig.read(), base: base.read().bones })
  }
  return { fig, frames, ...measure(frames) }
}

// slip: how far a planted sole moves over its plant; sole: how far it is off the ground;
// pop: the most a joint turns in a frame beyond what the clips turn it (clip: what they do themselves)
function measure(frames) {
  let slip = 0, sole = 0, pop = 0, popAt = null, clip = 0
  for (const side of ['left', 'right']) {
    let from = null
    for (const f of frames) {
      const s = f.soles?.[side]
      if (!s?.planted || !f.body.grounded) {
        from = null
        continue
      }
      sole = Math.max(sole, Math.abs(s.sole))
      if (!from) from = s.at
      slip = Math.max(slip, Math.hypot(s.at[0] - from[0], s.at[2] - from[2]))
    }
  }
  for (let i = 1; i < frames.length; i++) {
    for (const [name, q] of Object.entries(frames[i].bones)) {
      const own = (angle(frames[i - 1].base[name], frames[i].base[name]) * 180) / Math.PI
      const a = (angle(frames[i - 1].bones[name], q) * 180) / Math.PI - own
      clip = Math.max(clip, own)
      if (a > pop) {
        pop = a
        popAt = `${name} at ${frames[i].t.toFixed(2)} s`
      }
    }
  }
  return { slip, sole, pop, popAt, clip }
}

const ahead = (push, run = false) => () => ({ move: [0, push], run })

describe('the drawn body, headless', () => {
  it('measures every moving clip on the figure', async () => {
    const f = await figure()
    for (const r of ['walk', 'run', 'sprint', 'walkBack', 'runBack', 'walkLeft', 'runLeft', 'walkRight', 'runRight']) expect(f.clips[r].speed, r).toBeGreaterThan(0.3)
    expect(f.clips.walk.speed).toBeLessThan(f.clips.run.speed)
    expect(f.clips.run.speed).toBeLessThan(f.clips.sprint.speed)
    // each the nearest to its speed: a walk's 1.4, a run's 3.4
    expect(Math.abs(f.clips.walk.speed - 1.4)).toBeLessThan(0.2)
    expect(Math.abs(f.clips.run.speed - 3.4)).toBeLessThan(0.3)
    expect(f.ankle).toBeGreaterThan(0.04)
    expect(f.ankle).toBeLessThan(0.2)
  })

  for (const [name, hands] of [['walk', ahead(0.5)], ['run', ahead(1)], ['sprint', ahead(1, true)]]) {
    it(`holds the planted feet on the flat at a ${name}`, async () => {
      const r = await walked(flatGround(), hands, 4)
      console.log(name, 'flat', { slip: r.slip, sole: r.sole, pop: r.pop, at: r.popAt, clip: r.clip })
      expect(r.slip).toBeLessThan(0.02)
      expect(r.sole).toBeLessThan(0.01)
      expect(r.pop).toBeLessThan(15)
    })
  }

  it('holds them walking up a 20° slope', async () => {
    const r = await walked(slopeGround({ angle: (20 * Math.PI) / 180, from: 1 }), ahead(0.5), 5)
    console.log('slope', { slip: r.slip, sole: r.sole, pop: r.pop, at: r.popAt, clip: r.clip })
    expect(r.slip).toBeLessThan(0.02)
    expect(r.sole).toBeLessThan(0.01)
    expect(r.pop).toBeLessThan(15)
  })

  it('plays a turn on the spot as its clip, and turns to face', async () => {
    // a weapon raised with the body a quarter turned from the camera: it turns to face it, on the spot
    const r = await walked(flatGround(), () => ({ aim: true }), 2.5, { yaw: Math.PI / 2 })
    expect(r.frames.some((f) => f.one === 'turnRight' || f.one === 'turnLeft')).toBe(true)
    console.log('turn', { pop: r.pop, at: r.popAt, yaw: r.frames.at(-1).yaw, body: r.frames.at(-1).body.yaw })
    const end = r.frames.at(-1)
    expect(Math.abs(end.yaw - end.body.yaw)).toBeLessThan(0.02)
    // the figure's turn spread over the clip's (its hips' own turn taken out), though the body's
    // own is done in an eighth of a second
    let most = 0
    for (let i = 1; i < r.frames.length; i++) most = Math.max(most, Math.abs(r.frames[i].yaw - r.frames[i - 1].yaw))
    expect(most).toBeLessThan(0.08)
    expect(r.pop).toBeLessThan(15)
  })
})
