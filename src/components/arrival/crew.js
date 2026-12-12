// The same bodies, wardrobes and animation rigs as the crew walking on a
// planet. Their map models are in METRE units; this page stage uses metres.
import { Group } from 'three';
import { crewCast, loadCrewFigure as loadParty, PARTY } from '../universe/shared/cast';
import { METRE } from '../universe/shared/foot';
import { packUrls } from '../../lib/three/walrus';

const sat = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => x * x * (3 - 2 * x);

export async function openParty({ kind, looks }) {
  const specs = PARTY[kind];
  if (!specs) throw new Error('Unrecognised flight crew');
  const bodies = specs.flatMap(({ src }) => (src.meshy ? [src.meshy] : []));
  const cast = bodies.length ? crewCast() : null;
  const members = [];
  function dispose() {
    for (const { root, figure } of members) {
      root.removeFromParent();
      figure.dispose?.();
    }
    cast?.dispose();
  }
  try {
    await cast?.load(null, bodies);
    // A short walk needs the game's locomotion clips. The full combat and
    // emote packs are fetched by the playable world when it needs them.
    const results = await Promise.allSettled(
      specs.map((spec) => loadParty(spec.rig === 'walrus' ? { ...spec, packs: packUrls(null, { extras: false }) } : spec, cast, looks)),
    );
    for (const result of results) {
      const figure = result.status === 'fulfilled' ? result.value : null;
      if (!figure?.model) continue;
      const root = new Group();
      root.scale.setScalar(1 / METRE);
      root.add(figure.model);
      members.push({ root, figure });
    }
    if (members.length !== specs.length) throw new Error('Crew could not board the arrival');
  } catch (error) {
    dispose();
    throw error;
  }
  let previous = null;
  return {
    dispose,
    step(group, seconds, { rampHeight, rampLength }) {
      const dt = previous == null ? 0 : Math.max(0, Math.min(0.12, seconds - previous));
      previous = seconds;
      members.forEach(({ root, figure }, index) => {
        if (root.parent !== group) group.add(root);
        const t = seconds - index * 1.05,
          duration = index ? 4.8 : 5.4;
        root.visible = t >= 0;
        if (!root.visible) return;
        const pace = (rampLength + (index ? 2.1 : 3.15)) / (duration - 0.46);
        const speed = pace * sat(t / 0.36) * sat((duration - t) / 0.56);
        let distance;
        if (t < 0.36) distance = (pace * t * t) / 0.72;
        else if (t < duration - 0.56) distance = pace * (t - 0.18);
        else {
          const tail = Math.min(0.56, Math.max(0, t - duration + 0.56));
          distance = pace * (duration - 0.74 + tail - (tail * tail) / 1.12);
        }
        const past = sat(Math.max(0, distance - rampLength) / 2);
        const side = index ? -1 : 1;
        root.position.set(side * (0.11 + 0.94 * ease(past)), rampHeight * Math.max(0, 1 - distance / rampLength), distance);
        root.rotation.y = side * (0.62 * Math.sin(Math.PI * past) + 0.22 * ease(sat((t - duration + 0.3) / 0.5)));
        figure.update?.(dt, sat(speed / 1.53), { speed: speed * METRE, side: 0, turn: 0, air: 0 });
      });
    },
  };
}
