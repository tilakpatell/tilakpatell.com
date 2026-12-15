import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { education, focusAreas, profile, skills } from '../../../../../../data/profile';
import { fmtMonth, fmtRange, roles } from '../../../../../../data/roles';
import { UNIVERSES } from '../../../../universes';
import { WORLDS as CAST_WORLDS } from '../../../homeCast';
import { EDUCATION, FOCUS, PAGES, POSTCARDS, PROFILE, ROLES, SKILLS, WORLDS } from './data';

describe('what the Home station says, each from its record', () => {
  it('the profile: the name, who, what now, the focus, off the clock and the links', () => {
    expect(PROFILE).toMatchObject({ name: profile.name, identity: profile.identity, lead: profile.lead, focus: profile.focus, offClock: profile.offClock });
    expect(PROFILE.links.map((l) => l[1])).toEqual([profile.github.url, profile.linkedin.url, profile.site]);
    // (no address of a mailbox anywhere on the station)
    expect(JSON.stringify(PROFILE)).not.toContain(profile.email);
  });
  it('the school, its place, the degree, the grade, the month and the coursework', () => {
    expect(EDUCATION).toEqual({ school: education.school, where: education.location, degree: education.degree, gpa: `GPA ${education.gpa}`, grad: fmtMonth(education.graduation), coursework: education.coursework });
  });
  it('the three rows of skills and the focus areas', () => {
    expect(SKILLS).toEqual(skills.map((s) => ({ label: s.label, items: s.items })));
    expect(FOCUS).toEqual(focusAreas.map((f) => ({ title: f.title, body: f.body })));
  });
  it('each role, newest first, its company, short title and months', () => {
    expect(ROLES.map((r) => [r.id, r.org, r.shortTitle, r.when])).toEqual(roles.map((r) => [r.id, r.company, r.shortTitle, fmtRange(r)]));
    for (const r of ROLES) expect(r.accent, r.id).toMatch(/^#[0-9a-f]{6}$/);
  });
  it('the six stations and the worlds beyond, as the map has them', () => {
    const core = UNIVERSES.filter((u) => u.kind === 'core');
    expect(PAGES.map((p) => [p.id, p.label, p.line, p.accent])).toEqual(core.map((u) => [u.id, u.label, u.sign[1], u.accent]));
    expect(WORLDS).toEqual(UNIVERSES.filter((u) => u.kind === 'fandom').map((u) => [u.label, u.world, u.accent]));
  });
  it('the six postcards, each from a world the cast knows, its line its face and its words', () => {
    expect(POSTCARDS).toHaveLength(6);
    expect(new Set(POSTCARDS.map((p) => p.world)).size).toBe(6);
    for (const p of POSTCARDS) {
      expect(CAST_WORLDS[p.world], p.id).toBeTruthy();
      expect(p.line.startsWith(`${p.title}: `), p.id).toBe(true);
      expect(p.line.toLowerCase().endsWith(p.text.toLowerCase()), p.id).toBe(true);
    }
  });
  it('types no fact about the work: every word of it is read from the site’s data', () => {
    const source = readFileSync(new URL('./data.js', import.meta.url), 'utf8');
    for (const fact of [profile.lead, profile.focus, education.school, skills[0].items[0], roles[0].company]) expect(source.includes(fact), fact).toBe(false);
  });
});
