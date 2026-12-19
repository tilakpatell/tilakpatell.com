// /bake/ask: a visitor's page saying which Astra world it is visiting, so
// the owner's desktop bakes that world in full and puts it on the bucket for
// everyone (the owner's yes, 16 Dec 2026, #3001; the design, #3001 comment
// 7776957086). A visitor's own browser bakes the world's first levels itself;
// this only asks for the rest. Nothing a visitor sends is ever served: the
// desktop bakes the world again from its address alone.
//
// One small object a world, under ASKS in the private bucket the Worker
// already holds (PLAY): written once, its key the address, so a world asked
// for a thousand times costs one write and a read each time. Only the site's
// own pages may ask (the browser's Sec-Fetch-Site), only by POST, only with a
// world's address (letters, then numbers, colon-separated) in a body under
// 256 bytes.
//
//   askBake(request, env) → Promise<Response> (202 recorded, 204 already asked)
//   isAddress(text) → boolean
export const ASKS = 'astra/bake-asks/';
const ADDRESS = /^u\d{1,2}:[a-z]{1,4}(:\d{1,9}){1,4}$/;

export const isAddress = (text) => typeof text === 'string' && text.length <= 48 && ADDRESS.test(text);

export async function askBake(request, env) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return new Response(null, { status: 403 });
  const text = await request.text();
  if (text.length > 256) return new Response(null, { status: 413 });
  let address;
  try { address = JSON.parse(text).address; } catch { return new Response(null, { status: 400 }); }
  if (!isAddress(address)) return new Response(null, { status: 400 });
  const key = ASKS + address;
  if (await env.PLAY.head(key)) return new Response(null, { status: 204 });
  await env.PLAY.put(key, JSON.stringify({ address, asked: new Date().toISOString() }), { httpMetadata: { contentType: 'application/json' } });
  return new Response(null, { status: 202 });
}
