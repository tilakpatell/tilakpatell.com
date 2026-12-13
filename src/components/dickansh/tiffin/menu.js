// The Tiffin House's menu: what it serves, what each dish comes with, and the
// ranks a cook climbs to unlock it. Data and a few lookups only, with no
// drawing in them: the menu card, the stations and the day (./day.js) all read it.
//
// DISHES: id → { id, name, te (its Telugu name), price (₹), kind ('tiffin',
//   'meal' or 'drink'), station (where it is made: 'tawa', 'steamer',
//   'fryer', 'stove' or 'coffee'), serve (what it goes out on: 'plate',
//   'leaf' or 'tumbler'), sides (the side ids it comes with), rank (the
//   rank that unlocks it), secs (how long the house's own cooks take over
//   it while you're a guest), count? (pieces on the plate), extras? (the
//   toppings or fillings it takes at the tawa, each wanted), optional? (the
//   toppings it may take or not, either is right), fold? (how the tawa folds
//   it; an uttapam is not folded) }.
// SIDES: id → { id, name, te, colour (for the katori, a hex number) }.
// TOPPINGS: the tawa's shelf, id → { id, name, te, colour, fill? (a filling,
//   spread inside the fold rather than over the top) }.
// RANKS: eight, from Helper to Owner: { name, te, points (the least points
//   for it), dishes (the ids it unlocks), decor (the hall's decor it unlocks) }.
// DECOR: id → { id, name }.
// rankOf(points) → the rank's index; unlockedAt(rank) → { dishes, decor },
//   everything open at that rank; newAt(rank) → what that rank itself adds;
//   dishesFor(rank) → the dish ids open at it; billOf(order) → ₹.

export const DISHES = {
  // ── the tawa ──
  plain_dosa: { name: 'Plain dosa', te: 'సాదా దోశ', price: 60, kind: 'tiffin', station: 'tawa', serve: 'plate', sides: ['coconut_chutney', 'sambar'], rank: 0, secs: 40, extras: [], optional: ['ghee'], fold: 'roll' },
  masala_dosa: {
    name: 'Masala dosa',
    te: 'మసాలా దోశ',
    price: 80,
    kind: 'tiffin',
    station: 'tawa',
    serve: 'plate',
    sides: ['coconut_chutney', 'sambar'],
    rank: 0,
    secs: 50,
    extras: ['masala'],
    optional: ['ghee'],
    fold: 'half',
  },
  ghee_karam_dosa: {
    name: 'Ghee karam dosa',
    te: 'నెయ్యి కారం దోశ',
    price: 90,
    kind: 'tiffin',
    station: 'tawa',
    serve: 'plate',
    sides: ['palli_chutney', 'coconut_chutney'],
    rank: 1,
    secs: 45,
    extras: ['ghee', 'karam'],
    fold: 'roll',
  },
  podi_dosa: { name: 'Podi dosa', te: 'పొడి దోశ', price: 80, kind: 'tiffin', station: 'tawa', serve: 'plate', sides: ['coconut_chutney', 'sambar'], rank: 1, secs: 45, extras: ['ghee', 'podi'], fold: 'triangle' },
  pesarattu: { name: 'Pesarattu', te: 'పెసరట్టు', price: 80, kind: 'tiffin', station: 'tawa', serve: 'plate', sides: ['allam_chutney', 'coconut_chutney'], rank: 2, secs: 50, extras: ['onion', 'chilli'], fold: 'half' },
  onion_uttapam: {
    name: 'Onion uttapam',
    te: 'ఉల్లి ఊతప్పం',
    price: 90,
    kind: 'tiffin',
    station: 'tawa',
    serve: 'plate',
    sides: ['tomato_chutney', 'sambar'],
    rank: 2,
    secs: 55,
    extras: ['onion', 'chilli', 'coriander'],
    fold: null,
  },
  mla_pesarattu: {
    name: 'MLA pesarattu',
    te: 'ఎమ్మెల్యే పెసరట్టు',
    price: 120,
    kind: 'tiffin',
    station: 'tawa',
    serve: 'plate',
    sides: ['allam_chutney', 'coconut_chutney'],
    rank: 3,
    secs: 60,
    extras: ['upma', 'onion', 'chilli'],
    optional: ['ghee'],
    fold: 'half',
  },
  onion_rava_dosa: {
    name: 'Onion rava dosa',
    te: 'ఉల్లి రవ్వ దోశ',
    price: 100,
    kind: 'tiffin',
    station: 'tawa',
    serve: 'plate',
    sides: ['coconut_chutney', 'sambar'],
    rank: 4,
    secs: 55,
    extras: ['onion', 'chilli'],
    optional: ['ghee'],
    fold: 'triangle',
  },
  // ── the steamer ──
  idli: { name: 'Idli', te: 'ఇడ్లీ', price: 50, kind: 'tiffin', station: 'steamer', serve: 'plate', sides: ['coconut_chutney', 'sambar', 'podi_ghee'], rank: 0, secs: 25, count: 2 },
  // ── the fryer ──
  medu_vada: { name: 'Medu vada', te: 'మినప గారెలు', price: 60, kind: 'tiffin', station: 'fryer', serve: 'plate', sides: ['coconut_chutney', 'sambar'], rank: 0, secs: 35, count: 2 },
  punugulu: { name: 'Punugulu', te: 'పునుగులు', price: 50, kind: 'tiffin', station: 'fryer', serve: 'plate', sides: ['palli_chutney'], rank: 1, secs: 30, count: 6 },
  mirchi_bajji: { name: 'Mirchi bajji', te: 'మిర్చి బజ్జీ', price: 50, kind: 'tiffin', station: 'fryer', serve: 'plate', sides: ['tomato_chutney'], rank: 3, secs: 35, count: 2 },
  poori: { name: 'Poori', te: 'పూరీ', price: 70, kind: 'tiffin', station: 'fryer', serve: 'plate', sides: ['aloo_curry'], rank: 4, secs: 35, count: 2 },
  // ── the stove ──
  upma: { name: 'Upma', te: 'ఉప్మా', price: 50, kind: 'tiffin', station: 'stove', serve: 'plate', sides: ['coconut_chutney', 'allam_chutney'], rank: 2, secs: 30 },
  pongal: { name: 'Pongal', te: 'పొంగలి', price: 70, kind: 'tiffin', station: 'stove', serve: 'plate', sides: ['coconut_chutney', 'sambar'], rank: 3, secs: 35 },
  andhra_meals: { name: 'Andhra meals', te: 'ఆంధ్రా భోజనం', price: 180, kind: 'meal', station: 'stove', serve: 'leaf', sides: ['pappu', 'sambar', 'rasam', 'gongura', 'avakaya', 'curd', 'appadam'], rank: 5, secs: 70 },
  curd_rice: { name: 'Curd rice', te: 'పెరుగన్నం', price: 80, kind: 'meal', station: 'stove', serve: 'plate', sides: ['avakaya'], rank: 5, secs: 30 },
  biryani: { name: 'Hyderabadi chicken biryani', te: 'హైదరాబాదీ బిర్యానీ', price: 280, kind: 'meal', station: 'stove', serve: 'plate', sides: ['salan', 'raita'], rank: 6, secs: 45 },
  // the curries and rice of an Andhra and Telangana home, each with its rice (pulihora is its own)
  tomato_pappu: { name: 'Tomato pappu', te: 'టమాటా పప్పు', price: 110, kind: 'meal', station: 'stove', serve: 'plate', sides: ['avakaya', 'appadam'], rank: 2, secs: 45 },
  pulihora: { name: 'Pulihora', te: 'పులిహోర', price: 90, kind: 'meal', station: 'stove', serve: 'plate', sides: ['appadam'], rank: 3, secs: 35 },
  bendakaya_fry: { name: 'Bendakaya fry', te: 'బెండకాయ వేపుడు', price: 120, kind: 'meal', station: 'stove', serve: 'plate', sides: ['rasam'], rank: 3, secs: 40 },
  gutti_vankaya: { name: 'Gutti vankaya kura', te: 'గుత్తి వంకాయ కూర', price: 160, kind: 'meal', station: 'stove', serve: 'plate', sides: ['pappu', 'curd'], rank: 4, secs: 55 },
  kodi_kura: { name: 'Andhra kodi kura', te: 'ఆంధ్రా కోడి కూర', price: 240, kind: 'meal', station: 'stove', serve: 'plate', sides: ['rasam'], rank: 5, secs: 55 },
  chepala_pulusu: { name: 'Chepala pulusu', te: 'చేపల పులుసు', price: 260, kind: 'meal', station: 'stove', serve: 'plate', sides: ['appadam'], rank: 5, secs: 55 },
  gongura_mutton: { name: 'Gongura mutton', te: 'గోంగూర మటన్', price: 320, kind: 'meal', station: 'stove', serve: 'plate', sides: ['curd'], rank: 6, secs: 65 },
  royyala_iguru: { name: 'Royyala iguru', te: 'రొయ్యల ఇగురు', price: 300, kind: 'meal', station: 'stove', serve: 'plate', sides: ['rasam'], rank: 6, secs: 45 },
  // ── the coffee counter ──
  filter_coffee: { name: 'Filter coffee', te: 'ఫిల్టర్ కాఫీ', price: 40, kind: 'drink', station: 'coffee', serve: 'tumbler', sides: [], rank: 0, secs: 20 },
  irani_chai: { name: 'Irani chai', te: 'ఇరానీ చాయ్', price: 40, kind: 'drink', station: 'coffee', serve: 'tumbler', sides: [], rank: 4, secs: 20 },
};
for (const [id, dish] of Object.entries(DISHES)) dish.id = id;

export const SIDES = {
  coconut_chutney: { name: 'Coconut chutney', te: 'కొబ్బరి చట్నీ', colour: 0xf4f1e4 },
  palli_chutney: { name: 'Peanut chutney', te: 'పల్లీ చట్నీ', colour: 0xc9a36a },
  tomato_chutney: { name: 'Tomato chutney', te: 'టమాటా చట్నీ', colour: 0xc8321e },
  allam_chutney: { name: 'Ginger chutney', te: 'అల్లం చట్నీ', colour: 0xa8662a },
  gongura: { name: 'Gongura', te: 'గోంగూర', colour: 0x2f4a1e },
  avakaya: { name: 'Avakaya', te: 'ఆవకాయ', colour: 0xa9280f },
  sambar: { name: 'Sambar', te: 'సాంబార్', colour: 0xd9781c },
  rasam: { name: 'Rasam', te: 'రసం', colour: 0xb8401c },
  podi_ghee: { name: 'Podi and ghee', te: 'పొడి నెయ్యి', colour: 0x93522a },
  curd: { name: 'Curd', te: 'పెరుగు', colour: 0xfbf8ef },
  appadam: { name: 'Appadam', te: 'అప్పడం', colour: 0xf2dc9a },
  aloo_curry: { name: 'Potato curry', te: 'ఆలూ కూర', colour: 0xe8b23a },
  salan: { name: 'Mirchi ka salan', te: 'మిర్చి సాలన్', colour: 0x7a4a1c },
  raita: { name: 'Raita', te: 'రైతా', colour: 0xeef0e0 },
  pappu: { name: 'Pappu', te: 'పప్పు', colour: 0xf0c23a },
};
for (const [id, side] of Object.entries(SIDES)) side.id = id;

// the tawa's shelf: every dosa's toppings, and a cheese the house never uses
export const TOPPINGS = {
  ghee: { name: 'Ghee', te: 'నెయ్యి', colour: 0xffe08a },
  karam: { name: 'Karam', te: 'కారం', colour: 0xc7261a },
  podi: { name: 'Podi', te: 'పొడి', colour: 0x93522a },
  onion: { name: 'Onion', te: 'ఉల్లిపాయ', colour: 0xc98ab8 },
  chilli: { name: 'Green chilli and ginger', te: 'పచ్చిమిర్చి అల్లం', colour: 0x6fae3c },
  coriander: { name: 'Coriander', te: 'కొత్తిమీర', colour: 0x3f8f2a },
  masala: { name: 'Potato masala', te: 'మసాలా', colour: 0xf2c12e, fill: true },
  upma: { name: 'Upma', te: 'ఉప్మా', colour: 0xefe2b2, fill: true },
  cheese: { name: 'Cheese', te: 'చీజ్', colour: 0xffd84d },
};
for (const [id, t] of Object.entries(TOPPINGS)) t.id = id;

export const DECOR = {
  torans: { name: 'Mango-leaf torans' },
  brass_lamp: { name: 'A brass lamp' },
  film_posters: { name: 'Film posters' },
  neon_sign: { name: 'A neon sign' },
  marigolds: { name: 'Marigold strings' },
  big_board: { name: 'A bigger board' },
  tv: { name: 'A television for the cricket' },
  chandelier: { name: 'A chandelier' },
};
for (const [id, d] of Object.entries(DECOR)) d.id = id;

// a day of a handful of guests earns about 150 to 600 points, so the first
// rank comes after a day and the last after a dozen or so
export const RANKS = [
  { name: 'Helper', te: 'సహాయకుడు', points: 0, dishes: ['plain_dosa', 'masala_dosa', 'idli', 'medu_vada', 'filter_coffee'], decor: [] },
  { name: 'Server', te: 'సర్వర్', points: 150, dishes: ['ghee_karam_dosa', 'podi_dosa', 'punugulu'], decor: ['torans'] },
  { name: 'Tawa hand', te: 'పెనం మనిషి', points: 400, dishes: ['pesarattu', 'upma', 'onion_uttapam', 'tomato_pappu'], decor: ['brass_lamp'] },
  { name: 'Fry master', te: 'వేపుడు మాస్టర్', points: 800, dishes: ['mla_pesarattu', 'mirchi_bajji', 'pongal', 'pulihora', 'bendakaya_fry'], decor: ['film_posters'] },
  { name: 'Head cook', te: 'ప్రధాన వంటవాడు', points: 1300, dishes: ['poori', 'onion_rava_dosa', 'irani_chai', 'gutti_vankaya'], decor: ['neon_sign'] },
  { name: 'Kitchen boss', te: 'వంటింటి బాస్', points: 1900, dishes: ['andhra_meals', 'curd_rice', 'kodi_kura', 'chepala_pulusu'], decor: ['marigolds'] },
  { name: 'Biryani ustad', te: 'బిర్యానీ ఉస్తాద్', points: 2700, dishes: ['biryani', 'gongura_mutton', 'royyala_iguru'], decor: ['big_board', 'tv'] },
  { name: 'Owner', te: 'యజమాని', points: 3600, dishes: [], decor: ['chandelier'] },
];

export const LAST_RANK = RANKS.length - 1;

export function rankOf(points) {
  let rank = 0;
  RANKS.forEach((r, i) => {
    if (points >= r.points) rank = i;
  });
  return rank;
}

const atMost = (rank) => RANKS.slice(0, Math.max(0, Math.min(LAST_RANK, Math.floor(rank) || 0)) + 1);

// everything open at a rank, its own and every rank's below it
export function unlockedAt(rank) {
  const open = atMost(rank);
  return { dishes: open.flatMap((r) => r.dishes), decor: open.flatMap((r) => r.decor) };
}

export const newAt = (rank) => {
  const r = RANKS[rank];
  return r ? { dishes: [...r.dishes], decor: [...r.decor] } : { dishes: [], decor: [] };
};

export const dishesFor = (rank) => unlockedAt(rank).dishes;

// what an order costs: { items: [{ dish }], drink }
export function billOf(order) {
  const ids = [...(order?.items ?? []).map((i) => i.dish), ...(order?.drink ? [order.drink] : [])];
  return ids.reduce((sum, id) => sum + (DISHES[id]?.price ?? 0), 0);
}
