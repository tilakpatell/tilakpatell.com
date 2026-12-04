// Lessons in their classrooms (the staff’s design, part three), the world
// module’s side of it kept here so module.js stays its size: a lesson begun
// by a classroom’s door (rooms/staff/lessonDoor.js, through the room host’s
// `lesson` hook) is held on the room’s own walk and floor where the room sets
// it out; while it runs in that room it has E first, and E let go, before the
// room’s doors; leaving the room, or being outside, ends it.
//
//   createClassLessons({ lessons, rooms, origin, keys }) → {
//     start(id, at) → the lesson (the host’s hook; at: { p: [x, y, z] in the world, yaw }),
//     before(input, pressed) → the pressed() the room is stepped with (E kept back from its doors while a lesson took it),
//     after(dt, input, touch): the lesson stepped, once the room has,
//     room(dt, input, touch, pressed, camera): a frame in a room, the lesson’s and the room’s (before, the room’s
//       step, or only its life while the lesson has your body, then after),
//     outside(): on the grounds, a classroom’s lesson is over }
//   origin: where a room stands that gives none of its own (rooms/origin.js); keys: the act key’s codes

export function createClassLessons({ lessons, rooms, origin, keys = [] }) {
  const held = new Set(); // (E’s codes held last step: a lesson hears it let go)
  let running = false;
  return {
    start(id, at) {
      const r = rooms.room;
      if (!r || !rooms.walker) return null;
      const o = Array.isArray(r.origin) ? r.origin : origin;
      rooms.walker.place([at.p[0], at.p[2]], at.yaw);
      return lessons.start(id, at, { walker: rooms.walker, floorAt: (x, z) => o[1] + (r.floorAt?.(x - o[0], z - o[2]) ?? 0), room: rooms.id });
    },
    before(input, pressed) {
      if (lessons.active && lessons.room !== rooms.id) lessons.stop();
      running = Boolean(lessons.active);
      const took = running && pressed('act') && lessons.act(true);
      if (running && keys.some((c) => input?.pressed && !input.keys?.has?.(c) && held.has(c))) lessons.act(false);
      held.clear();
      for (const c of keys) if (input?.keys?.has?.(c)) held.add(c);
      return took ? (name) => name !== 'act' && pressed(name) : pressed;
    },
    after(dt, input, touch) {
      if (running) lessons.step(dt, input, { x: touch.x, y: touch.y }, { room: rooms.id });
    },
    room(dt, input, touch, pressed, camera) {
      const roomPressed = this.before(input, pressed);
      if (lessons.holds) rooms.room.step?.(dt, { camera, input, at: null, hold: () => {} });
      else rooms.step(dt, input, touch, roomPressed);
      this.after(dt, input, touch);
    },
    outside() {
      if (lessons.room) lessons.stop();
    },
  };
}
