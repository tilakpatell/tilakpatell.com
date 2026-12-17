// Lets Node import the site's own modules, which name each other as Vite does (`./audit`, not `./audit.js`, a JSON
// file with no import attribute), so the scale gate reads the catalogues' declared sizes where the scenes read them.
// Import it before any module under src/. A Vite virtual module (`virtual:bf2017-published`) is read as empty: what
// the build makes, the gate does not see.
import { register } from 'node:module';

const hook = `
const json = (r) => (r.url.endsWith('.json') ? { ...r, importAttributes: { ...r.importAttributes, type: 'json' } } : r);
export async function resolve(spec, ctx, next) {
  if (spec.startsWith('virtual:')) return { url: 'data:text/javascript,export default {}', shortCircuit: true };
  try { return json(await next(spec, ctx)); } catch (e) {
    if (e?.code !== 'ERR_MODULE_NOT_FOUND' || !(spec.startsWith('.') || spec.startsWith('/'))) throw e;
    for (const tail of ['.js', '.mjs', '/index.js']) { try { return json(await next(spec + tail, ctx)); } catch {} }
    throw e;
  }
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`, import.meta.url);
