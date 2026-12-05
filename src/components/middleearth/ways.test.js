import { describe, expect, it } from 'vitest';
import { CHAPTERS } from './chapters';
import { HIDDEN } from './hidden';
import { PAGES } from './redbook/pages';
import { sOf } from './road/line';
import { STAGES } from './road/stages/index';
import { RIDE, RIDE_HERE, SEEN, WAYS, firstSight, playLabel, way, waysProgress, whereLabel } from './ways';

describe('the ways through Middle-earth', () => {
  it('are three, each with its own verb, name and address', () => {
    expect(WAYS.map((w) => w.id)).toEqual(['book', 'road', 'chapters']);
    expect(WAYS.map((w) => w.verb)).toEqual(['Read', 'Ride', 'Play']);
    expect(WAYS.map((w) => w.to)).toEqual(['/middle-earth', '/middle-earth/road', '/middle-earth/map']);
    expect(new Set(WAYS.map((w) => w.name)).size).toBe(3);
    expect(way('road').go).toBe(RIDE);
    expect(way('nowhere')).toBeNull();
  });
  it('count what is there, so a new page, stage or chapter keeps the words true', () => {
    expect(way('book').line).toContain(`${PAGES.length} pages`);
    expect(way('road').line).toContain(`${STAGES.length} stages`);
    expect(way('chapters').line).toContain(`${CHAPTERS.length} places`);
  });
  it('never name a place off the road', () => {
    for (const w of WAYS) for (const h of HIDDEN) expect(w.line).not.toContain(h.name);
  });
  it('the Road is ridden and a chapter played, in every label', () => {
    expect(RIDE_HERE).toBe('Ride the Road from here');
    expect(playLabel('bree')).toBe('Play Bree');
    expect(playLabel('shire')).toBe('Play The Shire');
    expect(playLabel('orthanc')).toBe('Play Orthanc');
    expect(playLabel('nowhere')).toBeNull();
    expect(playLabel(undefined)).toBeNull();
  });
  it('a chapter says which it is of how many, a hidden place that it is off the road', () => {
    expect(whereLabel('shire')).toBe(`Chapter 1 of ${CHAPTERS.length}`);
    expect(whereLabel('minas-tirith')).toBe(`Chapter ${CHAPTERS.length} of ${CHAPTERS.length}`);
    expect(whereLabel('edoras')).toBe('Off the road');
    expect(whereLabel('nowhere')).toBeNull();
  });
});

describe('how far the visitor has gone', () => {
  it('a first visit has nothing in any of them', () => {
    expect(waysProgress()).toEqual({ book: 'Nothing found under the Ring yet', road: 'Not ridden yet', chapters: 'No seals won yet' });
  });
  it('counts what the book has found, from the runtime’s save or a bare one', () => {
    const keep = { met: [], found: ['bag-end', 'bree', 'not-a-page'], toys: [] };
    expect(waysProgress({ keep }).book).toBe(`2 of ${PAGES.length} found under the Ring`);
    expect(waysProgress({ keep: { v: 1, data: keep } }).book).toBe(`2 of ${PAGES.length} found under the Ring`);
    expect(waysProgress({ keep: 'nonsense' }).book).toBe('Nothing found under the Ring yet');
  });
  it('says where a ride left off, and when it is done', () => {
    const s = sOf(STAGES, 'moria', 10);
    expect(waysProgress({ road: { v: 1, data: { s, walked: 0.1 } } }).road).toBe('Ridden as far as Moria');
    expect(waysProgress({ road: { s: 0.001 } }).road).toBe('Not ridden yet');
    expect(waysProgress({ road: { v: 1, data: { s: 1, ridden: true } } }).road).toBe('Ridden to the Havens');
  });
  it('counts the seals, and the chapters won whole', () => {
    const total = CHAPTERS.reduce((a, c) => a + c.seals.length, 0);
    expect(waysProgress({ unlocked: ['mushrooms', 'unrelated'] }).chapters).toBe(`1 of ${total} seals won`);
    expect(waysProgress({ unlocked: [...CHAPTERS[0].seals, 'pints'] }).chapters).toBe(`${CHAPTERS[0].seals.length + 1} of ${total} seals won, 1 of ${CHAPTERS.length} chapters whole`);
  });
});

describe('the guide on a first visit', () => {
  it('is shown once, and never again from the same browser', () => {
    const kept = {};
    const store = { get: (k, d) => kept[k] ?? d, set: (k, v) => (kept[k] = v) };
    expect(firstSight(store)).toBe(true);
    expect(kept[SEEN]).toBeTruthy();
    expect(firstSight(store)).toBe(false);
  });
});
