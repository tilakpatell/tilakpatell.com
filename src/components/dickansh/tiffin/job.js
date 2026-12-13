// A day's work in the Tiffin House's kitchen, as Papa's games have it, on
// foot: the guests come in from the court and line up at the order
// counter, you take each one's order there once they're stood at it (its
// ticket goes up on the line, the oldest down as the main one while none
// is), and drag another down to read while you cook. The stations are
// yours: each has everything it cooks with out on it, and you make what you
// like there, in the order you like (./stations, each free: nothing asked
// of it, nothing in order). What's on a station goes on cooking while you're
// away, so two or three can be on at once. Taken off, a food goes on the
// tray you carry (four at most); at the plating table it's set down on the
// counter, you drag a ticket into the slot, lay plates, put the food on,
// ladle the sides, and ring the bell: the tray goes out for the slot's
// ticket, each of its asks judged against the plate that suits it best
// (./stations/plating.js matchOrder), and the server carries it to the
// guest's table with a slip of what was on it. They eat, they rate it
// (./day.js rate: how good, how long they waited) and they go; a guest kept
// waiting past their patience walks out. When the last has gone the day is
// added up (endDay): points, tips, a grade, a rank and what it unlocks,
// saved on this device.
//
// createJob(ctx) → { on, start(), quit(), update(dt), act(id, value, how) →
//   bool, station (the open one: { kind, st }, or null), work(kind) (a
//   station's: { kind, st }), hands (the foods you carry), signs() (each
//   station as its sign shows it), peek() → the HUD's view of the day (at a
//   station, its steps: ./stations/guide.js),
//   dismiss(), dispose }
// acts: 'window' (take the order of the guest stood at the counter, not of
//   one still walking up to it), 'main' (value: a ticket's number, or
//   null), 'station:<kind>' (step up to a station), 'plate' (value: a
//   ticket's number, into the plating table's slot), 'leave'
//   (step away; its food stays), and at a station its tools' (id, with the
//   value and how: 'pour-start', 'pour-end', 'drop', 'circle', 'click');
//   'take' puts what's on it on your tray, 'bell' at the plating table
//   sends the tray out, 'scrap' starts the station again (what's on it
//   thrown away; at the plating table the plates come off, their food back
//   on the counter), the way back from a mistake.
// The pass adds on top of a guest's verdict (./pass.js): a streak of guests
// served at four stars or better tips more; a regular served their usual
// tips for being remembered; the day's special pays more points
// (./regulars.js plans who comes in and keeps the book of them).
//
// ctx (./run.js's): { staff, sfx, save: { get, set }, book: { get, set }
//   (the house's book, ./regulars.js), shop: { get } (what the tips bought,
//   ./shop.js: a bigger tray, a bench, a better ladle, a brass bell),
//   slots: { take, free },
//   seats: { take, free }, bring(seat, order) → Promise<group>,
//   clear(seat, group) → Promise, cooks(off), decor(rank), open(kind),
//   close(), toast(text), earn(id) }

import { DISHES, LAST_RANK, RANKS, SIDES, dishesFor, rankOf } from './menu';
import { endDay, planDay, rate } from './day';
import { bonus, streakAfter } from './pass';
import { bookAfter, dressDay, freshBook } from './regulars';
import { EVENTS, eventBonus, eventOf, withEvent } from './events';
import { effectsOf, freshShop } from './shop';
import { JUDGES, STATION_KINDS, createStation, judgeFood } from './stations';
import { bestOf } from './stations/free';
import { guideOf } from './stations/guide';
import { matchOrder } from './stations/plating';
import { RECIPES } from './stations/stove';
import { STATION_NAMES, queueSpot, route } from './plan';
import { nameOf as sealedName } from '../names';

const EAT = 9; // seconds a guest takes over what's brought
const SLIP = 6; // seconds the slip of what went out stays up
export const HANDS = 4; // what your tray holds as it comes (a bigger one is bought: ./shop.js)
export const STREAK_GOAL = 5; // a streak this long at the pass earns `streak`

const nameOf = (id) => DISHES[id]?.name ?? id;

export function createJob(ctx) {
  const { staff } = ctx;
  const book = ctx.book ?? { get: freshBook, set() {} };
  const shop = ctx.shop ?? { get: freshShop };
  let day = null;
  let stations = {}; // kind → the station (./stations), for the day
  let open = null; // the station you're at (its kind), or null
  let main = null; // the main ticket, dragged down off the line
  let slot = null; // the ticket in the plating table's slot
  let hands = []; // the foods on your tray
  let slip = null; // what went out last: { n, name, items: [{ id, dish, score }], at }
  let summary = null;
  let seq = 0;

  const line = () => day.guests.filter((g) => g.phase === 'queue').sort((a, b) => a.queued - b.queued);
  // (a guest in the line walks to their place in it; `at` is the place they've
  // reached, null while they walk, so an order is taken only once they're there)
  const toSpot = (g, i, way) => {
    g.spot = i;
    g.at = null;
    staff.go(g.id, way, { then: 'stand', face: Math.PI / 2 }).then((there) => {
      if (!there || g.phase !== 'queue' || g.spot !== i) return;
      g.at = i;
      // (the counter's bell as they step up to order, heard from the stations too)
      if (i === 0) ctx.sfx.play('bell', { gain: 0.3 });
    });
  };
  // (the first in the line, once they're stood at the counter)
  const atCounter = () => {
    const g = line()[0];
    return g && g.at === 0 ? g : null;
  };
  // (the line shuffles up: each to their place in it)
  const shuffleUp = () =>
    line().forEach((g, i) => {
      if (g.spot !== i) toSpot(g, i, [queueSpot(i)]);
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
    day.streak = 0;
    day.seen.push({ who: g.g.who, dish: g.g.order.items[0]?.dish, stars: 0, walked: true });
    if (g.ticket) drop(g.ticket);
    ctx.toast(`${g.g.name} walked out`);
    ctx.sfx.play('door', { gain: 0.5 });
    leave(g, from);
    shuffleUp();
  };

  // the order taken at the window: a ticket on the line, and the guest to a table
  const takeOrder = () => {
    const g = atCounter();
    if (!g) return false;
    const { order } = g.g;
    const items = order.items.map((it) => ({ dish: it.dish, sides: it.sides ?? DISHES[it.dish]?.sides ?? [], note: it.note ?? null, station: DISHES[it.dish]?.station, cook: null, plate: null }));
    if (order.drink) items.push({ dish: order.drink, sides: [], note: null, station: 'coffee', cook: null, plate: null, drink: true });
    const ticket = { n: (seq += 1), guest: g, items, ready: false, served: false };
    g.ticket = ticket;
    day.tickets.push(ticket);
    mainOn();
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

  // (with no main ticket, the oldest one still to make is down as it: you
  // drag another down to cook from that instead)
  const mainOn = () => {
    if (!main || main.ready) main = day.tickets.find((t) => !t.ready) ?? null;
  };

  // a ticket gone (its guest walked out): off the line, out of the slot
  const drop = (ticket) => {
    day.tickets = day.tickets.filter((t) => t !== ticket);
    if (main === ticket) main = null;
    if (slot === ticket) slot = null;
    mainOn();
  };

  const openStation = (kind) => {
    if (!stations[kind]) return false;
    if (open && open !== kind) closeStation();
    open = kind;
    // (at the plating table, what you carried is set down on its counter)
    if (kind === 'plating' && hands.length) {
      stations.plating.put(hands);
      hands = [];
    }
    ctx.open(kind);
    return true;
  };
  function closeStation() {
    open = null;
    ctx.close();
  }

  // off the station, onto your tray
  const takeOff = () => {
    const st = stations[open];
    if (!st?.canTake) return false;
    if (hands.length >= day.fx.hands) {
      ctx.toast('Your tray’s full: take it to the plating table');
      return false;
    }
    const food = st.take();
    if (!food) return false;
    hands.push(food);
    ctx.sfx.play('ladle', { gain: 0.5 });
    return true;
  };

  // a mistake undone: the station as it was at the day's start, or at the
  // plating table the tray bare again, the food kept on the counter
  const scrap = () => {
    const st = stations[open];
    if (!canScrap(open)) return false;
    if (open === 'plating') st.put(st.clear().filter(Boolean));
    else stations[open] = createStation(open, { open: day.open, seed: (day.seed + (seq + 1) * 7919 + STATION_KINDS.indexOf(open) * 977) >>> 0 });
    ctx.sfx.play('clatter', { gain: 0.4 });
    return true;
  };
  const canScrap = (kind) => {
    const st = stations[kind];
    if (!st) return false;
    return kind === 'plating' ? st.plates.length > 0 : st.phase !== 'empty';
  };

  // the bell: the serving tray out for the slot's ticket, judged
  const ring = () => {
    const plating = stations.plating;
    if (!slot) {
      ctx.toast('Drag a ticket into the slot first');
      return false;
    }
    if (!plating.plates.some((p) => p.food)) {
      ctx.toast('Nothing plated yet');
      return false;
    }
    const plates = plating.takeAll();
    const matched = matchOrder(slot.items, plates, judgeFood, day.fx.ladle);
    for (const m of matched) {
      m.item.cook = m.cook;
      m.item.plate = m.item.drink ? null : m.plated;
      m.item.served = m.plate != null ? plates[m.plate] : null;
    }
    const t = slot;
    slot = null;
    serve(t, plates);
    return true;
  };

  const scoreOf = (i) => Math.round(i.drink ? (i.cook?.total ?? 0) : ((i.cook?.total ?? 0) + (i.plate?.total ?? 0)) / 2);
  const serve = (ticket, plates) => {
    ticket.ready = true;
    const g = ticket.guest;
    if (main === ticket) main = null;
    mainOn();
    // (the slip: what was on the order, and how each came out)
    slip = { n: ticket.n, name: g.g.name, items: ticket.items.map((i) => ({ id: i.dish, dish: nameOf(i.dish), score: scoreOf(i) })), at: day.t };
    ctx.toast(`Order up: ${g.g.name}`);
    ctx.sfx.play('bell', { gain: 0.6 });
    // (what's carried out is what went on the tray)
    const out = plates.filter((p) => p.food?.as);
    const drink = out.find((p) => p.food.kind === 'coffee');
    const order = {
      items: out.filter((p) => p !== drink).map((p) => ({ dish: p.food.as, sides: Object.keys(p.sides).filter((id) => p.sides[id] > 0.04 && SIDES[id]) })),
      drink: drink?.food.as ?? null,
    };
    if (!order.items.length && !order.drink) order.items.push({ dish: ticket.items[0].dish, sides: [] });
    // (still waiting standing up: a table now, if one's free)
    if (g.seat == null) g.seat = ctx.seats.take();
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
    const r = { ...rate({ order: g.g.order, results, waited: g.waited, patience: g.g.patience }) };
    // (what the pass adds: the streak, a regular's usual, the day's special, each made and served)
    const went = (dish) => Boolean(dish) && g.ticket.items.some((i) => i.dish === dish && (i.cook?.total ?? 0) > 0);
    day.streak = streakAfter(day.streak, r);
    day.best = Math.max(day.best, day.streak);
    const usual = went(g.g.order.usual);
    const special = Boolean(g.g.order.special) && went(day.plan.special);
    const b = bonus({ r, streak: day.streak, usual, visits: g.g.visits, special });
    // (the day's event's guest, ./events.js, and the brass bell if it's bought, ./shop.js)
    const e = eventBonus({ r, order: g.g.order });
    const bell = r.stars >= 4 ? day.fx.bellTip : 0;
    r.tip += b.tip + e.tip + bell;
    r.points += b.points + e.points;
    r.marks = [...b.marks, ...e.marks];
    if (b.marks.includes('usual')) day.usuals += 1;
    if (special) day.specials += 1;
    day.rated.push(r);
    day.seen.push({ who: g.g.who, dish: g.g.order.items[0]?.dish, stars: r.stars, walked: false });
    day.points += r.points;
    day.tips += r.tip;
    if (b.marks.includes('usual')) ctx.earn('usual');
    if (day.streak >= STREAK_GOAL) ctx.earn('streak');
    const stars = '★'.repeat(Math.floor(r.stars)) + (r.stars % 1 ? '½' : '');
    const extra = e.marks.includes('inspector') ? 'The inspector’s pleased' : e.marks.includes('party') ? 'A big tip from the party' : b.marks.includes('usual') ? 'Just the usual' : day.streak >= 2 ? `${day.streak} in a row` : r.notes[0];
    ctx.toast(`${g.g.name} ${stars}${r.tip ? ` · ₹${r.tip} tip` : ''}${extra ? ` · ${extra}` : ''}`);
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
    book.set(bookAfter(book.get(), { seen: day.seen, streak: day.best, specials: day.specials }));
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
      best: day.best,
      usuals: day.usuals,
      specials: day.specials,
      special: day.plan.special,
      event: day.plan.event ?? null,
    };
    ctx.sfx.play('till', { gain: 0.7 });
    stopDay();
  };

  const stopDay = () => {
    if (open) closeStation();
    stations = {};
    main = null;
    slot = null;
    slip = null;
    hands = [];
    for (const g of day?.guests ?? []) {
      if (g.plate) ctx.clear(g.seat, g.plate);
      if (g.phase !== 'gone' && g.phase !== 'due') leave(g);
    }
    day = null;
    ctx.cooks(false);
  };

  // what a station's food is most like, as it is now
  const likeOf = (kind) => {
    const st = stations[kind];
    if (!st || st.phase === 'empty' || !JUDGES[kind]) return null;
    return bestOf(kind, st.facts(), JUDGES[kind], day.open).as;
  };
  // what's made or being made, by dish: on a station, on your tray, on the plating table
  const made = () => {
    const n = {};
    const add = (id) => id && (n[id] = (n[id] ?? 0) + 1);
    for (const kind of STATION_KINDS) add(likeOf(kind));
    for (const f of hands) add(f.as);
    for (const f of stations.plating?.counter ?? []) add(f.as);
    for (const p of stations.plating?.plates ?? []) add(p.food?.as);
    return n;
  };
  // the tickets still wanting dishes, the main one first
  const waiting = () => [...(main ? [main] : []), ...day.tickets.filter((t) => t !== main && !t.ready)];
  // the dish a station's steps are for: what's on it, if a ticket wants that there; else the
  // first a ticket wants there (the main one's first); else what's on it
  const guideDish = (kind) => {
    const like = likeOf(kind);
    const wanted = waiting().flatMap((t) => t.items.filter((i) => i.station === kind).map((i) => i.dish));
    return like && wanted.includes(like) ? like : (wanted[0] ?? like);
  };

  const job = {
    get on() {
      return Boolean(day);
    },
    get station() {
      return open ? { kind: open, st: stations[open] } : null;
    },
    work: (kind) => (stations[kind] ? { kind, st: stations[kind] } : null),
    get hands() {
      return hands;
    },
    get summary() {
      return summary;
    },
    start() {
      if (day) return;
      summary = null;
      const save = ctx.save.get();
      const seed = (Date.now() & 0xffffff) ^ 0x9e37;
      // (the shop's bench: everyone waits a little longer)
      const fx = effectsOf(shop.get());
      const dressed = withEvent(dressDay(planDay(save, seed), book.get(), seed), eventOf(save.day), seed);
      const plan = { ...dressed, guests: dressed.guests.map((g) => ({ ...g, patience: Math.round(g.patience * fx.patience) })) };
      const openDishes = dishesFor(rankOf(save.points));
      day = { plan, seed, open: openDishes, t: 0, points: 0, tips: 0, rated: [], tickets: [], fx, streak: 0, best: 0, usuals: 0, specials: 0, seen: [], guests: plan.guests.map((g) => ({ g, id: null, phase: 'due', waited: 0, seat: null, spot: null, at: null, queued: 0, ticket: null, plate: null })) };
      stations = Object.fromEntries(STATION_KINDS.map((kind, i) => [kind, createStation(kind, { open: openDishes, seed: (seed + i * 977) >>> 0 })]));
      hands = [];
      seq = 0;
      ctx.cooks(true);
      ctx.toast(`Day ${plan.day}: ${plan.guests.length} guests${plan.event ? ` · ${EVENTS[plan.event].say}` : plan.special ? ` · Special: ${nameOf(plan.special)}` : ''}`);
    },
    quit() {
      if (!day) return;
      ctx.toast('Apron off. The day isn’t counted');
      stopDay();
    },
    update(dt) {
      if (!day) return;
      day.t += dt;
      // (every station cooks on, open or not)
      for (const st of Object.values(stations)) st.tick(dt);
      for (const g of day.guests) {
        if (g.phase === 'due' && day.t >= g.g.arrive) {
          const id = ctx.slots.take();
          if (!id) continue;
          g.id = id;
          g.phase = 'queue';
          g.queued = day.t;
          const spot = line().length - 1;
          toSpot(g, spot, route('street', `queue:${spot}`) ?? []);
          if (g.g.vip) ctx.toast(`${sealedName('king')} is here. Don’t keep him waiting`);
        }
        if (g.phase === 'queue' || g.phase === 'seated') {
          g.waited += dt;
          if (g.waited > g.g.patience && !g.ticket?.ready) walkOut(g);
        } else if (g.phase === 'eating' && (g.eat -= dt) <= 0) finishEating(g);
      }
      if (day.guests.every((g) => g.phase === 'gone')) finishDay();
    },
    // the HUD's, the keys' and the 3D's acts on the job
    act(id, value, how) {
      if (!day || !id) return false;
      if (id === 'window') return takeOrder() || (ctx.toast(line().length ? `${line()[0].g.name} isn’t at the counter yet` : 'Nobody at the counter'), false);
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
        slot = t;
        return true;
      }
      if (id === 'leave') {
        if (!open) return false;
        closeStation();
        return true;
      }
      if (!open) return false;
      if (id === 'take') return takeOff();
      if (id === 'scrap') return scrap();
      if (id === 'bell') return open === 'plating' && ring();
      const ok = stations[open].act(id, how ?? 'drop', value);
      if (ok && how === 'drop') ctx.sfx.play('chop', { gain: 0.25 });
      return ok;
    },
    dismiss() {
      summary = null;
    },
    // each station as its sign shows it: what it's making and how it's going,
    // or else the dish the tickets want made there next
    signs() {
      if (!day) return {};
      const have = made();
      const want = {};
      for (const t of waiting())
        for (const i of t.items) {
          if (i.station === 'plating' || want[i.station] || i.cook) continue;
          if (have[i.dish] > 0) {
            have[i.dish] -= 1;
            continue;
          }
          want[i.station] = { phase: 'wanted', id: i.dish, dish: nameOf(i.dish), ticket: t.n };
        }
      const out = {};
      for (const kind of STATION_KINDS) {
        const st = stations[kind];
        if (kind === 'plating') {
          const n = st.counter.length + st.plates.length;
          out.plating = n ? { phase: 'working', id: st.counter[0]?.as ?? st.plates[0]?.food?.as ?? null, dish: `${n} waiting`, ticket: slot?.n ?? null } : { phase: 'idle' };
          continue;
        }
        if (st.phase !== 'empty') {
          const as = likeOf(kind);
          out[kind] = { phase: st.phase, id: as, dish: as ? nameOf(as) : '', ticket: null };
        } else out[kind] = want[kind] ?? { phase: 'idle' };
      }
      return out;
    },
    peek() {
      if (!day) return summary ? { summary } : null;
      const asks = (g) => (g ? [...g.g.order.items.map((it) => it.dish), ...(g.g.order.drink ? [g.g.order.drink] : [])] : []);
      const save = ctx.save.get();
      const rank = rankOf(save.points);
      const plating = stations.plating;
      const have = made();
      const at = (i) => {
        if (i.cook) return null;
        if (have[i.dish] > 0) {
          have[i.dish] -= 1;
          return hands.some((f) => f.as === i.dish) ? 'tray' : 'made';
        }
        return null;
      };
      return {
        day: day.plan.day,
        rank: { i: rank, name: RANKS[rank].name, te: RANKS[rank].te },
        clock: day.t,
        points: day.points,
        tips: day.tips,
        line: line().map((g) => g.g.name),
        // (who's stood at the counter to order, once they've got there, and what
        // they want, for the bubble over them: dishes, then the drink)
        counter: atCounter()?.g.name ?? null,
        asks: asks(atCounter()),
        // (a regular at the counter, and their usual once the house knows it)
        usual: atCounter()?.g.order.usual ?? null,
        streak: day.streak,
        special: day.plan.special,
        event: day.plan.event ?? null,
        tray: day.fx.hands,
        left: day.guests.filter((g) => g.phase === 'due').length,
        // (each of the day's guests, in the order they come: due, queue, seated, eating, served or walked)
        guests: day.guests.map((g) => (g.phase === 'gone' ? (g.walked ? 'walked' : 'served') : g.phase)),
        main: main?.n ?? null,
        slot: slot?.n ?? null,
        hands: hands.map((f) => ({ id: f.as, kind: f.kind, name: f.name })),
        tickets: day.tickets.map((t) => ({
          n: t.n,
          name: t.guest.g.name,
          vip: t.guest.g.vip,
          regular: Boolean(t.guest.g.who && !t.guest.g.vip),
          big: Boolean(t.guest.g.order.big),
          inspector: Boolean(t.guest.g.order.inspector),
          wait: Math.min(1, t.guest.waited / t.guest.g.patience),
          ready: t.ready,
          main: main === t,
          items: t.items.map((i) => ({ id: i.dish, at: at(i), usual: i.dish === t.guest.g.order.usual && !i.drink, special: i.dish === day.plan.special && !i.drink, wants: DISHES[i.dish]?.extras ?? [], recipe: RECIPES[i.dish] ?? [], dish: nameOf(i.dish), te: DISHES[i.dish]?.te ?? '', station: i.station, note: i.note, sides: i.sides.map((s) => SIDES[s]?.name ?? s), sideIds: i.sides, drink: Boolean(i.drink) })),
        })),
        // (what went out last, for a few seconds)
        slip: slip && day.t - slip.at < SLIP ? slip : null,
        station: open ? { kind: open, name: STATION_NAMES[open], scrap: canScrap(open), guide: guideOf(open, stations[open].view(), guideDish(open), { slot: slot?.n ?? null }), plating: open === 'plating' ? { slot: slot?.n ?? null, plates: plating.plates.length, counter: plating.counter.length } : null } : null,
      };
    },
    dispose() {
      if (day) stopDay();
    },
  };
  return job;
}
