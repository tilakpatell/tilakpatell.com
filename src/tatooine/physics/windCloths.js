// Cloth in the wind: strips of undyed homespun hung from a crossbar on a
// mast, the moisture farmers' wind-tells beside their vaporators, each
// stepped by cast/clothSim.js's constrained cloth and driven by the local
// wind as pressure on its own surface (tatooinePhysicsWorld.js's clothWind:
// ½ ρ Cd (u·n)|u·n| over the canvas's 0.3 kg/m²). They billow downwind, swing
// with the gusts, fall slack in a lee. Pure-TSL node materials (+0 raw GLSL).
import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu'
import { float, mx_noise_float, positionWorld, vec3 } from 'three/tsl'
import { createHeroCloth } from '../cast/clothSim.js'
import { ORIGIN } from '../world/origin.js'
import { clothWind } from './tatooinePhysicsWorld.js'

export const MAST = Object.freeze({ height: 3.2, radius: 0.045, bar: 1.0 })
export const CLOTH = Object.freeze({ width: 0.85, height: 1.45 })

const rgb = (hex) => {
  const c = new Color(hex)
  return vec3(c.r, c.g, c.b)
}

/** A wind function in a mast's own frame (bar along local x), from a world one: points out by its yaw, accelerations back. */
export function localWind(windAt, mast) {
  const c = Math.cos(mast.yaw), s = Math.sin(mast.yaw)
  const tmp = {}
  return (x, y, z, out) => {
    windAt(mast.x + x * c + z * s, mast.y + y, mast.z - x * s + z * c, tmp)
    const [vx, vy, vz] = tmp.vector
    out.vector = [vx * c - vz * s, vy, vx * s + vz * c]
    return out
  }
}

/**
 * The cloths for a world: `place([{ x, z, yaw }])` stands them, `update(dt,
 * t)` steps them.
 */
export function createWindCloths({ root, windAt, heightFn, max = 4 }) {
  const canvas = new MeshStandardNodeMaterial({ side: DoubleSide, roughness: 0.93, metalness: 0 })
  const P = positionWorld.add(ORIGIN)
  const weave = mx_noise_float(P.mul(vec3(38, 38, 38))).mul(0.5).add(0.5)
  const grime = mx_noise_float(P.mul(1.7)).mul(0.5).add(0.5)
  canvas.colorNode = rgb(0xc4a77e).mul(float(0.86).add(weave.mul(0.1))).mul(float(1).sub(grime.mul(0.16)))
  canvas.name = 'tatooine_wind_cloth'
  const metal = new MeshStandardNodeMaterial({ color: 0x5e5244, roughness: 0.62, metalness: 0.55 })
  metal.name = 'tatooine_wind_mast'
  const mastGeo = new CylinderGeometry(MAST.radius, MAST.radius * 1.3, MAST.height, 16).translate(0, MAST.height / 2, 0)
  const barGeo = new CylinderGeometry(MAST.radius * 0.6, MAST.radius * 0.6, MAST.bar, 16).rotateZ(Math.PI / 2).translate(0, MAST.height - 0.12, 0)
  const items = []
  let clock = 0

  function make(m) {
    const group = new Group()
    group.name = 'tatooine-wind-cloth'
    group.position.set(m.x, m.y, m.z)
    group.rotation.y = m.yaw
    const mast = new Mesh(mastGeo, metal)
    const bar = new Mesh(barGeo, metal)
    mast.castShadow = bar.castShadow = true
    group.add(mast, bar)
    const top = MAST.height - 0.12
    const cloth = createHeroCloth({ width: CLOTH.width, height: CLOTH.height, origin: new Vector3(0, top, 0) })
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(cloth.positions, 3))
    geometry.setIndex(new BufferAttribute(cloth.indices, 1))
    geometry.computeVertexNormals()
    const mesh = new Mesh(geometry, canvas)
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    group.add(mesh)
    root.add(group)
    const wind = localWind(windAt, m)
    const normals = geometry.attributes.normal.array
    // one sample a frame at the cloth's middle (it is a metre across; the flutter varies it per vertex)
    const here = { vector: [0, 0, 0] }
    const at = (x, y, z, out) => ((out.vector = here.vector), out)
    return { m, group, cloth, geometry, mesh, wind, here, mid: top - CLOTH.height / 2, step: clothWind(at, normals, { time: () => clock }) }
  }

  function clear() {
    for (const it of items) {
      root.remove(it.group)
      it.geometry.dispose()
    }
    items.length = 0
  }

  return {
    get masts() {
      return items.map((it) => ({ x: it.m.x, z: it.m.z, yaw: it.m.yaw }))
    },
    /** Stand cloths at these masts (the first `max`), replacing any. */
    place(masts) {
      clear()
      for (const m of masts.slice(0, max)) items.push(make({ ...m, y: heightFn(m.x, m.z) }))
    },
    /** The cloth's lowest row, world frame: how far it streams (a proof reads it). */
    hem(i = 0) {
      const it = items[i]
      if (!it) return null
      const p = it.cloth.positions
      const n = p.length / 3
      const c = Math.cos(it.m.yaw), s = Math.sin(it.m.yaw)
      let x = 0, y = 0, z = 0
      for (let k = n - 12; k < n; k++) {
        x += p[k * 3]
        y += p[k * 3 + 1]
        z += p[k * 3 + 2]
      }
      ;[x, y, z] = [x / 12, y / 12, z / 12]
      return [it.m.x + x * c + z * s, it.m.y + y, it.m.z - x * s + z * c]
    },
    update(dt, t) {
      clock = t
      for (const it of items) {
        it.wind(0, it.mid, 0, it.here)
        it.cloth.step(dt, { wind: it.step })
        it.geometry.attributes.position.needsUpdate = true
        it.geometry.computeVertexNormals()
      }
    },
    dispose() {
      clear()
      mastGeo.dispose()
      barGeo.dispose()
      canvas.dispose()
      metal.dispose()
    },
  }
}
