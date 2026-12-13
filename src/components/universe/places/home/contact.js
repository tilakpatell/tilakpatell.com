// Contact’s inside: the comms room. Its east and west walls are windows to
// space (insideKit.js’s SPACE_KINDS), the console and the dish stand in it,
// and a panel a channel hangs north and south. Its words are homeWords.js’s,
// by slot. Pure: the contract is contract.js’s, the tools are homePlan.js’s.

export default Object.freeze({
  id: 'contact',
  hall: Object.freeze({ kind: 'comms', w: 16, d: 16, h: 7 }),
  things({ H, panel, prop }) {
    prop('console', 'hall', [0, H.z0 + 7], 0, 2.6, [2.6, 1.2], { free: true, h: 1.4, slot: 'console' });
    prop('dish', 'hall', [-5.4, (H.z0 + H.z1) / 2], -Math.PI / 2 + 0.3, 3.2, [2.3, 2.2], { free: true, h: 3.2 });
    panel('email', 'hall', 'n', 5.6, { w: 3.6, h: 2.2 });
    panel('github', 'hall', 'n', -5.6, { w: 3.6, h: 2.2 });
    panel('linkedin', 'hall', 's', -5.6, { w: 3.6, h: 2.2 });
    panel('site', 'hall', 's', 5.6, { w: 3.6, h: 2.2 });
  },
});
