// A day's work in the Tiffin House's kitchen, as Papa's games have it: the
// guests come in from the court and line up at the order window, you take
// each one's order at the window (its ticket goes up on the rail), cook
// every dish at its own station (./stations: a close-up and the HUD's
// controls), plate it at the plating table, and the server carries it out
// to the guest's table. They eat, they rate it (./day.js rate: how good,
// how long they waited) and they go; a guest kept waiting past their
// patience walks out. When the last has gone the day is added up (endDay):
// points, tips, a grade, a rank and what it unlocks, saved on this device.
// The rules are ./day.js's and ./stations's; this runs them in the house.
//
// createJob(ctx) → { on, start(), quit(), update(dt), act(id) → bool,
//   station (the open one, or null), peek() → the HUD's view of the day,
//   dispose }
// ctx (./run.js's): { staff, sfx, save: { get, set }, slots: { take, free },
//   seats: { take, free }, bring(seat, order) → Promise<group>,
//   clear(seat, group) → Promise, cooks(off), decor(rank), open(kind),
//   close(), toast(text), earn(id) }

import { DISHES, LAST_RANK, RANKS, SIDES, rankOf } from './menu';
import { endDay, planDay, rate } from './day';
import { createStation } from './stations';
import { RECIPES } from './stations/stove';
import { STATION_NAMES, queueSpot, route } from './plan';
import { nameOf as sealedName } from '../names';

const EAT = 9; // seconds a guest takes over what's brought
const SHOWN = 1.6; // seconds a station's result stays up before the close-up goes

const nameOf = (id) => DISHES[id]?.name ?? id;

export function createJob(ctx) {
  const { staff } = ctx;
  let day = null;
  let active = null; // the station open: { kind, ticket, item, st, result, left }
  let summary = null;
  let seq = 0;

  const line = () => day.guests.filter((g) => g.phase === 'queue').sort((a, b) => a.queued - b.queued);
  // (the line shuffles up: each to their place in it)
  const shuffleUp = () =>
    line().forEach((g, i) => {
      if (g.spot === i) return;
      g.spot = i;
      staff.go(g.id, [queueSpot(i)], { then: 'stand', face: Math.PI / 2 });
    });

  const whereIs = (g) => (g.seat != null ? `seat:${g.seat}` : g.spot != null ? `queue:${g.spot}` : 'cash');
  const leave = (g, from = whereIs(g)) => {
    g.phase = 'gone';
    if (g.seat != null) ctx.seats.free(g.seat);
    const way = route(from, 'street');
    staff.go(g.id, way ?? [], { kind: 'walk' }).then(() => {
      staff.hide(g.id);
      ctx.slots.free(g.id);
    });
  };

  const walkOut = (g) => {
    const from = whereIs(g);
    g.walked = true;
    day.rated.push(rate({ order: g.g.order, walked: true }));
    if (g.ticket) day.tickets = day.tickets.filter((t) => t !== g.ticket);
    if (active?.ticket === g.ticket && g.ticket) closeStation();
    ctx.toast(`${g.g.name} walked out`);
    ctx.sfx.play('door', { gain: 0.5 });
    leave(g, from);
    shuffleUp();
  };

  // the order taken at the window: a ticket on the rail, and the guest to a table
  const takeOrder = () => {
    const g = line()[0];
    if (!g) return false;
    const { order } = g.g;
    const items = order.items.map((it) => ({ dish: it.dish, sides: it.sides ?? DISHES[it.dish]?.sides ?? [], note: it.note ?? null, station: DISHES[it.dish]?.station, cook: null, plate: null }));
    if (order.drink) items.push({ dish: order.drink, sides: [], note: null, station: 'coffee', cook: null, plate: null, drink: true });
    const ticket = { n: (seq += 1), guest: g, items, ready: false, served: false };
    g.ticket = ticket;
    day.tickets.push(ticket);
    ctx.sfx.play('bell', { gain: 0.45 });
    const from = `queue:${g.spot ?? 0}`;
    g.seat = ctx.seats.take();
    g.phase = 'seated';
    g.spot = null;
    if (g.seat == null) {
      // (no table free: they wait standing by the cash counter)
      staff.go(g.id, route(from, 'cash') ?? [], { then: 'stand' });
    } else {
      const seat = g.seat;
      staff.go(g.id, route(from, `seat:${seat}`) ?? []).then((there) => there && g.phase === 'seated' && staff.place(g.id, { sit: ctx.seatAt(seat), kind: 'sit' }));
    }
    shuffleUp();
    return true;
  };

  // what's to be done at a station next: the oldest ticket's first dish for it
  const workFor = (kind) => {
    for (const ticket of day.tickets) {
      if (ticket.served) continue;
      for (const item of ticket.items) {
        if (kind === 'plating' ? item.cook && !item.plate && !item.drink : item.station === kind && !item.cook) return { ticket, item };
      }
    }
    return null;
  };

  const openStation = (kind) => {
    const work = workFor(kind);
    if (!work) {
      ctx.toast(kind === 'plating' ? 'Nothing to plate yet' : `Nothing for ${STATION_NAMES[kind]} yet`);
      return false;
    }
    const { item } = work;
    const opts = kind === 'plating' ? { sides: item.sides } : { seed: (day.seed + seq * 31 + item.dish.length) >>> 0 };
    active = { kind, ...work, st: createStation(kind, item.dish, opts), result: null, left: 0 };
    ctx.open(kind, active);
    return true;
  };
  function closeStation() {
    active = null;
    ctx.close();
  }

  const serve = (ticket) => {
    ticket.ready = true;
    const g = ticket.guest;
    ctx.toast(`Order up: ${g.g.name}`);
    ctx.sfx.play('bell', { gain: 0.6 });
    const order = { items: ticket.items.filter((i) => !i.drink).map((i) => ({ dish: i.dish, sides: i.sides })), drink: ticket.items.find((i) => i.drink)?.dish ?? null };
    const at = g.seat;
    // (still waiting standing up: a table now, if one's free)
    if (at == null) g.seat = ctx.seats.take();
    ctx.bring(g.seat, order).then((plate) => {
      if (!day || g.phase === 'gone') return ctx.clear(g.seat, plate);
      ticket.served = true;
      g.served = true;
      g.phase = 'eating';
      g.plate = plate;
      g.eat = EAT;
      if (g.seat != null) staff.place(g.id, { sit: ctx.seatAt(g.seat), kind: 'eat' });
    });
  };

  // a guest done eating: their verdict, and off they go
  const finishEating = (g) => {
    const results = g.ticket.items.flatMap((i) => (i.drink ? [i.cook] : [i.cook, i.plate]));
    const r = rate({ order: g.g.order, results, waited: g.waited, patience: g.g.patience });
    day.rated.push(r);
    day.points += r.points;
    day.tips += r.tip;
    const stars = '★'.repeat(Math.floor(r.stars)) + (r.stars % 1 ? '½' : '');
    ctx.toast(`${g.g.name} ${stars}${r.tip ? ` · ₹${r.tip} tip` : ''}${r.notes[0] ? ` · ${r.notes[0]}` : ''}`);
    ctx.sfx.play(r.tip ? 'till' : 'clatter', { gain: 0.5 });
    day.tickets = day.tickets.filter((t) => t !== g.ticket);
    ctx.clear(g.seat, g.plate);
    g.plate = null;
    leave(g);
  };

  const finishDay = () => {
    const before = ctx.save.get();
    const end = endDay(before, day.rated);
    ctx.save.set(end.save);
    ctx.decor(end.rank);
    ctx.earn('cook');
    if (end.grade === 'S' || end.grade === 'A') ctx.earn('dosa');
    // (climbed to, not started as)
    if (end.rankUp && end.rank >= LAST_RANK) ctx.earn('owner');
    summary = {
      day: day.plan.day,
      grade: end.grade,
      ...end.summary,
      rank: end.rank,
      rankName: RANKS[end.rank].name,
      rankUp: end.rankUp,
      unlocked: { dishes: end.unlocked.dishes.map(nameOf), ids: end.unlocked.dishes, decor: end.unlocked.decor },
      total: end.save.points,
      next: RANKS[end.rank + 1] ? RANKS[end.rank + 1].points : null,
    };
    ctx.sfx.play('till', { gain: 0.7 });
    stopDay();
  };

  const stopDay = () => {
    if (active) closeStation();
    for (const g of day?.guests ?? []) {
      if (g.plate) ctx.clear(g.seat, g.plate);
      if (g.phase !== 'gone' && g.phase !== 'due') leave(g);
    }
    day = null;
    ctx.cooks(false);
  };

  const job = {
    get on() {
      return Boolean(day);
    },
    get station() {
      return active;
    },
    get summary() {
      return summary;
    },
    start() {
      if (day) return;
      summary = null;
      const save = ctx.save.get();
      const seed = (Date.now() & 0xffffff) ^ 0x9e37;
      const plan = planDay(save, seed);
      day = { plan, seed, t: 0, points: 0, tips: 0, rated: [], tickets: [], guests: plan.guests.map((g) => ({ g, id: null, phase: 'due', waited: 0, seat: null, spot: null, queued: 0, ticket: null, plate: null })) };
      seq = 0;
      ctx.cooks(true);
      ctx.toast(`Day ${plan.day}: ${plan.guests.length} guests`);
    },
    quit() {
      if (!day) return;
      ctx.toast('Apron off. The day isn’t counted');
      stopDay();
    },
    update(dt) {
      if (!day) return;
      day.t += dt;
      // the station's own clock, and its result held up a moment
      if (active) {
        if (!active.result) {
          active.st.tick(dt);
          if (active.st.done) {
            const score = active.st.score();
            active.result = score;
            active.left = SHOWN;
            if (active.kind === 'plating') active.item.plate = score;
            else active.item.cook = score;
            ctx.sfx.play(active.kind === 'plating' ? 'clatter' : 'ladle', { gain: 0.5 });
          }
        } else if ((active.left -= dt) <= 0) {
          const { ticket } = active;
          closeStation();
          if (ticket.items.every((i) => i.cook && (i.plate || i.drink)) && !ticket.ready) serve(ticket);
        }
      }
      for (const g of day.guests) {
        if (g.phase === 'due' && day.t >= g.g.arrive) {
          const id = ctx.slots.take();
          if (!id) continue;
          g.id = id;
          g.phase = 'queue';
          g.queued = day.t;
          g.spot = line().length - 1;
          staff.go(id, route('street', `queue:${g.spot}`) ?? [], { then: 'stand', face: Math.PI / 2 });
          if (g.g.vip) ctx.toast(`${sealedName('king')} is here. Don’t keep him waiting`);
        }
        if (g.phase === 'queue' || g.phase === 'seated') {
          g.waited += dt;
          if (g.waited > g.g.patience && !g.ticket?.ready) walkOut(g);
        } else if (g.phase === 'eating' && (g.eat -= dt) <= 0) finishEating(g);
      }
      if (day.guests.every((g) => g.phase === 'gone')) finishDay();
    },
    // the HUD's and the keys' acts on the job
    act(id, value) {
      if (id === 'window') return day ? takeOrder() || (ctx.toast('Nobody at the window'), false) : false;
      if (id.startsWith('station:')) return day ? openStation(id.slice(8)) : false;
      if (!active || active.result) return false;
      if (id === 'leave') {
        closeStation();
        return true;
      }
      const ok = active.st.act(id, value);
      if (ok && (id === 'tap' || id === 'cut')) ctx.sfx.play('chop', { gain: id === 'cut' ? 0.45 : 0.25 });
      return ok;
    },
    dismiss() {
      summary = null;
    },
    peek() {
      if (!day) return summary ? { summary } : null;
      const asks = (g) => (g ? [...g.g.order.items.map((it) => it.dish), ...(g.g.order.drink ? [g.g.order.drink] : [])] : []);
      const save = ctx.save.get();
      const rank = rankOf(save.points);
      const st = active && {
        kind: active.kind,
        id: active.item.dish,
        ticket: active.ticket.n,
        recipe: active.kind === 'stove' ? (RECIPES[active.item.dish] ?? []) : [],
        wants: active.kind === 'tawa' ? (DISHES[active.item.dish]?.extras ?? []) : [],
        name: STATION_NAMES[active.kind],
        dish: nameOf(active.item.dish),
        te: DISHES[active.item.dish]?.te ?? '',
        guest: active.ticket.guest.g.name,
        note: active.item.note,
        sides: active.kind === 'plating' ? active.item.sides.map((s) => SIDES[s]?.name ?? s) : [],
        steps: active.st.steps,
        step: active.st.step,
        controls: active.st.controls(),
        result: active.result && { total: active.result.total, notes: active.result.notes, parts: active.result.parts ?? {} },
      };
      return {
        day: day.plan.day,
        rank: { i: rank, name: RANKS[rank].name, te: RANKS[rank].te },
        clock: day.t,
        points: day.points,
        tips: day.tips,
        line: line().map((g) => g.g.name),
        // (what the guest at the head of the line wants, for the bubble over them: dishes, then the drink)
        asks: asks(line()[0]),
        left: day.guests.filter((g) => g.phase === 'due').length,
        // (each of the day's guests, in the order they come: due, queue, seated, eating, served or walked)
        guests: day.guests.map((g) => (g.phase === 'gone' ? (g.walked ? 'walked' : 'served') : g.phase)),
        tickets: day.tickets.map((t) => ({
          n: t.n,
          name: t.guest.g.name,
          vip: t.guest.g.vip,
          wait: Math.min(1, t.guest.waited / t.guest.g.patience),
          ready: t.ready,
          open: active?.ticket === t,
          items: t.items.map((i) => ({ id: i.dish, open: active?.item === i, wants: DISHES[i.dish]?.extras ?? [], recipe: RECIPES[i.dish] ?? [], dish: nameOf(i.dish), te: DISHES[i.dish]?.te ?? '', station: i.station, note: i.note, sides: i.sides.map((s) => SIDES[s]?.name ?? s), sideIds: i.sides, cook: i.cook?.total ?? null, plate: i.plate?.total ?? null, drink: Boolean(i.drink) })),
        })),
        station: st,
      };
    },
    dispose() {
      if (day) stopDay();
    },
  };
  return job;
}
