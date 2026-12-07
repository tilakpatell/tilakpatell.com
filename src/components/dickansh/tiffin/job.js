// A day's work in the Tiffin House's kitchen, as Papa's games have it: the
// guests come in from the court and line up at the order counter, you take
// each one's order there (its ticket goes up on the rail), drag a ticket
// down to be the main one and cook its dishes, each at its own station
// (./stations: a close-up and the HUD's controls). A station keeps its dish
// when you walk off, and once its hands-on part is done the dish cooks on
// its own for a good while (the final cook: done for a while, then
// burning), so two or three can be on at once. Done, it's dragged to the
// ready tray and waits at the pass; at the plating table you drag its
// ticket into the slot and plate each of its dishes, and the server carries
// it out to the guest's table with a slip of what was on it. They eat, they
// rate it (./day.js rate: how good, how long they waited) and they go; a
// guest kept waiting past their patience walks out. When the last has gone
// the day is added up (endDay): points, tips, a grade, a rank and what it
// unlocks, saved on this device. The rules are ./day.js's and
// ./stations's; this runs them in the house.
//
// createJob(ctx) → { on, start(), quit(), update(dt), act(id, value) → bool,
//   station (the open one's work, or null), work(kind) (a station's work,
//   open or not), peek() → the HUD's view of the day, dispose }
// acts: 'window' (take the order at the counter), 'main' (value: a ticket's
//   number, or null), 'station:<kind>' (step up to a station: its work, or
//   the main ticket's dish for it), 'plate' (value: a ticket's number, into
//   the plating table's slot), 'leave' (step away; its work stays), and the
//   open station's own (./stations/kit.js).
// ctx (./run.js's): { staff, sfx, save: { get, set }, slots: { take, free },
//   seats: { take, free }, bring(seat, order) → Promise<group>,
//   clear(seat, group) → Promise, cooks(off), decor(rank), open(kind, work),
//   close(), toast(text), earn(id) }

import { DISHES, LAST_RANK, RANKS, SIDES, rankOf } from './menu';
import { endDay, planDay, rate } from './day';
import { STATION_KINDS, createStation } from './stations';
import { RECIPES } from './stations/stove';
import { STATION_NAMES, queueSpot, route } from './plan';
import { nameOf as sealedName } from '../names';

const EAT = 9; // seconds a guest takes over what's brought
const SHOWN = 1.6; // seconds a station's result stays up before the close-up goes
const SLIP = 6; // seconds the slip of what went out stays up

const nameOf = (id) => DISHES[id]?.name ?? id;

export function createJob(ctx) {
  const { staff } = ctx;
  let day = null;
  let work = {}; // each station's dish: kind → { kind, ticket, item, st, result, left }
  let open = null; // the station you're at (its kind), or null
  let main = null; // the main ticket, dragged down off the rail
  let slot = null; // the ticket in the plating table's slot
  let slip = null; // what went out last: { n, name, items: [{ id, dish, score }], at }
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
    if (g.ticket) drop(g.ticket);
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

  // a ticket gone (its guest walked out): off the rail, its stations' work thrown away
  const drop = (ticket) => {
    day.tickets = day.tickets.filter((t) => t !== ticket);
    for (const [kind, w] of Object.entries(work)) {
      if (w.ticket !== ticket) continue;
      delete work[kind];
      if (open === kind) closeStation();
    }
    if (main === ticket) main = null;
    if (slot === ticket) slot = null;
  };

  const started = (item) => Object.values(work).some((w) => w.item === item);
  // what the main ticket wants from a station: its first dish for it not yet cooked or on
  const wantFrom = (kind) => main?.items.find((i) => i.station === kind && i.cook == null && !started(i)) ?? null;
  // the slot's ticket's next dish to plate: cooked, at the pass, not plated
  const toPlate = (ticket) => ticket?.items.find((i) => !i.drink && i.cook != null && i.plate == null) ?? null;

  const begin = (kind, ticket, item) => {
    const opts = kind === 'plating' ? { sides: item.sides } : { seed: (day.seed + seq * 31 + item.dish.length) >>> 0 };
    work[kind] = { kind, ticket, item, st: createStation(kind, item.dish, opts), result: null, left: 0 };
    return work[kind];
  };
  const openStation = (kind) => {
    if (open && open !== kind) closeStation();
    // (a station's own dish, left cooking: back to it)
    if (work[kind]) {
      open = kind;
      ctx.open(kind, work[kind]);
      return true;
    }
    if (kind === 'plating') {
      // (the table, its ticket slot empty or its ticket's next dish)
      const item = toPlate(slot);
      if (item) begin('plating', slot, item);
      open = kind;
      ctx.open(kind, work.plating ?? null);
      return true;
    }
    if (!main) {
      ctx.toast('Drag a ticket down to cook from it');
      return false;
    }
    const item = wantFrom(kind);
    if (!item) {
      ctx.toast(`Nothing on ${main.guest.g.name}’s ticket for ${STATION_NAMES[kind]}`);
      return false;
    }
    begin(kind, main, item);
    open = kind;
    ctx.open(kind, work[kind]);
    return true;
  };
  function closeStation() {
    open = null;
    ctx.close();
  }

  // a dish done at its station: cooked (to the pass) or plated
  const finished = (w) => {
    const score = w.st.score();
    if (w.kind === 'plating') w.item.plate = score;
    else w.item.cook = score;
    ctx.sfx.play(w.kind === 'plating' ? 'clatter' : 'ladle', { gain: 0.5 });
    if (w.kind !== 'plating') ctx.toast(`${nameOf(w.item.dish)} to the pass`);
    return score;
  };
  // the plating table's ticket: its next dish, or out it goes once all of it's ready
  const plateNext = () => {
    if (!slot) return;
    const ready = slot.items.every((i) => i.cook != null && (i.plate != null || i.drink));
    if (ready && !slot.ready) {
      const t = slot;
      slot = null;
      serve(t);
      return;
    }
    const item = toPlate(slot);
    if (item && !work.plating) {
      begin('plating', slot, item);
      if (open === 'plating') ctx.open('plating', work.plating);
    }
  };

  const serve = (ticket) => {
    ticket.ready = true;
    const g = ticket.guest;
    if (main === ticket) main = null;
    // (the slip: what was on the order, and how each came out)
    slip = { n: ticket.n, name: g.g.name, items: ticket.items.map((i) => ({ id: i.dish, dish: nameOf(i.dish), score: Math.round(i.drink ? (i.cook?.total ?? 0) : ((i.cook?.total ?? 0) + (i.plate?.total ?? 0)) / 2) })), at: day.t };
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
    if (open) closeStation();
    work = {};
    main = null;
    slot = null;
    slip = null;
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
      return (open && work[open]) || null;
    },
    work: (kind) => work[kind] ?? null,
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
      // every station's own clock, open or not (the final cooks go on while
      // you're away); a dish done held up a moment where you are, then gone
      for (const [kind, w] of Object.entries(work)) {
        if (!w.result) {
          w.st.tick(dt);
          if (!w.st.done) continue;
          w.result = finished(w);
          w.left = open === kind ? SHOWN : 0;
        }
        if ((w.left -= dt) > 0) continue;
        delete work[kind];
        if (open === kind) {
          if (kind === 'plating') {
            plateNext();
            if (!work.plating) ctx.open('plating', null);
          } else closeStation();
        } else if (kind === 'plating') plateNext();
      }
      // (a drink done after its dishes were plated: out it goes)
      if (slot && !work.plating) plateNext();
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
      if (!day) return false;
      if (id === 'window') return takeOrder() || (ctx.toast('Nobody at the counter'), false);
      if (id.startsWith('station:')) return openStation(id.slice(8));
      if (id === 'main') {
        const t = day.tickets.find((x) => x.n === value && !x.ready) ?? null;
        if (value != null && !t) return false;
        main = t;
        return true;
      }
      if (id === 'plate') {
        const t = day.tickets.find((x) => x.n === value && !x.ready);
        if (!t || open !== 'plating') return false;
        if (work.plating && work.plating.ticket !== t) {
          ctx.toast('Finish this plate first');
          return false;
        }
        slot = t;
        if (!toPlate(t) && !t.items.every((i) => i.cook != null)) ctx.toast(`Nothing of ${t.guest.g.name}’s at the pass yet`);
        plateNext();
        return true;
      }
      if (id === 'leave') {
        if (!open) return false;
        closeStation();
        return true;
      }
      const w = open && work[open];
      if (!w || w.result) return false;
      const ok = w.st.act(id, value);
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
      const active = open ? (work[open] ?? null) : null;
      const st = active
        ? {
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
            slot: active.kind === 'plating' ? active.ticket.n : null,
          }
        : // (the plating table with nothing on it: its ticket slot, waiting)
          open === 'plating'
          ? { kind: 'plating', empty: true, name: STATION_NAMES.plating, slot: slot?.n ?? null, steps: [], step: null, controls: null, result: null }
          : null;
      // each station as its sign shows it: the main ticket's dish wanted there,
      // its own dish being made, cooking on its own, done, or burning
      const stations = {};
      for (const kind of STATION_KINDS) {
        const w = work[kind];
        if (w && !w.result) {
          const c = w.st.controls();
          const phase = c.finish ? (c.burning ? 'burning' : c.ready ? 'ready' : 'cooking') : 'working';
          stations[kind] = { phase, id: w.item.dish, dish: nameOf(w.item.dish), ticket: w.ticket.n, value: c.value ?? 0, target: c.target ?? null, finish: Boolean(c.finish), step: w.st.step };
          continue;
        }
        const want = kind === 'plating' ? (day.tickets.find((t) => !t.ready && toPlate(t)) ?? null) : null;
        const item = kind === 'plating' ? (want && toPlate(want)) : wantFrom(kind);
        stations[kind] = item ? { phase: 'wanted', id: item.dish, dish: nameOf(item.dish), ticket: (want ?? main).n } : { phase: 'idle' };
      }
      const at = (i) => (Object.values(work).some((w) => w.item === i && w.kind !== 'plating') ? 'cooking' : i.cook != null && i.plate == null && !i.drink ? 'pass' : null);
      return {
        day: day.plan.day,
        rank: { i: rank, name: RANKS[rank].name, te: RANKS[rank].te },
        clock: day.t,
        points: day.points,
        tips: day.tips,
        line: line().map((g) => g.g.name),
        // (what the guest at the counter wants, for the bubble over them: dishes, then the drink)
        asks: asks(line()[0]),
        left: day.guests.filter((g) => g.phase === 'due').length,
        // (each of the day's guests, in the order they come: due, queue, seated, eating, served or walked)
        guests: day.guests.map((g) => (g.phase === 'gone' ? (g.walked ? 'walked' : 'served') : g.phase)),
        main: main?.n ?? null,
        slot: slot?.n ?? null,
        tickets: day.tickets.map((t) => ({
          n: t.n,
          name: t.guest.g.name,
          vip: t.guest.g.vip,
          wait: Math.min(1, t.guest.waited / t.guest.g.patience),
          ready: t.ready,
          main: main === t,
          open: active?.ticket === t,
          items: t.items.map((i) => ({ id: i.dish, open: active?.item === i, at: at(i), wants: DISHES[i.dish]?.extras ?? [], recipe: RECIPES[i.dish] ?? [], dish: nameOf(i.dish), te: DISHES[i.dish]?.te ?? '', station: i.station, note: i.note, sides: i.sides.map((s) => SIDES[s]?.name ?? s), sideIds: i.sides, cook: i.cook?.total ?? null, plate: i.plate?.total ?? null, drink: Boolean(i.drink) })),
        })),
        stations,
        // (what went out last, for a few seconds)
        slip: slip && day.t - slip.at < SLIP ? slip : null,
        station: st,
      };
    },
    dispose() {
      if (day) stopDay();
    },
  };
  return job;
}
