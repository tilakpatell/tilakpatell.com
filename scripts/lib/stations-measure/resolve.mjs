// Lets Node import the site's own modules for the stations' measure: as scripts/scale/resolve.mjs (Vite's bare
// `./name` and JSON with no attribute), and also a folder named for its index (`./home`), which Node refuses.
// A stylesheet or a picture a module imports is read as empty, and Vite's import.meta.glob as a glob that finds
// nothing (what the build makes, the measure does not see). Import it before any module under src/.
import { register } from 'node:module';

const hook = `
const json = (r) => (r.url.endsWith('.json') ? { ...r, importAttributes: { ...r.importAttributes, type: 'json' } } : r);
const EMPTY = /\\.(css|png|jpe?g|webp|ktx2|glsl|svg|wav|mp3|ogg)(\\?.*)?$/;
export async function resolve(spec, ctx, next) {
  if (spec.startsWith('virtual:') || EMPTY.test(spec)) return { url: 'data:text/javascript,export default {}', shortCircuit: true };
  try { return json(await next(spec, ctx)); } catch (e) {
    const missing = e?.code === 'ERR_MODULE_NOT_FOUND' || e?.code === 'ERR_UNSUPPORTED_DIR_IMPORT';
    if (!missing || !(spec.startsWith('.') || spec.startsWith('/'))) throw e;
    for (const tail of ['.js', '.mjs', '.jsx', '/index.js']) { try { return json(await next(spec + tail, ctx)); } catch {} }
    throw e;
  }
}
export async function load(url, ctx, next) {
  const r = await next(url, ctx);
  if (!url.includes('/src/') || r.format !== 'module' || r.source == null) return r;
  const text = String(r.source);
  return text.includes('import.meta.glob') ? { ...r, source: text.replace(/import\\.meta\\.glob\\(/g, '((..._) => ({}))(') } : r;
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`, import.meta.url);
