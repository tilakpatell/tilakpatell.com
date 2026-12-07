// The site's modules as a visitor's worker runs them, loaded through Vite's
// SSR loader (as scripts/tiffin-bins-bake.mjs does), from the repository's root.
import { createServer } from 'vite';

export async function siteModules(paths) {
  const vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'warn' });
  try {
    return await Promise.all(paths.map((p) => vite.ssrLoadModule(p)));
  } finally {
    await vite.close();
  }
}

export const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
export const WASM = 'lab/rust-for-speed';
