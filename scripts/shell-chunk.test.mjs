import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { inShell, shellGroup, staticClosure } from './shell-chunk.mjs';

// main → app → (nav, icon) ; app ⇢ page (dynamic) → widget ; nav → app (a cycle)
const GRAPH = {
  '/r/src/main.jsx': ['/r/src/App.jsx', '/r/src/index.css'],
  '/r/src/App.jsx': ['/r/src/Nav.jsx', '/r/node_modules/react/index.js', 'virtual:react-icon/ri/RiX'],
  '/r/src/Nav.jsx': ['/r/src/App.jsx'],
  '/r/src/index.css': [],
  '/r/node_modules/react/index.js': [],
  'virtual:react-icon/ri/RiX': [],
  '/r/src/Page.jsx': ['/r/src/Widget.jsx'],
  '/r/src/Widget.jsx': [],
};
const info = (id) => (GRAPH[id] ? { id, importedIds: GRAPH[id], dynamicallyImportedIds: id === '/r/src/App.jsx' ? ['/r/src/Page.jsx'] : [] } : null);
const VENDOR = /node_modules[\\/]react[\\/]/;

describe('the shell chunk', () => {
  it('walks the static imports alone, through a cycle', () => {
    expect([...staticClosure('/r/src/main.jsx', info)].sort()).toEqual(['/r/node_modules/react/index.js', '/r/src/App.jsx', '/r/src/Nav.jsx', '/r/src/index.css', '/r/src/main.jsx', 'virtual:react-icon/ri/RiX']);
  });

  it('takes the closure but its stylesheets and what vendor takes', () => {
    const closure = staticClosure('/r/src/main.jsx', info);
    expect(inShell('/r/src/Nav.jsx', closure, VENDOR)).toBe(true);
    expect(inShell('virtual:react-icon/ri/RiX', closure, VENDOR)).toBe(true);
    expect(inShell('/r/src/index.css', closure, VENDOR)).toBe(false);
    expect(inShell('/r/node_modules/react/index.js', closure, VENDOR)).toBe(false);
    expect(inShell('/r/src/Widget.jsx', closure, VENDOR)).toBe(false);
    // (the module that imports every page stays with the entry)
    expect(inShell('/r/src/App.jsx', closure, VENDOR, new Set(['/r/src/App.jsx']))).toBe(false);
  });

  it('names a module shell or leaves it, the closure read once', () => {
    let reads = 0;
    // shellGroup resolves the entry and the kept modules with node:path.
    // Give the synthetic graph the same drive and separators on Windows.
    const local = (id) => id.startsWith('/') ? resolve(id) : id;
    const modules = new Map(Object.keys(GRAPH).map((id) => [local(id), {
      id: local(id),
      importedIds: info(id).importedIds.map(local),
      dynamicallyImportedIds: info(id).dynamicallyImportedIds.map(local),
    }]));
    const ctx = { getModuleInfo: (id) => (reads++, modules.get(id)) };
    const { name } = shellGroup('src/main.jsx', VENDOR, { keep: ['src/App.jsx'], root: '/r' });
    expect(name(local('/r/src/Nav.jsx'), ctx)).toBe('shell');
    expect(name(local('/r/src/App.jsx'), ctx)).toBe(null);
    expect(name(local('/r/src/main.jsx'), ctx)).toBe(null);
    const after = reads;
    expect(name(local('/r/src/Page.jsx'), ctx)).toBe(null);
    expect(reads).toBe(after);
  });

  it('finds the entry when the bundler writes forward slashes and node:path back slashes (a build on Windows)', () => {
    const win = (id) => (id.startsWith('/') ? `C:${id}` : id);
    const modules = new Map(Object.keys(GRAPH).map((id) => [win(id), { id: win(id), importedIds: info(id).importedIds.map(win), dynamicallyImportedIds: [] }]));
    const closure = staticClosure('C:\\r\\src\\main.jsx', (id) => modules.get(id));
    expect(closure.has('C:/r/src/Nav.jsx')).toBe(true);
    expect(inShell('C:/r/src/Nav.jsx', closure, VENDOR)).toBe(true);
    expect(inShell('C:/r/src/App.jsx', closure, VENDOR, new Set(['C:/r/src/App.jsx']))).toBe(false);
    expect(inShell('C:/r/src/Widget.jsx', closure, VENDOR)).toBe(false);
  });
});
