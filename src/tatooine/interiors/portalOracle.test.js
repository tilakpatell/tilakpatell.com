import { LightProbe, NearestFilter, RedFormat, UnsignedByteType, Vector3 } from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { vec2 } from 'three/tsl'
import { describe, expect, it } from 'vitest'
import {
  CAPSULE_H, CAPSULE_R, GRID_CELL_M, InteriorPortalOracle, InteriorSite, MAX_STEP_M, MIN_HEADROOM_M, WAIST_M,
  closestPointOnTriangle, marchWaypoints, parseTerrainCutouts,
} from './portalOracle.js'
import { applyTerrainCutoutNode, rasterizeTerrainCutouts, sampleTerrainCutout } from './cutoutMask.js'
import { applyPortalVisibility, createPortalCuller, PORTAL_THRESHOLD_MARGIN_M } from './portalCull.js'
import {
  createExposureAdapter, crossFadeSH9, doorwayBlendWeight, evaluateMultiDoorwayBlend,
  evaluateSH9, INTERIOR_LIGHTING_PROFILES, updateDoorwayProbe,
} from './probeCrossFade.js'
import { decodeInteriorCollision, INTERIOR_SITE_IDS, loadInteriorSites, stageTerrainCutouts } from './sites.js'

const floor = (y, x0 = -4, x1 = 4, z0 = -4, z1 = 4) => [
  [[x0, y, z0], [x0, y, z1], [x1, y, z0]],
  [[x1, y, z0], [x0, y, z1], [x1, y, z1]],
]
const pit = { id: 'pit', polygonXZ: [[-2, -2], [2, -2], [2, 2], [-2, 2]], depthM: 10 }
const wall = [
  [[0, 0, -3], [0, 3, -3], [0, 3, 3]],
  [[0, 0, -3], [0, 3, 3], [0, 0, 3]],
]
const radiusM = 5232500
const flatBase = () => ({
  epochPin: 'test', tileStore: {},
  spec: { radiusM, anchorBasis: () => [[1, 0, 0], [0, 1, 0], [0, 0, 1]], usdWorldToECEF: ([x, y, z]) => [x, y + radiusM, z] },
  queryDir: (direction) => ({
    authority: 'CERTIFIED_TILE', radiusM, normalECEF: direction,
    pointECEF: direction.map((p) => p * radiusM), providerId: 'test-terrain', certified: true,
  }),
})

describe('InteriorPortalOracle', () => {
  it('keeps the exact collision constants', () => {
    expect([WAIST_M, MAX_STEP_M, MIN_HEADROOM_M, CAPSULE_R, CAPSULE_H, GRID_CELL_M]).toEqual([0.90, 0.32, 1.80, 0.35, 1.80, 1])
  })

  const decks = { lars: [-10], palace: [0, -7.5], barge: [3.2, 6.4], cantina: [0], bay94: [0], sandcrawler: [0, 3.2], kenobi: [0] }
  it.each(INTERIOR_SITE_IDS)('separates %s decks under the waist', (id) => {
    const site = new InteriorSite({ id, walkableTris: decks[id].flatMap((y) => floor(y)) })
    const oracle = new InteriorPortalOracle(flatBase(), [site])
    for (const y of decks[id]) {
      const hit = oracle.queryLayered(site.localToECEF([1, y, 0]))
      expect(hit.authority).toBe('COLLISION_MESH')
      expect(site.ecefToLocal(hit.pointECEF)[1]).toBeCloseTo(y, 7)
      expect(site.probe(1, 0, y).ok).toBe(true)
    }
    expect(site.topmost(1, 0)).toBe(Math.max(...decks[id]))
  })

  it('binds placement with yaw and passes through exterior height and tile store', () => {
    const site = new InteriorSite({ id: 'lars', anchorX: 3000, anchorZ: -3600, yawDeg: 30, walkableTris: floor(0) })
    const base = flatBase()
    const oracle = new InteriorPortalOracle(base, [site])
    expect(oracle.tileStore).toBe(base.tileStore)
    expect(oracle.epochPin).toBe('test|interiors:lars')
    const p = site.localToECEF([3, -1, 2])
    expect(site.ecefToLocal(p)[0]).toBeCloseTo(3, 7)
    expect(site.ecefToLocal(p)[1]).toBeCloseTo(-1, 7)
    expect(site.ecefToLocal(p)[2]).toBeCloseTo(2, 7)
    expect(oracle.queryDir([0, 1, 0]).providerId).toBe('test-terrain')
  })

  it('masks both a sunken floor and an open shaft even when the base knows a ground cap', () => {
    const site = new InteriorSite({
      id: 'lars', walkableTris: floor(-10, -1, 1, -1, 1), ceilingTris: floor(3),
      portals: { terrainCutouts: [pit, { ...pit, id: 'shaft', polygonXZ: [[10, 10], [12, 10], [12, 12], [10, 12]] }] },
    })
    const oracle = new InteriorPortalOracle(flatBase(), [site])
    expect(oracle.queryDir(site.localToECEF([0, 30, 0])).reason).toBe('cutout:pit')
    expect(oracle.queryLayered(site.localToECEF([11, 0, 11])).authority).toBe('UNCOVERED')
    expect(oracle.queryLayered(site.localToECEF([1.5, -12, 0])).reason).toBe('terrain-cutout-masked:pit')
    const report = oracle.verifyCutoutUnblocked('lars')
    expect(report.blockingTriCount).toBe(0)
    expect(report.cutouts.map((c) => c.openShaftVoid)).toEqual([false, true])
    expect(report.cutouts[0]).toMatchObject({ firstWalkableY: -10, overheadCeilingY: 3 })
  })

  it('detects an erroneous cap independently of cutout declaration', () => {
    const site = new InteriorSite({ id: 'lars', walkableTris: [...floor(-10), ...floor(0)], portals: { terrainCutouts: [pit] } })
    const oracle = new InteriorPortalOracle(flatBase(), [site])
    expect(oracle.verifyCutoutUnblocked('lars', { raiseOnFail: false }).blockingTriCount).toBeGreaterThan(0)
    expect(() => oracle.verifyCutoutUnblocked('lars')).toThrow(/Cutout verification failed/)
  })

  it('accepts a 0.32 m riser and 1.80 m ceiling, rejects a 0.33 m riser and 1.79 m ceiling', () => {
    expect(new InteriorSite({ id: 'step', walkableTris: floor(0.32) }).probe(0, 0, 0).ok).toBe(true)
    const step = new InteriorSite({ id: 'step', walkableTris: floor(0.33) })
    expect(step.probe(0, 0, 0)).toMatchObject({ ok: false, reason: 'step-up 0.330 m' })
    expect(step.probe(0, 0, 0.66)).toMatchObject({ ok: false, reason: 'drop 0.330 m' })
    expect(new InteriorSite({ id: 'ceiling', walkableTris: floor(0), ceilingTris: floor(1.8) }).probe(0, 0, 0).ok).toBe(true)
    const ceiling = new InteriorSite({ id: 'ceiling', walkableTris: floor(0), ceilingTris: floor(1.79) })
    expect(ceiling.probe(0, 0, 0)).toMatchObject({ ok: false, reason: 'headroom 1.790 m' })
  })

  it('projects diagonal wall contact along the tangent and preserves the capsule radius', () => {
    const site = new InteriorSite({ id: 'lars', walkableTris: floor(0), wallTris: wall })
    const oracle = new InteriorPortalOracle(flatBase(), [site])
    expect(site.wallClearance(-0.35, 0, 0)).toBeCloseTo(0)
    const start = site.localToECEF([-0.36, 0, 0])
    const step = site.localDirToECEF([0.10, 0, 0.10])
    expect(site.probe(-0.26, 0.1, 0).ok).toBe(false)
    const [handled, moved, hit, reason] = oracle.walkStep(start, step)
    expect([handled, reason, hit.reason]).toEqual([true, 'walking-interior-wallslide', 'wallslide'])
    const [x, y, z] = site.ecefToLocal(moved)
    expect(x).toBeLessThanOrEqual(-0.35)
    expect(y).toBe(0)
    expect(z).toBeCloseTo(0.1, 1)
    expect(oracle.lastProbe.wallClearM).toBeGreaterThanOrEqual(0)
    const direct = new InteriorSite({ id: 'lars', walkableTris: floor(0), wallTris: [[[0, -5, -10], [0, 10, 0], [0, -5, 10]]] })
    const directOracle = new InteriorPortalOracle(flatBase(), [direct])
    const blocked = directOracle.walkStep(direct.localToECEF([-0.36, 0, 0]), direct.localDirToECEF([0.1, 0, 0]))
    expect(blocked[3]).toMatch(/^walk-blocked-wall/)
  })

  it('marches from apron through a waypoint and exits to certified exterior', () => {
    const site = new InteriorSite({ id: 'kenobi', footprintXZ: [-4, 4, -4, 4], walkableTris: floor(0) })
    const oracle = new InteriorPortalOracle(flatBase(), [site])
    const way = [{ id: 'door', xyz: [0, 0, 0] }, { id: 'hall', xyz: [1, 0, 0] }]
    expect(marchWaypoints(site, way)[0]).toMatchObject({ seg: 'door->hall', ok: true, steps: 10 })
    const start = site.localToECEF([3.9, 0, 0])
    expect(oracle.walkStep(start, [0.2, 0, 0])[3]).toBe('walking-exterior-transition')
    expect(oracle.walkStep(site.localToECEF([5, 0, 0]), [0.1, 0, 0])[0]).toBe(false)
    expect(oracle.traceSphere(site.localToECEF([1, 2, 0]), site.localToECEF([1, 0, 0]), 0.35).state).toBe('hit')
  })

  it('projects onto all triangle feature types', () => {
    const tri = [[0, 0, 0], [2, 0, 0], [0, 2, 0]]
    expect(closestPointOnTriangle([-1, -1, 1], tri)).toEqual([0, 0, 0])
    expect(closestPointOnTriangle([3, -1, 1], tri)).toEqual([2, 0, 0])
    expect(closestPointOnTriangle([-1, 3, 1], tri)).toEqual([0, 2, 0])
    expect(closestPointOnTriangle([1, -1, 1], tri)).toEqual([1, 0, 0])
    expect(closestPointOnTriangle([-1, 1, 1], tri)).toEqual([0, 1, 0])
    expect(closestPointOnTriangle([2, 2, 1], tri)).toEqual([1, 1, 0])
    expect(closestPointOnTriangle([0.5, 0.5, 1], tri)).toEqual([0.5, 0.5, 0])
  })
})

describe('terrain cutouts and lighting', () => {
  it('rasterizes conservative R8 texels, with unclamped exterior bounds and no filtering', () => {
    const concave = { polygonXZ: [[0, 0], [3, 0], [3, 1], [1, 1], [1, 3], [0, 3]] }
    const mask = rasterizeTerrainCutouts([concave])
    expect(mask.map.image).toMatchObject({ width: 256, height: 256 })
    expect(mask.map.format).toBe(RedFormat)
    expect(mask.map.type).toBe(UnsignedByteType)
    expect(mask.map.minFilter).toBe(NearestFilter)
    expect(mask.map.magFilter).toBe(NearestFilter)
    expect(mask.map.generateMipmaps).toBe(false)
    expect(sampleTerrainCutout(mask, 0.4, 2.9)).toBe(true)
    expect(sampleTerrainCutout(mask, 1, 2.9)).toBe(true)
    expect(sampleTerrainCutout(mask, 2, 2)).toBe(false)
    expect(sampleTerrainCutout(mask, -0.01, 2.9)).toBe(false)
    const material = applyTerrainCutoutNode(new MeshStandardNodeMaterial(), mask, vec2(0))
    expect(material.maskNode.isNode).toBe(true)
    material.dispose()
    mask.map.dispose()
  })

  it('supports legacy circles and yaw-correct stage placement', () => {
    const [circle] = parseTerrainCutouts({ surfaceCutoutPortalsXZ: { shaft: { centerXZ: [3, 1], radiusM: 2 } } })
    expect(circle.polygonXZ).toHaveLength(32)
    expect(circle.containsXZ(5, 1)).toBe(true)
    expect(circle.containsXZ(5.01, 1)).toBe(false)
    const [yawed] = stageTerrainCutouts({ worldAnchor: { x: 20, z: -40, yawDeg: 90 }, terrainCutouts: [pit] })
    expect(yawed.centroidXZ).toEqual([20, -40])
    expect(yawed.polygonXZ[1]).toEqual([18, -42])
  })

  it('clips connected rooms by the doorway frustum and uses distance hysteresis', () => {
    const rooms = {
      hall: { minXYZ: [-2, 0, 0], maxXYZ: [2, 4, 5] },
      vault: { minXYZ: [-2, -6, 5], maxXYZ: [2, 3, 9] },
    }
    const doorway = { from: 'exterior_apron', to: 'hall', centerXYZ: [0, 0, 0], normal: [0, 0, 1], widthM: 2, heightM: 2.5 }
    const inner = { ...doorway, from: 'hall', to: 'vault', centerXYZ: [0, 0, 5], state: 'CLOSED' }
    const culler = createPortalCuller({ rooms, doorways: [doorway, inner] })
    expect(culler.update([0, 1, -43]).active).toBe(false)
    expect([...culler.update([0, 1, -39]).visibleRooms]).toEqual(['hall'])
    expect(culler.update([0, 1, -43]).active).toBe(true)
    expect(culler.update([0, 1, -46]).visibleRooms.size).toBe(0)
    expect(culler.update([0, 1, -6], [{ normal: [1, 0, 0], constant: -3 }]).visibleRooms.size).toBe(0)
    const result = culler.update([0, -4, 7])
    expect(result.exteriorVisible).toBe(false)
    const hall = {}, vault = {}, terrain = {}
    applyPortalVisibility(result, { rooms: { hall: [hall], vault: [vault] }, exterior: [terrain] })
    expect([hall.visible, vault.visible, terrain.visible]).toEqual([false, true, false])
  })

  it('exposes the chamber through an above-grade cutout', () => {
    const culler = createPortalCuller({
      rooms: { vault: { minXYZ: [-3, -10, -3], maxXYZ: [3, 0, 3] } },
      terrainCutouts: [pit],
    })
    expect(culler.update([0, 6, 0]).visibleRooms.has('vault')).toBe(true)
    expect(culler.update([0, -6, 0], [{ normal: [0, -1, 0], constant: -6 }]).exteriorVisible).toBe(false)
  })

  it('smoothly blends all nine RGB coefficients across the 2.5 m doorway ramp', () => {
    const door = { centerXYZ: [0, 0, 0], normal: [1, 0, 0] }
    const out = Array.from({ length: 9 }, (_, i) => [i, 2, 4])
    const room = Array.from({ length: 9 }, (_, i) => [3 * i, 4, 2])
    expect([-2, -1.25, 0, 1.25, 4].map((x) => doorwayBlendWeight([x, 0, 0], door))).toEqual([0, 0, 0.5, 1, 1])
    const probe = new LightProbe()
    expect(updateDoorwayProbe([0, 1, 0], door, out, room, probe)).toBe(0.5)
    expect(probe.sh.coefficients[8].toArray()).toEqual([16, 3, 3])
    const reference = probe.sh.getIrradianceAt(new Vector3(0, 1, 0), new Vector3()).toArray()
    evaluateSH9(crossFadeSH9(out, room, 0.5), [0, 1, 0]).forEach((value, i) => expect(value).toBeCloseTo(reference[i], 6))
  })

  it('guards open doorway straddling against flicker and adapts interior exposure asymmetrically', () => {
    expect(PORTAL_THRESHOLD_MARGIN_M).toBe(0.45)
    const rooms = { main: { minXYZ: [-4, 0, 0], maxXYZ: [4, 4, 8] } }
    const door = { from: 'exterior_street', to: 'main', centerXYZ: [0, 0, 0], normal: [0, 0, 1], widthM: 3, heightM: 3, state: 'OPEN' }
    const culler = createPortalCuller({ rooms, doorways: [door] })
    const straddle = culler.update([0, 1.6, 0.1])
    expect(straddle.straddlingDoorway).toBeTruthy()
    expect(straddle.visibleRooms.has('main')).toBe(true)
    expect(straddle.exteriorVisible).toBe(true)

    for (const id of INTERIOR_SITE_IDS) {
      expect(INTERIOR_LIGHTING_PROFILES[id]?.sh9).toHaveLength(9)
    }
    const multi = evaluateMultiDoorwayBlend([0, 1, 0.5], [door])
    expect(multi.weight).toBeGreaterThan(0.5)

    const adapter = createExposureAdapter({ exteriorExposure: 1.0, interiorExposure: 1.5, tauDark: 0.65, tauLight: 0.35 })
    const entering = adapter.update(1, 0.25)
    expect(entering).toBeGreaterThan(1.0)
    expect(entering).toBeLessThan(1.5)
    for (let i = 0; i < 40; i++) adapter.update(1, 0.1)
    expect(adapter.value).toBeCloseTo(1.5, 2)
    const exiting = adapter.update(0, 0.25)
    // Bright adaptation (tauLight=0.35) responds faster than dark adaptation (tauDark=0.65)
    expect(1.5 - exiting).toBeGreaterThan(entering - 1.0)
  })
})

function encodedTriangle() {
  const bytes = new ArrayBuffer(20 + 3 * 12 + 12)
  const view = new DataView(bytes)
  ;[0x31304354, 3, 1, 0, 0].forEach((v, i) => view.setUint32(i * 4, v, true))
  floor(-10)[0].flat().forEach((v, i) => view.setFloat32(20 + i * 4, v, true))
  for (let i = 0; i < 3; i++) view.setUint32(bytes.byteLength - 12 + i * 4, i, true)
  return bytes
}

describe('authored interior loading', () => {
  it('loads only the requested canonical sites and validates collision bounds', async () => {
    const metadata = {
      schema: 'tatooine.interiors-unified.v1',
      sites: { lars: { worldAnchor: { x: 1, z: 2 }, footprintXZ: [[-5, -5], [5, 5]] } },
    }
    const files = new Map([
      ['/data/tatooine_interiors_portals.json', JSON.stringify(metadata)],
      ['/data/lars.colbin.gz', encodedTriangle()],
    ])
    const [site] = await loadInteriorSites({ baseUrl: '/data/', fetcher: async (url) => new Response(files.get(url)), only: ['lars'] })
    expect(site.topmost(-2, -2)).toBe(-10)
    const invalid = encodedTriangle()
    new DataView(invalid).setUint32(invalid.byteLength - 4, 3, true)
    expect(() => decodeInteriorCollision(invalid)).toThrow('outside vertex table')
    expect(() => decodeInteriorCollision(invalid.slice(0, -4))).toThrow('counts')
  })
})
