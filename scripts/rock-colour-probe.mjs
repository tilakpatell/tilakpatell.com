/* global document */
// What colour a belt rock is, its material alone: one hero rock (heroRocks.js), worn as the belt wears it (an
// InstancedMesh, its instance colour a tone of belt.js's TONES), lit by a pure white light, drawn with no tone
// mapping and no post into a float target, and its lit pixels read in linear light. Red over blue on the brightest
// fifth of them, against the tone's own: what the material, the airless law and the hero file add to the rock's
// colour (2026-12-16: nothing, 1.354 against the tone's 1.356; a grey tone 1.000). For the star light lane's
// `rock-colour` case, which reads the scene's own pixels against this.
//
//   node scripts/rock-colour-probe.mjs [--url http://127.0.0.1:5199] [--rock eros] [--detail low]
//
// Needs a dev server (npx vite --port 5199): the page imports the site's own modules. Headless Chromium draws in
// software; the colours are the picture's.
import { readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const base = arg('url', 'http://127.0.0.1:5199');
const exe = (await readdir('/opt/pw-browsers').catch(() => [])).filter((n) => /^chromium-\d+$/.test(n)).flatMap((n) => [`/opt/pw-browsers/${n}/chrome-linux/chrome`, `/opt/pw-browsers/${n}/chrome-linux64/chrome`]).find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage();
await page.goto(`${base}/`, { waitUntil: 'domcontentloaded', timeout: 300000 });
const out = await page.evaluate(
  async ({ rock, detail }) => {
    // (three.js as the site's own modules have it: the URL the dev server rewrote their import to, so one instance)
    const served = await (await fetch('/src/lib/three/rock.js')).text();
    const THREE = await import(served.match(/from\s+["']([^"']*\/three\.js[^"']*)["']/)[1]);
    const { heroMaterial, loadHero } = await import('/src/components/universe/heroRocks.js');
    const { TONES } = await import('/src/components/universe/belt.js');
    const { rockMaterial } = await import('/src/lib/three/rock.js');
    const hero = await loadHero(rock, { detail, far: false });
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const renderer = new THREE.WebGLRenderer({ canvas });
    renderer.toneMapping = THREE.NoToneMapping;
    const target = new THREE.WebGLRenderTarget(256, 256, { type: THREE.FloatType });
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    cam.position.set(0, 0, 6);
    cam.lookAt(0, 0, 0);
    // (red over blue, linear, on the brightest fifth of the lit pixels; `phase` the sun's angle off the eye, degrees)
    const redOverBlue = (material, { tone, phase = 0 }) => {
      const scene = new THREE.Scene();
      const light = new THREE.DirectionalLight(0xffffff, 1);
      const a = (phase * Math.PI) / 180;
      light.position.set(Math.sin(a) * 10, 0, Math.cos(a) * 10);
      scene.add(light);
      const mesh = new THREE.InstancedMesh(hero.geometry, material, 1);
      mesh.setMatrixAt(0, new THREE.Matrix4().makeScale(1.4, 1.4, 1.4));
      mesh.setColorAt(0, new THREE.Color(tone));
      scene.add(mesh);
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
      const px = new Float32Array(256 * 256 * 4);
      renderer.readRenderTargetPixels(target, 0, 0, 256, 256, px);
      const lit = [];
      for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 0) lit.push([px[i], px[i + 1], px[i + 2]]);
      lit.sort((p, q) => q[1] - p[1]);
      const top = lit.slice(0, Math.max(1, Math.floor(lit.length / 5)));
      return +(top.reduce((s, p) => s + p[0], 0) / top.reduce((s, p) => s + p[2], 0)).toFixed(3);
    };
    const rows = TONES.map((tone) => {
      const c = new THREE.Color(tone);
      return {
        tone,
        itself: +(c.r / c.b).toFixed(3),
        standard: redOverBlue(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), { tone }),
        rock: redOverBlue(rockMaterial({ paint: 0 }), { tone }),
        hero: redOverBlue(heroMaterial(hero), { tone }),
        hero60: redOverBlue(heroMaterial(hero), { tone, phase: 60 }),
      };
    });
    rows.push({ tone: '#808080', itself: 1, hero: redOverBlue(heroMaterial(hero), { tone: '#808080' }) });
    return { rock, detail, heroHasColour: Boolean(hero.geometry.attributes.color), rows };
  },
  { rock: arg('rock', 'eros'), detail: arg('detail', 'low') },
);
console.log(JSON.stringify(out, null, 1));
await browser.close();
