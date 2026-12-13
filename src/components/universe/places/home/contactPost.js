// The post room’s outbox (Contact’s things to do: “send word”): between the
// sheet a visitor sends from (contactSheets.jsx’s Send, where the link opens
// at their press) and the scene that launches the capsule up the tube
// (contactScene.js). The tube head you pressed E at is picked, so the sheet
// opens on its channel; each word sent waits here until the scene, stepped
// again once the sheet is shut, takes it and sends a probe up that tube.
// Nothing is sent anywhere by the site: the link is the visitor’s to use.
//
//   createOutbox() → { pick(channel), picked() → channel | null, send(channel), take() → [channel] }
//   outbox: the one the sheet and the scene share

const KEEP = 6; // unsent words kept at most (the newest)

export function createOutbox() {
  let at = null;
  let queue = [];
  return {
    pick(channel) {
      at = channel ?? null;
    },
    picked: () => at,
    send(channel) {
      queue = [...queue, channel].slice(-KEEP);
    },
    take() {
      const out = queue;
      queue = [];
      return out;
    },
  };
}

export const outbox = createOutbox();
