/* global document */
// Built-site journeys for reveal-check.mjs, e.g.
//   CHECK=1 node scripts/reveal-check.mjs hogwarts minecraft yavin
// On desktop and tablet, the runner keeps “Always load” and “Try anyway”
// (tp-worlds, tp-software), like perf-probe. No development hooks here.
// drawn goes to the page on its own, alongside the shared LoadingVeil test.
// Look for the particular stage drawing, since a backdrop or a menu can
// have a full-sized canvas before the world is even downloaded.
import { SYSTEMS } from '../../src/components/galaxy/systems.js';
import { landKind } from '../../src/components/galaxy/gameLevels.js';
import { MOONS } from '../../src/components/universe/universes.js';
import { HEAVY } from './perf-routes.mjs';

const click = (button) => button.click({ timeout: 300000 });
const town = () => Boolean(document.querySelector('.me-page[data-chapter] .shire-stage:not(.rush-stage) > .shire-canvas[data-on]'));
const street = () => Boolean(document.querySelector('.rm-world-canvas[data-on] > .world-canvas')) && !document.querySelector('.rm-opening');
// The host gets data-gl="on" only after a draw. A surface already says
// “landing” while its page is waiting for the renderer.
const surface = () => Boolean(document.querySelector('.surface-page:is([data-phase="walk"],[data-phase="landing"]) .surface-map[data-gl="on"] > .world-canvas'));
const moon = () => Boolean(document.querySelector('.rm-surface .surface-map[data-gl="on"] > .world-canvas, .rm-world-canvas[data-on] > .world-canvas')) && !document.querySelector('.rm-opening');
const towns = ['shire', 'bree', 'weathertop', 'rivendell', 'moria', 'lorien', 'amon-hen', 'dead-marshes', 'cirith-ungol', 'mordor', 'minas-tirith', 'orthanc', 'edoras'];
// The same selection as surface/sites, held to SURFACES by the test. The
// systems list, unlike the scene builders, imports directly into Node.
const surfaces = SYSTEMS.filter((s) => s.body && landKind(s.id) === 'world');
// Follow the performance probe’s route when the optional flight is present.
const flight = HEAVY.find(({ journey }) => journey === 'fly');

export const WORLD_JOURNEYS = {
  deathstar: { route: '/deathstar', drawn: () => Boolean(document.querySelector('.ds-gl canvas[data-on]')) },
  deathstarInside: {
    route: '/deathstar/inside?side=rebel&station=ds1&mode=roam',
    drawn: () => Boolean(document.querySelector('.ds-stage[data-gl="on"] > .world-canvas')) && !document.querySelector('.ds-cover, .ds-hud[data-start]'),
  },
  ...(flight && { fly: { route: flight.route, drawn: () => Boolean(document.querySelector('.fly-stage[data-gl="on"] > .world-canvas')) } }),
  music: { route: '/music', drawn: () => Boolean(document.querySelector('.mw-canvas[data-on]')) },
  middleEarth: { route: '/middle-earth', drawn: town },
  middleEarthMap: {
    route: '/middle-earth/map',
    drawn: () => {
      // MapBackdrop keeps its painted sheet on software GL.
      const map = document.querySelector('.me-atlas[data-hub]:not([data-opening])');
      const gl = map?.querySelector('canvas[data-layer="gl"]');
      return gl ? gl.hasAttribute('data-on') : map?.querySelector('canvas[data-layer="flat"]')?.width > 300;
    },
  },
  study: { route: '/middle-earth/study', drawn: () => Boolean(document.querySelector('.redbook-stage[data-gl="on"] > .world-canvas')) },
  road: { route: '/middle-earth/road', drawn: () => Boolean(document.querySelector('.road-stage[data-gl="on"] > .world-canvas')) },
  cybertron: {
    route: '/cybertron',
    enter: (page) => click(page.locator('.cyw-start .btn-primary')),
    drawn: () => Boolean(document.querySelector('.cyw[data-playing] .cyw-canvas[data-gl="on"] > .world-canvas')),
  },
  marvel: {
    route: '/avengers',
    drawn: () => {
      if (localStorage.getItem('tp-quality') !== 'low') return Boolean(document.querySelector('.dd-sky-stage[data-gl="on"] > .world-canvas'));
      return document.querySelector('.dd-sky-still')?.naturalWidth > 0;
    },
  },
  marvelCitadel: { route: '/avengers/citadel', drawn: () => Boolean(document.querySelector('.mv-citadel-stage[data-gl="on"] > .world-canvas')) },
  avengers: { route: '/avengers/compound', drawn: () => Boolean(document.querySelector('.cw-canvas[data-on] > .world-canvas')) },
  abq: { route: '/albuquerque', drawn: () => Boolean(document.querySelector('.abq-world-canvas[data-on]')) },
  scranton: { route: '/scranton', drawn: () => Boolean(document.querySelector('.dm-stage .shire-canvas[data-on]')) },
  c137: { route: '/c-137', drawn: street },
  citadel: { route: '/c-137/citadel', drawn: () => Boolean(document.querySelector('.citadel-canvas[data-on] > .world-canvas')) },
  curve: { route: '/curve', drawn: () => Boolean(document.querySelector('.curve-stage[data-gl="on"] > .world-canvas')) },
  dotMatrix: { route: '/dot-matrix', drawn: () => Boolean(document.querySelector('.dm-canvas[data-on]')) },
  mario64: {
    route: '/dot-matrix/64',
    async enter(page) {
      await click(page.getByRole('button', { name: 'Play the fan tribute instead' }));
      await click(page.locator('.m64-start'));
    },
    drawn: () => Boolean(document.querySelector('.m64-stage[data-gl="on"] .m64-hud')) && !document.querySelector('.m64-fade[data-on]'),
  },
  minecraft: {
    route: '/dot-matrix/minecraft?world=1',
    async enter(page) {
      await click(page.getByRole('button', { name: /Walk the tribute/ }));
      await click(page.locator('.mc-title').getByRole('button', { name: 'Play', exact: true }));
    },
    drawn: () => Boolean(document.querySelector('.mc-stage[data-gl="on"] .mc-hud')) && !document.querySelector('.mc-screen'),
  },
  earth: { route: '/earth', drawn: () => Boolean(document.querySelector('.earth-stage[data-gl="on"] > .world-canvas')) },
  caribbean: {
    route: '/caribbean',
    async enter(page) {
      const play = page.locator('.dt-go');
      const anyway = page.locator('.dt-gate').getByRole('button', { name: /Play anyway/ });
      await play.or(anyway).waitFor({ timeout: 300000 });
      if (await anyway.isVisible()) await click(anyway);
      await click(play);
    },
    drawn: () => Boolean(document.querySelector('.dt-screen[data-phase="running"] > .g3-canvas')),
  },
  invincible: { route: '/invincible', drawn: () => document.querySelector('.inv-sky-canvas')?.width > 300 },
  hogwarts: { route: '/hogwarts', drawn: () => Boolean(document.querySelector('.hogwarts-stage[data-gl="on"] > .world-canvas')) },
  ...Object.fromEntries(towns.map((id) => [id, { route: `/middle-earth/${id}`, drawn: town }])),
  ...Object.fromEntries(MOONS.map(({ id, to }) => [id, { route: to, drawn: moon }])),
  ...Object.fromEntries(surfaces.map(({ id }) => [id, { route: `/galaxy/${id}/surface`, drawn: surface }])),
};
