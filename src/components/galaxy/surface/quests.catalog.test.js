import { expect, it } from 'vitest';
import { LANDABLE, siteOf } from './sites';
import { MISSIONS, missionOf } from './missions';
import { feed, start, stepText } from './quests';

// Exercise each catalog row with world events. An unrecognized step, a
// missing conversation partner, or a required pickup with no physical spot
// must not silently turn an authored objective into an unwinnable one.
function eventsAt(step) {
  switch (step.type) {
    case 'reach': return [{ type: 'at', x: step.at[0], z: step.at[1] }];
    case 'race': return step.gates.map(([x, z]) => ({ type: 'at', x, z, riding: step.ride }));
    case 'talk': return [{ type: 'talk', actor: step.actor }];
    case 'use': return [{ type: 'use', id: step.id }];
    case 'enter': return [{ type: 'enter', zone: step.zone }];
    case 'ride': return [{ type: 'mount', kind: step.kind }];
    case 'collect': return step.spots.map(() => ({ type: 'pickup', item: step.item }));
    case 'shoot': case 'trip': return Array.from({ length: step.n ?? 1 }, () => ({ type: step.type === 'shoot' ? 'kill' : 'trip', tag: step.tag }));
    default: throw new Error(`Unrecognized quest step ${step.type}`);
  }
}
for (const system of LANDABLE) {
  const site = siteOf(system);
  const stories = Object.keys(MISSIONS[system] ?? {}).map(id => missionOf(system, id)).filter(m => m?.quest);
  const quests = [...site.quests, ...stories.map(m => m.quest)];
  for (const quest of quests) {
    it(`${system} · ${quest.id} accepts every authored objective in order`, () => {
      let progress = start(quest), out = [];
      for (const [index, step] of quest.steps.entries()) {
        expect(progress?.step).toBe(index);
        expect(stepText(quest, progress)).toBeTruthy();
        if (step.type === 'talk') {
          expect(site.life.some(a => a.id === step.actor), step.actor).toBe(true);
          expect(feed(progress, quest, { type: 'talk', actor: '__different__' }).progress).toEqual(progress);
        }
        for (const event of eventsAt(step)) {
          ({ progress, out } = feed(progress, quest, event));
          if (progress?.step !== index) break;
        }
      }
      expect(progress).toBeNull();
      expect(out).toContainEqual({ type: 'done' });
    });
  }
}
