// Riding together, each step: your place and what you're doing sent to the
// room, the others drawn (./riders.js), and the page told who rides with
// you and who hails you. The rules are ./riders.rules.js's; this keeps what
// they need from one step to the next, so the module only calls it.
//
//   createCompany({ riders, tell }) → {
//     step(room, here, speed, dt): room, the page's link (towns/travellers.js) or null offline;
//       here, line.js's { stage, local }
//     hail() → whether a hail went up (H: not with no one in the stage, nor again within HAIL.again)
//     cheer(): a deed done, for whoever is there to see }
//
// Events to the page (through `tell`): 'hail' { to } as yours goes up (to: how
// many are in the stage), 'hailed' { name } as someone's reaches you,
// 'company' { text } as who rides with you changes ('' for no one).

import { CHEER, HAIL, companyLine, companyOf, hailsOf, stepOf } from './riders.rules';

export function createCompany({ riders, tell }) {
  let t = 0; // their clock
  let mine = null; // the emote you're in: { id, at }
  let heard = new Map();
  let line = '';
  let there = 0; // riders in the stage, as the last step had them
  return {
    step(room, here, speed, dt) {
      t += dt;
      const list = room?.list() ?? [];
      there = list.length;
      room?.pose(...stepOf(here, speed, { emote: mine, t }));
      riders.update(list, here.local, t, dt);
      const hails = hailsOf(list, here.local, heard);
      heard = hails.heard;
      for (const name of hails.said) tell('hailed', { name });
      const now = companyLine(companyOf(list, here.local));
      if (now !== line) {
        line = now;
        tell('company', { text: line });
      }
    },
    hail() {
      if (!there || (mine?.id === HAIL.id && t - mine.at < HAIL.again)) return false;
      mine = { id: HAIL.id, at: t };
      tell('hail', { to: there });
      return true;
    },
    cheer() {
      if (there) mine = { id: CHEER.id, at: t };
    },
  };
}
