// Home’s inside: the atrium. The portrait, what I work on now, off the
// clock, Northeastern and the three rows of skills round a hologram over
// the holotable. Its words are homeWords.js’s, by slot. Pure: the contract
// is contract.js’s (what a station may say of itself), the tools are
// homePlan.js’s (panel, prop, onWall).

export default Object.freeze({
  id: 'home',
  hall: Object.freeze({ kind: 'atrium', w: 24, d: 16, h: 9 }),
  things({ H, panel, prop, panels }) {
    panel('portrait', 'hall', 'w', H.z0 + 10.5, { y: 3.4, w: 3.4, h: 4.6, style: 'portrait' });
    prop('shelf', 'hall', ['w', H.z0 + 3.6], 0, 2.4, [2.4, 1.1], { h: 3.3 });
    panel('about', 'hall', 'n', -7.6, { w: 5.2, h: 2.6 });
    panel('clock', 'hall', 'n', 7.6, { w: 5.2, h: 2.6 });
    panel('skill0', 'hall', 'e', H.z0 + 3.5, { w: 3.6, h: 2.8 });
    panel('skill1', 'hall', 'e', H.z0 + 8, { w: 3.6, h: 2.8 });
    panel('skill2', 'hall', 'e', H.z0 + 12.5, { w: 3.6, h: 2.8 });
    panel('study', 'hall', 's', -7.6, { w: 5.2, h: 2.6 });
    panel('focus', 'hall', 's', 7.6, { w: 5.2, h: 2.6 });
    const t = prop('holotable', 'hall', [-4.6, H.z0 + 7.2], 0, 2.4, [2.4, 2.4], { free: true, h: 1.2, slot: 'portrait' });
    panels.push({ id: 'hall-holo', style: 'holo', room: 'hall', x: t.x, y: 2.5, z: t.z, yaw: 0, w: 3.2, h: 1.4, slot: 'holo' });
    prop('sofa', 'hall', [-4.6, H.z0 + 11.4], Math.PI, 3.2, [3.2, 1.6], { free: true, h: 1 });
  },
});
