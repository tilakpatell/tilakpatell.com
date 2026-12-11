import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { portalNodesSource } from './rick-portal-nodes.mjs';

it('compiles the node renderer’s portal face from the current shared art', () => {
  const file = new URL('../src/lib/three/rickPortalFaceNodes.js', import.meta.url);
  expect(readFileSync(file, 'utf8')).toBe(portalNodesSource());
});
