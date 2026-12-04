// The lessons (the design’s §4.7): each a small game whose rules are a
// file under rules/ with a bot that wins it, drawn here where it is held:
// the flying lesson on the lawn (play/lessons/flying.js), and the classes
// the rooms’ lane gives a place to (Charms, Potions, Herbology, Buckbeak,
// the duelling club, the boggart: play/lessons/*.js). One lesson runs at a
// time; while it runs it has the E key and says what to do next on the
// HUD’s objective line, its teacher’s words in the kit’s Bubble.
//
//   LESSONS → { [id]: { name, quest, where, load } }: `quest` the design’s
//     number, `where` the place or room it belongs to (rules/places.js,
//     rooms/index.js), `load` the lesson’s module
//   createLessons(ctx) → { start(id, at, world?), stop(), step(dt, input, pad, world)
//     → whether it has the keys, act(down), active, state(), dispose() }
//   ctx: { rt, scene, camera, house, houseName, wand, broom, walker, floorAt,
//     tell, said, cards, figure } (`figure(name, { height })`: a person of the
//     cast to stand there, the rooms’ lane’s cast/figures.js; null draws
//     nobody, and the lines are still said where they would stand)
//   `at`: { p: [x, y, z], yaw } where the lesson is held (the walk’s yaw:
//     the way you face as you stand at its start)
//   `world` (start’s third): what is the room’s rather than the grounds’ when a
//     lesson is held in a classroom: { walker, floorAt, room } (the room’s walk, its
//     floor in the world’s frame, its id); the lesson is told `room` (its
//     furniture is the room’s then, not the stand-ins), and it is stopped when
//     that room is left (`room` on the lessons: the classroom it is in, or null)
//
// What it tells the page and the term (`tell(type, data)`): 'objective' {
// id, text } for the objective line (text null when it ends), 'toast' {
// text }, and when one is done 'lesson' { type: 'lesson', id, quest, done:
// true } and 'points'
// { type: 'points', house, delta, why: id } for what it is worth (a melted
// cauldron or a burnt feather, a negative delta with its why).

export const LESSONS = {
  flying: { name: 'The flying lesson', quest: 2, where: 'lawn', load: () => import('./lessons/flying.js') },
  charms: { name: 'Charms: the feather', quest: 3, where: 'charms', load: () => import('./lessons/charms.js') },
  potions: { name: 'Potions: a Cure for Boils', quest: 4, where: 'potions', load: () => import('./lessons/potions.js') },
  herbology: { name: 'Herbology: the Mandrakes', quest: 5, where: 'greenhouses', load: () => import('./lessons/herbology.js') },
  buckbeak: { name: 'Buckbeak', quest: 6, where: 'paddock', load: () => import('./lessons/buckbeak.js') },
  duel: { name: 'The duelling club', quest: 8, where: 'defence', load: () => import('./lessons/duel.js') },
  boggart: { name: 'The boggart', quest: 9, where: 'defence', load: () => import('./lessons/boggart.js') },
  // (Lane F’s: the boggart again, as a dementor, to learn Expecto Patronum on before the shore)
  patronus: { name: 'The Patronus', quest: 11, where: 'defence', load: () => import('./lessons/patronus.js') },
  // (the staff’s, part three: taught only in their classrooms)
  transfiguration: { name: 'Transfiguration: matchstick to needle', quest: null, where: 'transfiguration', load: () => import('./lessons/transfiguration.js') },
  divination: { name: 'Divination: the tea leaves', quest: null, where: 'divination', load: () => import('./lessons/divination.js') },
};

export function createLessons(ctx) {
  let active = null; // { id, lesson (the module’s instance), room }
  let loading = 0;
  const tell = ctx.tell ?? (() => {});

  // the lesson’s own events go out as the page’s and the term’s
  const out = {
    ...ctx,
    objective: (text, action = false) => tell('objective', { id: active?.id ?? null, text, action: Boolean(text && action) }),
    toast: (text) => text && tell('toast', { text }),
    points: (delta, why) => delta && tell('points', { type: 'points', house: ctx.houseName, delta, why }),
    done(extra = {}) {
      const id = active?.id;
      if (!id) return;
      tell('lesson', { type: 'lesson', id, quest: LESSONS[id].quest, done: true, ...extra });
    },
  };

  function stop() {
    if (!active) return;
    active.lesson.dispose?.();
    active = null;
    ctx.said?.clear?.();
    tell('objective', { id: null, text: null });
  }

  async function start(id, at, world = null) {
    const row = LESSONS[id];
    if (!row) throw new Error(`lessons: no lesson '${id}'`);
    stop();
    const mine = ++loading;
    const mod = await row.load();
    if (mine !== loading) return null;
    // (in a classroom: the room’s walk and floor in place of the grounds’, and the room said)
    const here = world ? { ...out, walker: world.walker ?? out.walker, floorAt: world.floorAt ?? out.floorAt, room: world.room ?? null } : out;
    const lesson = (mod.default ?? mod).create(here, at);
    active = { id, lesson, room: world?.room ?? null };
    return lesson;
  }

  return {
    start,
    stop,
    step(dt, input, pad, world = {}) {
      if (!active) return false;
      const r = active.lesson.step(dt, input, pad, world);
      if (active?.lesson.over) {
        const ended = active.lesson;
        active = null;
        ended.dispose?.();
        tell('objective', { id: null, text: null });
      }
      return Boolean(r);
    },
    act(down = true) {
      return active ? Boolean(active.lesson.act?.(down)) : false;
    },
    // a choice made on the page (the boggart's jokes)
    pick(n) {
      active?.lesson.pick?.(n);
    },
    // whether the lesson has your body (Buckbeak's ride): the walk waits
    get holds() {
      return Boolean(active?.lesson.holds);
    },
    // the check's bot: the lesson's own hands, a step at a time
    bot(...args) {
      return active?.lesson.bot?.(...args);
    },
    get active() {
      return active?.id ?? null;
    },
    // the classroom the lesson is held in, or null (on the grounds)
    get room() {
      return active?.room ?? null;
    },
    state: () => (active ? { id: active.id, ...(active.lesson.state?.() ?? {}) } : null),
    dispose: stop,
  };
}
