// Where the page reads the Houdini world's web files from: the exporters' folder (scripts/tatooine/port/ writes
// <shared>/web/<part>/<version>/ and web/manifest.json), served by a static server in development
// (http://localhost:5178/, CORS on) and from the asset bucket later. The base is VITE_TATOOINE_PORT, a URL with or
// without a trailing slash. A part is found through the manifest, never by a version written in code, so a new export
// is picked up by reloading the page.
//
//   base() -> string                              the base URL, no trailing slash
//   manifest({ fresh }) -> Promise<{ parts }>     web/manifest.json, fetched once (fresh: again)
//   part(name) -> Promise<{ version, path, ... }> one part's row; rejects with PortError('missing-part') when not exported
//   url(name, file) -> Promise<string>            the URL of a file of a part's current version
//   json(name, file) -> Promise<any>
//   bytes(name, file) -> Promise<ArrayBuffer>
//   PortError                                     { code: 'missing-part' | 'http' | 'network', url, status }
//   configure({ base, fetch })                    for tests and harness pages

const DEFAULT_BASE = 'http://localhost:5178';

let cfg = { base: null, fetch: null };
let cached = null;

export class PortError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.name = 'PortError';
    this.code = code;
    Object.assign(this, extra);
  }
}

export function configure({ base, fetch: f } = {}) {
  cfg = { base: base ?? null, fetch: f ?? null };
  cached = null;
}

export function base() {
  const env = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_TATOOINE_PORT : undefined;
  return String(cfg.base ?? env ?? DEFAULT_BASE).replace(/\/+$/, '');
}

const get = async (url) => {
  const f = cfg.fetch ?? globalThis.fetch;
  let res;
  try {
    res = await f(url);
  } catch (e) {
    throw new PortError('network', `could not reach ${url}: ${e?.message ?? e}`, { url });
  }
  if (!res.ok) throw new PortError('http', `${url}: ${res.status}`, { url, status: res.status });
  return res;
};

export function manifest({ fresh = false } = {}) {
  if (!cached || fresh) {
    cached = get(`${base()}/manifest.json`).then((r) => r.json());
    cached.catch(() => { cached = null; });
  }
  return cached;
}

export async function part(name) {
  const row = (await manifest()).parts?.[name];
  if (!row) throw new PortError('missing-part', `the part "${name}" is not exported (web/manifest.json)`, { part: name });
  return row;
}

export async function url(name, file) {
  const row = await part(name);
  return `${base()}/${row.path}/${file}`;
}

export async function json(name, file) {
  return (await get(await url(name, file))).json();
}

export async function bytes(name, file) {
  return (await get(await url(name, file))).arrayBuffer();
}
