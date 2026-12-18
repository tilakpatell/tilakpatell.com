# Astra's ground: what the kinds' own ground still lacks

`cover.js`'s `COVER_KINDS` gives an ice, a dry and an airless world layers and rules of their own (2026-12-16). Left:

- **Seen on a graphics chip.** Every frame so far is software GL at 960 x 540, where a pixel on the ground is four times a 4K screen's: the crystals' glint (`coverShade`, drawn where a facet is a pixel or more) and the bare ice's shine have not been seen at the size they are made for.
- **Blue ice is a lake's.** `ice_bare` is ambientCG's Ice 003, black lake ice with white cracks, tinted to the world's own ice; a glacier's blue ice (scalloped, bubbled, sun-cupped) wants its own scan.
- **The blocks.** The near patch's stones (`trBlock`) are heights in the ground with an ice layer on them: rounded, low, the same on every kind. Real blocks, seated and shadowed, are the ground and cover lane's (`rocks.js`), which should take its stone from the kind's rock layer (`COVER_KINDS[kind].layers`, the layer `as: 'rock'`).
- **Sastrugi follow no wind.** Their direction is the world's seed, not Astra's wind at the spot (`climateAt`); the snow and weather lane's blowing snow should run along them.
- **Dry and airless worlds** have their layers and rules but no relief of their own in the near patch (mud curls, desert pavement's lag, regolith's craterlets), and their fields read height and drift alone: a basin floor wants the far ground's own playa.
- **The parallax's reach.** The displaced surface and its own shade stop where a pixel covers 16 mm of ground (4 to 15 m at 4K); from standing height the middle distance has the scans' normals and no displacement.
- **4K layers**: the left entry on compressed tiers.
