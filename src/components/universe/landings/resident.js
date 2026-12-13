// A resident decides whether to speak. A challenge ends the conversation
// for a while. Time apart restores it. Friendly encounters use the same
// bounded personal memory as Galaxy surface actors.
import { createDisposition } from '../../../lib/ai/disposition';
import { seedOf } from './landings';

const figures = /^(figure|hero|hobbit|gandalf|mario|optimus|megatron|astronaut|mytholog|snake[2]?|guest[2]?|gearperson[2]?|plutonian[2]?|villager[23]?)$/;
const names = { widow: 'Black Widow', ironman: 'Iron Man', gearperson: 'Gearperson' };

export function landingResident(world, thing, memory) {
  if (!thing.say && !figures.test(thing.kind)) return null;
  const kind = (thing.opts?.who ?? thing.opts?.meshy ?? thing.kind).replace(/\d+$/, '');
  const name = thing.say?.name ?? names[kind] ?? (kind[0].toUpperCase() + kind.slice(1));
  const id = `landing:${world}:${name}:${thing.at.join(',')}`;
  const feeling = createDisposition({ seed: seedOf(id), saved: memory?.read(id) });
  let last = null;
  let quietUntil = -Infinity;
  const welcomes = (time) => time >= quietUntil;
  return {
    id, name, welcomes,
    choose(action, time) {
      if (last !== null) feeling.step(Math.max(0, time - last));
      last = time;
      if (action === 'challenge') {
        quietUntil = time + 30;
        return { text: `${name} turns away.` };
      }
      if (!welcomes(time)) return { text: action === 'talk' ? `${name} declines to talk.` : `${name} keeps their distance.` };
      if (action === 'talk') return thing.say ? { say: thing.say } : { text: `${name} listens quietly.` };
      if (action !== 'greet') return null;
      if (feeling.notice({ kind: 'greet' })) {
        memory?.write(id, feeling.save());
        memory?.flush();
      }
      return { text: feeling.view({ history: false }).mood === 'familiar' ? `${name} recognizes you and waves.` : `${name} acknowledges your greeting.` };
    },
  };
}
