import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Over a live 3D canvas redrawn every frame, backdrop-filter copies and blurs
// the entire framebuffer each frame (5 MP on a 2x Retina display). RULES.md
// ("Readable" and "A fight's screen" rule 4) keeps HUDs, menus, overlays and
// debug panels crisp without blur. Static Classic-site photo buttons in
// src/index.css are outside this check.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function walkCss(dir) {
  return readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true }).flatMap((entry) => {
    const next = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return walkCss(next);
    return entry.name.endsWith('.css') ? [next] : [];
  });
}

function backdropBlurs(text) {
  const withoutComments = text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const out = [];
  withoutComments.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/(?:^|[\s;{-])(?:-webkit-)?backdrop-filter\s*:\s*([^;}]+)/gi)) {
      const value = m[1].trim().toLowerCase();
      if (value !== 'none') out.push(`${i + 1}: ${m[0].trim()}`);
    }
  });
  return out;
}

const SHEETS = [...walkCss('components'), ...walkCss('styles'), ...walkCss('runtime/hud')];
const INLINE_STYLE_FILES = ['lib/debugPanel.js'];

describe('no backdrop-filter blur over live 3D canvases', () => {
  it('flags active backdrop-filter rules and ignores none or comments', () => {
    expect(backdropBlurs('.a { backdrop-filter: blur(8px); }')).toHaveLength(1);
    expect(backdropBlurs('.a { -webkit-backdrop-filter: blur(4px); }')).toHaveLength(1);
    expect(backdropBlurs('.a{backdrop-filter:blur(20px)}')).toHaveLength(1);
    expect(backdropBlurs('.a { backdrop-filter: none; -webkit-backdrop-filter: none; }')).toHaveLength(0);
    expect(backdropBlurs('/* backdrop-filter: blur(10px); */')).toHaveLength(0);
    expect(backdropBlurs('/* no\nbackdrop-filter: blur(10px)\n*/')).toHaveLength(0);
  });

  it('keeps every component, lazy style and HUD stylesheet free of backdrop-filter blur', () => {
    const hits = SHEETS.flatMap((file) => backdropBlurs(read(file)).map((line) => `${file}:${line}`));
    expect(hits).toEqual([]);
  });

  it('keeps the runtime debug panel free of backdrop-filter blur', () => {
    const hits = INLINE_STYLE_FILES.flatMap((file) => backdropBlurs(read(file)).map((line) => `${file}:${line}`));
    expect(hits).toEqual([]);
  });
});
