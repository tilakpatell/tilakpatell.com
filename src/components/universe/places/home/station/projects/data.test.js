import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { education, profile, skills } from '../../../../../../data/profile';
import { projectById } from '../../../../../../data/projects';
import { fmtMonth, roles } from '../../../../../../data/roles';
import { DECK_C, DECK_R, PROFILE, ROLES, STOPS, rolePos } from './data';

// which of the site’s projects each bay shows
const PROJECT_OF = { gpu: 'gpu-checkpoint-restart', gameboy: 'gameboy-emulator', devspace: 'devspace', oss: 'awesome-copilot' };
const stop = (id) => STOPS.find((s) => s.id === id);
const siteRole = (id) => roles.find((r) => r.id === id);
const text = (v) => typeof v === 'string' && v.trim().length > 0;
const point = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
const HEX = /^#[0-9a-f]{6}$/;

describe('what the Projects station says', () => {
  it('says of each project bay what the site’s record of that project says: title, stack and lines', () => {
    for (const [id, projectId] of Object.entries(PROJECT_OF)) {
      const p = projectById(projectId);
      expect(p, projectId).toBeTruthy();
      const s = stop(id);
      expect(s.title, id).toBe(p.title);
      expect(s.stack, id).toEqual(p.stack);
      // (its bullets, or its summary where it has none)
      expect(s.lines, id).toEqual(p.bullets?.length ? p.bullets : [p.summary]);
    }
  });

  it('says of each role what the site’s role of the same id says', () => {
    expect(ROLES.map((r) => r.id)).toEqual(['src', 'pendar', 'bose', 'rtx', 'aws']);
    for (const r of ROLES) {
      const site = siteRole(r.id);
      expect(site, r.id).toBeTruthy();
      expect(r.org, r.id).toBe(site.company);
      expect(r.role, r.id).toBe(site.title);
      expect(r.where, r.id).toBe(site.location);
      expect(r.when, r.id).toBe(`${fmtMonth(site.start)} to ${site.end ? fmtMonth(site.end) : 'present'}`);
      expect(r.stack, r.id).toEqual(site.stack);
      expect(r.lines, r.id).toEqual(site.bullets);
    }
  });

  it('stands the roles oldest first round the deck’s arc, each with its angle and its colour', () => {
    const starts = ROLES.map((r) => siteRole(r.id).start);
    expect(starts).toEqual([...starts].sort());
    for (const r of ROLES) {
      expect(Number.isFinite(r.ang), r.id).toBe(true);
      expect(r.accent, r.id).toMatch(HEX);
      const [x, z] = rolePos(r);
      expect(Math.hypot(x - DECK_C[0], z - DECK_C[1]), r.id).toBeCloseTo(DECK_R, 9);
    }
    // (the angles fall as the arc is walked, so no two consoles share a place)
    const angles = ROLES.map((r) => r.ang);
    expect(angles).toEqual([...angles].sort((a, b) => b - a));
    expect(new Set(angles).size).toBe(angles.length);
    expect(DECK_C).toEqual([87, 12]);
    expect(DECK_R).toBe(8.4);
  });

  it('keeps every stop’s layout: its id, zone, label, kicker, colour, and where the camera stands, looks and passes', () => {
    expect(STOPS.map((s) => s.id)).toEqual(['hangar', 'gpu', 'gameboy', 'devspace', 'oss', 'deck', 'ext']);
    expect(STOPS.map((s) => s.zone)).toEqual(['hangar', 'bayC', 'bayA', 'bayD', 'bayB', 'deck', 'ext']);
    for (const s of STOPS) {
      expect(text(s.label), s.id).toBe(true);
      expect(text(s.kicker), s.id).toBe(true);
      expect(s.accent, s.id).toMatch(HEX);
      expect(typeof s.here, s.id).toBe('string');
      expect(point(s.p), s.id).toBe(true);
      expect(point(s.look), s.id).toBe(true);
      expect(Array.isArray(s.via) && s.via.every(point), s.id).toBe(true);
    }
    // (the deck is the one stop that lists the roles, and the one with nothing to say of where you stand)
    expect(STOPS.filter((s) => s.roles).map((s) => s.id)).toEqual(['deck']);
    expect(STOPS.filter((s) => !s.here).map((s) => s.id)).toEqual(['deck']);
    expect(stop('gpu').p).toEqual([36, 1.75, 17.9]);
    expect(stop('ext').via).toEqual([]);
  });

  it('leaves no stop and no role without words', () => {
    for (const s of STOPS) {
      expect(text(s.title), s.id).toBe(true);
      expect(s.stack.length, s.id).toBeGreaterThan(0);
      expect(s.stack.every(text), s.id).toBe(true);
      expect(s.lines.length, s.id).toBeGreaterThan(0);
      expect(s.lines.every(text), s.id).toBe(true);
    }
    for (const r of ROLES) {
      for (const k of ['org', 'role', 'when', 'where']) expect(text(r[k]), `${r.id}.${k}`).toBe(true);
      expect(r.stack.length, r.id).toBeGreaterThan(0);
      expect(r.stack.every(text), r.id).toBe(true);
      expect(r.lines.length, r.id).toBeGreaterThan(0);
      expect(r.lines.every(text), r.id).toBe(true);
    }
  });

  it('has the owner’s name and links from the site’s profile', () => {
    expect(PROFILE.name).toBe(profile.name);
    expect(PROFILE.links.map(([label]) => label)).toEqual(['GitHub', 'LinkedIn', 'tilakpatell.com']);
    expect(PROFILE.links.map(([, href]) => href)).toEqual([profile.github.url, profile.linkedin.url, profile.site]);
  });

  it('states the degree, the languages and its own counts from the data, not from memory', () => {
    const hangar = stop('hangar');
    expect(hangar.stack).toEqual(skills.find((g) => g.id === 'languages').items);
    expect(hangar.lines[0]).toBe(`${profile.name}, ${education.degree} at ${education.school}, graduating ${fmtMonth(education.graduation)}.`);
    // (four bays and five roles, the oldest begun in 2025: true of today’s rows, and counted from them)
    expect(Object.keys(PROJECT_OF)).toHaveLength(4);
    expect(ROLES).toHaveLength(5);
    const since = siteRole(ROLES[0].id).start.slice(0, 4);
    expect(hangar.lines[1]).toBe(`Four project bays open off the promenade behind you. The observation deck at the far end holds the mission log: five roles from ${since} to now.`);
    expect(stop('deck').stack).toEqual([`${since} to present`]);
    expect(stop('deck').lines[0]).toMatch(/^Five roles in order around the arc/);
    expect(stop('ext').stack).toEqual(['Hangar', 'Four project bays', 'Observation deck']);
  });

  it('holds no second copy: none of the site’s words for these projects and roles is typed in data.js', () => {
    const source = readFileSync(new URL('./data.js', import.meta.url), 'utf8');
    const theirs = [
      ...Object.values(PROJECT_OF).map(projectById).flatMap((p) => [...p.bullets, p.summary]),
      ...ROLES.map((r) => siteRole(r.id)).flatMap((r) => [r.company, r.title, r.location, ...r.bullets]),
      profile.name,
      profile.github.url,
      profile.linkedin.url,
      education.degree,
      education.school,
    ];
    for (const words of theirs) expect(source.includes(words), words).toBe(false);
  });
});

describe('the repository’s stars', () => {
  it('are the figure the site’s own line gives, never one typed here', async () => {
    const { STARS, STOPS } = await import('./data');
    const { projectById } = await import('../../../../../../data/projects');
    expect(STARS).toMatch(/^\d+(\.\d+)?K\+$/);
    expect(projectById('awesome-copilot').subtitle).toContain(STARS.slice(0, -1));
    expect(STOPS.find((s) => s.id === 'oss').kicker).toContain(STARS);
  });
});
