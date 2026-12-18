// Lets a node script import src/ modules as Vite does: a relative import with no extension resolves to
// its `.js` (or its folder's `index.js`). Use: node --import ./scripts/lib/src-imports.mjs scripts/<script>.mjs
import { registerHooks } from 'node:module';

registerHooks({
  resolve(spec, context, next) {
    if (!/^\.{1,2}\//.test(spec) || /\.[cm]?js(on)?$/.test(spec)) return next(spec, context);
    try {
      return next(`${spec}.js`, context);
    } catch {
      return next(`${spec}/index.js`, context);
    }
  },
});
