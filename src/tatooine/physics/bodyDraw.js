// The bodies drawn: each loose boulder, stone and cargo drum the physics
// moves, in the ecology's own shapes and surfaces (ecology/rockGeometry.js,
// ecology/ecologyMaterials.js: the one fractured sandstone, the drums'
// weathered paint), one InstancedMesh a shape, every instance put where its
// body is each frame. A stone that has rolled carries no skirt of sand. The
// Rapier hulls come from the same corners, so what is drawn is what collides.
import { InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import { createCargoCrateGeometry, ROCK_BUILDERS } from '../ecology/rockGeometry.js'
import { createCargoCrateMaterial, createSandstoneRockMaterial } from '../ecology/ecologyMaterials.js'

const SHAPES = Object.freeze([
  { kind: 'boulder', variant: 0, build: () => ROCK_BUILDERS.boulder(41, 0, 3), max: 40 },
  { kind: 'boulder', variant: 1, build: () => ROCK_BUILDERS.boulder(43, 1, 3), max: 40 },
  { kind: 'debris', variant: 0, build: () => ROCK_BUILDERS.scree(47, 0), max: 48 },
  { kind: 'debris', variant: 1, build: () => ROCK_BUILDERS.scree(53, 1), max: 48 },
  // the drum's base at y = 0, 0.9 m tall: centred on its body
  { kind: 'crate', variant: 0, build: () => createCargoCrateGeometry().translate(0, -0.45, 0), max: 16, unit: 0.9 },
])

/** A shape's corners, for a Rapier convex hull: at most `max` of its vertices, evenly picked. */
export function hullPoints(geometry, max = 96) {
  const p = geometry.attributes.position
  const step = Math.max(1, Math.floor(p.count / max))
  const out = []
  for (let i = 0; i < p.count; i += step) out.push(p.getX(i), p.getY(i), p.getZ(i))
  return Float32Array.from(out)
}

export function createBodyDraw({ root }) {
  const rock = { material: createSandstoneRockMaterial() }
  const crate = { material: createCargoCrateMaterial() }
  const meshes = SHAPES.map((s) => {
    const geometry = s.build()
    // a rolled stone shows no sand skirt: its foot is wherever it came to rest
    if (geometry.attributes.aBase) geometry.attributes.aBase.array.fill(1)
    const mesh = new InstancedMesh(geometry, s.kind === 'crate' ? crate.material : rock.material, s.max)
    mesh.name = `tatooine-loose-${s.kind}-${s.variant}`
    mesh.count = 0
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    root.add(mesh)
    return { ...s, geometry, mesh, hull: hullPoints(geometry) }
  })
  const m4 = new Matrix4(), q = new Quaternion(), p = new Vector3(), sc = new Vector3()

  return {
    /** The hull a body of this kind and size collides as (Rapier), its corners scaled to it. */
    hullFor(kind, variant, size) {
      const s = meshes.find((m) => m.kind === kind && m.variant === variant) ?? meshes[0]
      const k = size / (s.unit ?? 1)
      return s.hull.map((v) => v * k)
    },
    update(bodies) {
      for (const m of meshes) m.mesh.count = 0
      for (const b of bodies) {
        const m = meshes.find((s) => s.kind === b.kind && s.variant === (b.variant ?? 0))
        if (!m || m.mesh.count >= m.max) continue
        const k = b.size / (m.unit ?? 1)
        m4.compose(p.set(b.p[0], b.p[1], b.p[2]), q.set(b.q[0], b.q[1], b.q[2], b.q[3]), sc.set(k, k, k))
        m.mesh.setMatrixAt(m.mesh.count++, m4)
      }
      for (const m of meshes) m.mesh.instanceMatrix.needsUpdate = true
    },
    /** The ecology's scanned sets, when they come: the same sandstone and paint as its own rocks and drums. */
    setTextures(sets) {
      if (!sets) return
      const nextRock = createSandstoneRockMaterial({ maps: sets.rock ?? null })
      const nextCrate = createCargoCrateMaterial({ maps: sets.crate ?? null })
      for (const m of meshes) m.mesh.material = m.kind === 'crate' ? nextCrate : nextRock
      rock.material.dispose()
      crate.material.dispose()
      rock.material = nextRock
      crate.material = nextCrate
    },
    dispose() {
      for (const m of meshes) {
        root.remove(m.mesh)
        m.geometry.dispose()
      }
      rock.material.dispose()
      crate.material.dispose()
    },
  }
}
