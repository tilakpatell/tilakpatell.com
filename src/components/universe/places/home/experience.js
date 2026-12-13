// Experience’s inside: the hall of roles. A case a role against the walls,
// left and right in turn, the oldest by the lobby, and the timeline down the
// floor. Its words are homeWords.js’s, by slot. Pure: the contract is
// contract.js’s, the tools are homePlan.js’s.

export default Object.freeze({
  id: 'experience',
  hall: Object.freeze({ kind: 'gallery', w: 14, d: 32, h: 7 }),
  things({ H, panel, prop, panels, onWall, YAW, propOut }) {
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 'e' : 'w';
      const z = H.z1 - 4.5 - i * 4.6;
      prop('case', 'hall', [side, z], 0, 1.7, [1.3, 1.1], { slot: `role${i}`, h: 1.8 });
      panel(`role${i}`, 'hall', side, z, { y: 3.6, w: 3.6, h: 2, read: false });
      const [x] = onWall(H, side, z, propOut(H) + 0.55);
      panels.push({ id: `hall-role${i}-badge`, style: 'badge', room: 'hall', x, y: 1.45, z, yaw: YAW[side], w: 0.7, h: 0.7, slot: `role${i}` });
    }
    // the timeline down the floor, oldest by the lobby
    panels.push({ id: 'hall-timeline', style: 'floor', room: 'hall', x: 0, y: 0.02, z: (H.z0 + H.z1) / 2, yaw: 0, w: 1.4, h: H.z1 - H.z0 - 3, slot: 'timeline' });
  },
});
