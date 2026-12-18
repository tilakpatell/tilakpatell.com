// The person for scale, skinned and walking, for the page: tat-people's dressed
// farmer on the 2017 game's Walrus_HumanMale skeleton (their lab file until they
// publish a skinned one), with the game's humanoid `walk` and `idle` clips
// (public/models/galaxy/bf2017/clips-humanoid.glb) bound to it by joint name,
// maps as KTX2 (UASTC), geometry with meshopt.
//
//   node scripts/tatooine/port/models/person.mjs [--version v001] [--src <glb>]
//
// Out: <shared>/web/models/<version>/people/person_farmer.glb

import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRTextureBasisu } from '@gltf-transform/extensions'
import { dedup, listTextureSlots, prune, quantize, reorder } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { encodeImage, roleOf } from '../../../ktx2.mjs'

const SHARED = resolve(process.env.TAT_SHARED ?? join(homedir(), 'tatooine-master'))
const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => (a.startsWith('--') ? [a.slice(2), all[i + 1]] : null)).filter(Boolean))
const SRC = args.src ?? 'C:/Users/tilak/src/tilakpatell.com/.claude/worktrees/tatooine-people/lab/people/game/farmer/E.glb'
const OUT = join(SHARED, 'web', 'models', args.version ?? 'v001', 'people', 'person_farmer.glb')
const CLIPS = ['walk', 'idle']

await MeshoptDecoder.ready
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(SRC)
const clips = await io.read('public/models/galaxy/bf2017/clips-humanoid.glb')
const buffer = doc.getRoot().listBuffers()[0]
const byName = new Map(doc.getRoot().listNodes().map((n) => [n.getName(), n]))

// the clips, bound to the farmer's joints by name
for (const src of clips.getRoot().listAnimations().filter((a) => CLIPS.includes(a.getName()))) {
  const anim = doc.createAnimation(src.getName())
  let bound = 0, skipped = 0
  for (const ch of src.listChannels()) {
    const node = byName.get(ch.getTargetNode()?.getName())
    if (!node) {
      skipped++
      continue
    }
    const s = ch.getSampler()
    const copy = (a) => doc.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setNormalized(a.getNormalized()).setBuffer(buffer)
    const sampler = doc.createAnimationSampler().setInterpolation(s.getInterpolation()).setInput(copy(s.getInput())).setOutput(copy(s.getOutput()))
    anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(ch.getTargetPath()).setSampler(sampler))
    bound++
  }
  console.log(`${src.getName()}: ${bound} channels bound, ${skipped} skipped`)
}

// the maps as KTX2, four at a time
const textures = doc.getRoot().listTextures()
let next = 0
await Promise.all(Array.from({ length: 4 }, async () => {
  while (next < textures.length) {
    const t = textures[next++]
    const { ktx2 } = await encodeImage(Buffer.from(t.getImage()), { role: roleOf(listTextureSlots(t)) })
    t.setImage(new Uint8Array(ktx2)).setMimeType('image/ktx2')
    if (t.getURI()) t.setURI(t.getURI().replace(/\.[a-z]+$/i, '.ktx2'))
  }
}))
doc.createExtension(KHRTextureBasisu).setRequired(true)
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
await doc.transform(dedup(), prune(), reorder({ encoder: MeshoptEncoder, target: 'performance' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0|TANGENT)$/ }))

mkdirSync(dirname(OUT), { recursive: true })
await io.write(OUT, doc)
let tris = 0, lo = Infinity, hi = -Infinity
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
  tris += (p.getIndices()?.getCount() ?? 0) / 3
  const a = p.getAttribute('POSITION')
  lo = Math.min(lo, a.getMin([])[1])
  hi = Math.max(hi, a.getMax([])[1])
}
console.log(`${OUT}: ${(statSync(OUT).size / 1048576).toFixed(1)} MB, ${tris} triangles, clips ${doc.getRoot().listAnimations().map((a) => a.getName()).join(', ')}, bind-pose y ${lo.toFixed(3)}..${hi.toFixed(3)}`)

// where the person stands: the stage's figure before each shot camera (placements.py's life/scale/figure_neutral)
const WORK = join(SHARED, 'web', '_work', 'models')
const src = JSON.parse(readFileSync(join(WORK, 'sources.json'), 'utf8')).models['life/scale/figure_neutral']
if (src) {
  const b = readFileSync(join(WORK, src.raw))
  const m = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
  const spots = []
  for (let i = 0; i < m.length; i += 12) spots.push({ p: [m[i + 9], m[i + 10], m[i + 11]].map((v) => +v.toFixed(3)), yaw: +Math.atan2(m[i + 6], m[i + 8]).toFixed(4) })
  writeFileSync(join(dirname(OUT), 'spots.json'), JSON.stringify({ model: 'person_farmer.glb', height: 1.8, spots }, null, 1))
  console.log(`${spots.length} spots`)
}
