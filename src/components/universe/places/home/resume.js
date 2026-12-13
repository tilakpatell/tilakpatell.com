// Résumé’s inside: the archive. Its cabinets in the corners, the résumé on
// a lectern and its four sections on the walls. Its words are
// homeWords.js’s, by slot. Pure: the contract is contract.js’s, the tools
// are homePlan.js’s.

export default Object.freeze({
  id: 'resume',
  hall: Object.freeze({ kind: 'archive', w: 16, d: 20, h: 7 }),
  things({ H, panel, prop }) {
    for (const side of ['w', 'e']) for (const z of [H.z0 + 3.4, H.z1 - 3.4]) prop('cabinet', 'hall', [side, z], 0, 2.2, [2.1, 0.6], { h: 2.2 });
    prop('lectern', 'hall', [0, H.z1 - 6], 0, 1.3, [0.8, 0.7], { free: true, h: 1.3, slot: 'lectern' });
    panel('roles', 'hall', 'w', (H.z0 + H.z1) / 2, { y: 3, w: 4.6, h: 3.2, style: 'paper' });
    panel('work', 'hall', 'e', (H.z0 + H.z1) / 2, { y: 3, w: 4.6, h: 3.2, style: 'paper' });
    panel('school', 'hall', 'n', -5.6, { y: 3, w: 3.8, h: 2.6, style: 'paper' });
    panel('skills', 'hall', 'n', 5.6, { y: 3, w: 3.8, h: 2.6, style: 'paper' });
  },
});
