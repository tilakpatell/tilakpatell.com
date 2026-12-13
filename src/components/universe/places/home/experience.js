// Experience’s inside: the hall of roles. A case a role against the walls,
// left and right in turn, the oldest by the lobby, and the timeline down the
// floor. Its words are homeWords.js’s, by slot. Pure: the contract is
// contract.js’s, the tools are homePlan.js’s. Lit as a museum is (lane F3,
// places/homeLights.js says the rows’ shape): the hall dark, a warm spot from
// the roof on each role’s case, the timeline’s glow along the floor.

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
  // ── its light (lane F3): the last properties here, the hall of roles’ own lane’s to make its own ──
  lights({ H, things, glow }) {
    const rows = [];
    // a warm spot on each case, from a track under the roof a third of the way in from its wall
    for (const c of things.props.filter((p) => p.piece === 'case' && p.room === 'hall')) {
      const out = Math.sign(c.x) || 1;
      rows.push({ kind: 'spot', room: 'hall', at: [c.x - out * 2.6, H.h - 0.55, c.z], to: [c.x, 1.25, c.z], colour: '#ffd2a0', strength: 260, reach: 13, angle: 0.34, soft: 0.7, cone: 0.9 });
    }
    // the timeline’s glow, a strip either side of it down the floor
    const line = things.panels.find((p) => p.id === 'hall-timeline');
    if (line) for (const side of [-1, 1]) rows.push({ kind: 'strip', room: 'hall', from: [line.x + side * (line.w / 2 + 0.14), line.z - line.h / 2], to: [line.x + side * (line.w / 2 + 0.14), line.z + line.h / 2], colour: glow, strength: 3.5, reach: 6, spill: 1.1 });
    return rows;
  },
  grade: Object.freeze({
    rooms: Object.freeze({ hall: Object.freeze({ key: 0.22, fill: 0.14, ambient: 0.07, ambientColour: '#b9a48c', haze: 0.7, hazeColour: '#ffe0b8', strips: 0.02, reflections: 0.16 }) }),
    reflect: Object.freeze({ walls: '#0b0907', deck: '#080706', strips: '#ffd9a8' }),
  }),
});
