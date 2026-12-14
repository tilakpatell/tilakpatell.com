// The settings every Meshy generation the site makes goes through: the
// newest model, the mesh as generated, PBR maps at 4K or 8K. A script builds
// its request body here and sends nothing this has not passed, so no lane
// makes a model with the settings that made the weak ones (`enable_pbr:
// false`, `texture_resolution: '2k'`, `should_remesh: true` at 30,000
// triangles: the census, docs/superpowers/evidence/asset-census/).
//
// Checked against Meshy's API pages on 2026-12-14 (docs.meshy.ai, image-to-3d
// and the changelog): `latest` is Meshy 7.5; `geometry_resolution` '4k' runs
// the Ultra pass at 4096³ and needs meshy-7.5, meshy-7.1 or latest;
// `texture_resolution` '4k' and '8k' need the meshy-7 (or meshy-6) texture
// model, and at '8k' no emission map is made. Read them again before a
// spend: `latest` moves.
//
//   modelBody({ image_url | prompt, close, target, ...extra }) → the body for
//       /openapi/v1/image-to-3d (or v2 text-to-3d), the defaults below
//       filled in; throws if anything in it is below them
//   retextureBody({ input_task_id | model_url, close, ...extra }) → the body
//       for /openapi/v1/retexture, the same texture rules
//   problems(body, { target }) → what in a body falls short, [] when none
//   credits({ close, rig, actions, retexture }) → what a job costs, from the
//       pricing page (a mesh with 4K textures 30, with 8K 35, ultra
//       geometry 5 more, rigging 5, an animation 3 an action, a retexture
//       10, 15 at 8K)
//
// The key is never here: the scripts read it from the environment (`meshy`,
// or MESHY_API_KEY from .env.local), and nothing calls Meshy at runtime.

export const MODEL = 'meshy-7.5';
export const TEXTURE_MODEL = 'meshy-7';

// what never ships: the older and lighter models, the Smart Topology ones
// (capped at 15,000 to 30,000 faces), and texture models without PBR or 4K
export const REFUSED_MODELS = new Set(['meshy-4', 'meshy-5', 'meshy-6', 'meshy-6-lite', 'meshy-7', 'meshy-n1', 'meshy-t2', 'meshy-t2.5', 'meshy-t3-preview']);
const TEXTURE_SIZES = new Set(['4k', '8k']);
const REMESH_MAX = 300000; // (Meshy's own ceiling for target_polycount)

export const DEFAULTS = Object.freeze({
  ai_model: MODEL,
  should_texture: true,
  texture_model: TEXTURE_MODEL,
  enable_pbr: true,
  texture_resolution: '4k',
  should_remesh: false, // the mesh as generated; the site cuts it to its class's target itself
  geometry_resolution: '4k',
  target_formats: ['glb'],
});

export function problems(body, { target = 0 } = {}) {
  const out = [];
  const model = body.ai_model ?? 'latest';
  if (model !== 'latest' && model !== MODEL) out.push(`ai_model ${model}: only ${MODEL} (or latest, which is it)`);
  if (REFUSED_MODELS.has(model)) out.push(`ai_model ${model} is refused`);
  if (body.model_type === 'smart-topology') out.push('a Smart Topology model is capped at 30,000 faces');
  if (body.should_texture === false) out.push('should_texture false: a model ships textured');
  if ((body.texture_model ?? TEXTURE_MODEL) !== TEXTURE_MODEL) out.push(`texture_model ${body.texture_model}: only ${TEXTURE_MODEL} gives PBR at 4K and 8K`);
  if (body.enable_pbr !== true) out.push('enable_pbr must be true (normal, roughness and metalness maps)');
  if (!TEXTURE_SIZES.has(body.texture_resolution)) out.push(`texture_resolution ${body.texture_resolution ?? '2k (the default)'}: 4k at the least`);
  if (body.hd_texture === false) out.push('hd_texture false');
  if (body.should_remesh) {
    const n = body.target_polycount ?? 30000;
    if (n < target) out.push(`a remesh to ${n} triangles is under the census target of ${target}`);
    if (n > REMESH_MAX) out.push(`target_polycount ${n} is over Meshy's ${REMESH_MAX}`);
  }
  if (body.geometry_resolution !== undefined && body.geometry_resolution !== '4k' && body.geometry_resolution !== '2k') out.push(`geometry_resolution ${body.geometry_resolution}: 4k (2k where an endpoint has no 4k)`);
  if (body.add_low_poly) out.push('add_low_poly: the low-poly output never ships');
  return out;
}

function checked(body, target) {
  const bad = problems(body, { target });
  if (bad.length) throw new Error(`Meshy settings refused: ${bad.join('; ')}`);
  return body;
}

// `close`: seen up close (a ship flown, a lead figure, a hero prop): 8K maps,
// unless it has lights of its own (`glow`), which 8K drops the emission of
export function modelBody({ close = false, glow = false, target = 0, ...rest } = {}) {
  if (!rest.image_url && !rest.image_urls && !rest.prompt) throw new Error('Meshy: an image_url, image_urls or prompt is needed');
  const body = { ...DEFAULTS, texture_resolution: close && !glow ? '8k' : '4k', ...rest };
  return checked(body, target);
}

export function retextureBody({ close = false, glow = false, ...rest } = {}) {
  if (!rest.input_task_id && !rest.model_url) throw new Error('Meshy: an input_task_id or model_url is needed');
  // (/retexture names its texture model by ai_model, and takes only meshy-7 or
  // latest for 4K and 8K with PBR: docs.meshy.ai, 2026-12-14)
  const body = { ai_model: TEXTURE_MODEL, enable_pbr: true, enable_original_uv: true, texture_resolution: close && !glow ? '8k' : '4k', target_formats: ['glb'], ...rest };
  const bad = problems({ ...body, should_texture: true }).filter((p) => !p.startsWith('ai_model'));
  if (bad.length) throw new Error(`Meshy settings refused: ${bad.join('; ')}`);
  return body;
}

export function credits({ close = false, rig = false, actions = 0, retexture = false } = {}) {
  if (retexture) return close ? 15 : 10;
  return (close ? 35 : 30) + 5 + (rig ? 5 : 0) + actions * 3;
}
