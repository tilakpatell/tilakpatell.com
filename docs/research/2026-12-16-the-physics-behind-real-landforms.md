# The physics behind real landforms: constants for a baked world

For the baked-geology lane (the bake DESIGN on #3001, comment 7774534663), and for the owner's “tectonic plates and volcanoes … real mountains”. The question: which physical laws make the forms in [the targets](2026-12-16-real-planets-as-targets.md), and which constants put a made-up world in Earth's range. Values are from the literature as cited; a value marked ≈ is to be checked against its paper before a test is pinned to it. Methods (solvers, libraries) are in [terrain with a cause](2026-12-16-terrain-with-cause.md) and not repeated.

## 1. Landscape evolution: the equation and its constants

`∂h/∂t = U − K A^m S^n + κ ∇²h` (+ deposition), solved by Braun and Willett's implicit scheme (2013).

| symbol | what | Earth's range | a bake's choice, and why |
| --- | --- | --- | --- |
| U | rock uplift | 0.01 to 0.1 mm/yr in cratons; 1 mm/yr in the Alps; 5 to 10 mm/yr in the Himalaya and Taiwan; Southern Alps up to 10 mm/yr (Burbank and Anderson 2011 ≈) | from the plates: `U ≈ v_c · tan(wedge)`, a few mm/yr at a closing boundary of 2 to 10 cm/yr, falling to 0 over 100 to 300 km behind it |
| m/n = θ | concavity | 0.35 to 0.65, a global reference of 0.45 (Kirby and Whipple 2012; Whipple and Tucker 1999) | **θ = 0.45**; this is the slope of log S against log A, the bake's first test |
| n | slope exponent | 0.5 to 4, often above 1 where incision has a threshold (Harel, Mudd and Attal 2016 ≈) | **n = 1**: linear and unconditionally stable in the implicit solver; n > 1 needs a Newton step a node |
| K | erodibility | 10⁻⁷ to 10⁻⁴ m^(1−2m)/yr with m = 0.5 (Stock and Montgomery 1999): weak sediment at the top, hard crystalline rock at the bottom | 10⁻⁵ as a default; vary it by a lithology field (×0.1 for a hard bed, ×10 for weak), which makes benches, gorges and knickpoints (Cordonnier et al. 2018) |
| κ | hillslope diffusivity | 0.001 to 0.01 m²/yr, ≈0.004 typical (Fernandes and Dietrich 1997; Roering et al. 1999) | below a 1 km texel the diffusion term is nearly inert; keep it for the ridge rounding at 4 km and finer |
| S_c | the critical (threshold) gradient | ≈1.25 (51°) for soil-mantled slopes (Roering 1999); bedrock ranges' hillslopes settle at 30 to 35° (Burbank et al. 1996; Montgomery and Brandon 2002) | a talus clamp at **35° at a 30 to 90 m baseline**; at a 1 to 4 km texel, a clamp of 20 to 25° (the target note: p99 at 1 km is 36° in the Himalaya, 40° in the Alps) |
| timescale | | ranges reach steady state in 1 to 10 Myr (Whipple 2001) | integrate to steady state on the coarse grid (U = K A^m S^n everywhere), then on finer levels; the DESIGN's 200 steps should be checked by the S–A line being straight |

**Steady state gives the steepness directly.** With n = 1, `S = (U/K)^(1/n) · A^−θ`, so the steepness index `k_sn = (U/K)` sets how steep a range's rivers are. Earth's `k_sn` (θ_ref 0.45): 20 to 100 m^0.9 in quiet land, 200 to 600 in the Himalaya and Taiwan (Wobus et al. 2006). Choose U/K for each belt from this, then check.

**Relief at steady state.** A range's height follows from the same law: for a mountain front of half-width W, the trunk river's relief is about `∫ (U/K)^(1/n) A(x)^−θ dx`, with Hack's law for A(x), so `S ∝ x^−0.75`. For U = 5 mm/yr, K = 10⁻⁵ and channels from 1 km to 100 km, that is about 10 km [my arithmetic]: too high, so a Himalayan K is nearer 2 to 3 × 10⁻⁵, or n is above 1. The point for the bake: with n = 1 relief is linear in U/K, so U/K is chosen per belt from the `k_sn` targets, never left at one global value.

## 2. Plates: what each boundary makes

| boundary | uplift | forms, with sizes | time |
| --- | --- | --- | --- |
| continent–continent | 5 to 10 mm/yr at the front, a plateau behind | a fold-and-thrust belt 100 to 300 km wide; a plateau of 4 to 5 km over 500 to 1,000 km (Tibet); the foreland basin sagging 3 to 5 km under the load (flexure, rigidity D ≈ 10²³ to 10²⁵ N·m, flexural wavelength 100 to 400 km) | rises for 10 to 50 Myr |
| ocean–continent | 1 to 5 mm/yr | a trench 6 to 8 km deep; a forearc 100 to 200 km; an arc of stratovolcanoes 100 to 300 km from the trench, 50 to 70 km apart; a back-arc plateau (the Altiplano, 3.8 km) | the arc moves inland as the slab flattens |
| ocean–ocean | | an island arc: volcanoes on a ridge 1 to 3 km above the floor, a trench of 8 to 11 km (the Marianas) | |
| divergent, ocean | none; thermal subsidence | a ridge 2.5 km deep, `depth ≈ 2,500 + 350 √t` m to ≈70 Myr, then flattening at 5 to 6 km (Parsons and Sclater 1977; Stein and Stein 1992 ≈); fracture zones every 50 to 100 km at right angles | spreading 2 to 15 cm/yr full rate |
| divergent, continent (rift) | shoulders up 1 to 2 km; floor down | a graben 30 to 60 km wide, flanks 1 to 2 km high (East Africa); lakes in the floor; volcanoes in it | |
| transform | | offset valleys and ridges, sag ponds, shutter ridges | |
| hotspot | swell 1 to 2 km over 1,000 to 2,000 km | a chain of shields along the plate's motion, ages rising downstream (Hawaii–Emperor ≈ 8 to 10 cm/yr), each subsiding a few km over tens of Myr and becoming an atoll or a guyot | a shield grows in about 1 Myr |
| isostasy | | high ground floats on a crustal root ≈ 5 to 6 times its height (Airy, ρ_crust 2.8 and ρ_mantle 3.3); eroding a thickness lowers the surface by only about 1/6 of it, as the root rebounds, so peaks can even rise while valleys are cut | |

Plate speeds 1 to 10 cm/yr; plates' sizes on Earth: 7 large (10⁷ to 10⁸ km²), 8 medium, dozens of microplates, a power law in area (Bird 2003). An ice or rock world's `plateVigor` of 0.15 to 0.4 is right in spirit: one-plate (stagnant-lid) worlds such as Mars and Venus build relief by volcanoes and impacts, not belts.

## 3. Volcanoes: how each type forms, and what that gives the bake

- **Magma's viscosity sets the shape.** Basalt (1,100 to 1,250 °C, 10 to 10³ Pa·s) runs far and builds shields of 3 to 6°; andesite and dacite (10⁵ to 10⁹ Pa·s) pile up and explode, building steep concave stratocones of ash and lava, 30 to 35° near the top; rhyolite erupts as domes and calderas. In the bake, a vent's “kind” chooses its profile and its regolith: shields from hotspots and rifts, strato from arcs, domes and calderas in a few.
- **Shields grow by flows.** A flow 1 to 10 m thick runs 10 to 100 km down the steepest path (the bake's own receivers give it); a shield is thousands of flows, so its flanks are smooth at 1 km and lobed at 100 m. Rift zones radiate from the summit along two or three arms (Hawaii's are 50 to 100 km long). A summit caldera 3 to 5 km across, pit craters along the rifts.
- **Strato cones are steep and eroded.** Their concave profile is the angle of repose of tephra at the top (30 to 35°) and of reworked debris on the apron (5 to 10°). Once inactive they are cut by radial valleys within 10⁵ years and lose their cone within 1 to 2 Myr. The bake's volcanic age field should drive both the cone's height and how much the erosion has cut it.
- **Calderas.** A collapse 2 to 50 km across over an emptied chamber, 0.5 to 1.5 km deep, often filled by a lake and resurgent dome.
- **Cinder cones** in fields of tens to hundreds, `H/W ≈ 0.18` (Wood 1980), each on a short fissure; the runtime layer's job, not the bake's.
- **Flood basalts** fill low ground flat with flows 10 to 50 m thick over 10⁵ to 10⁶ km²; erosion then cuts them into the stepped “traps”.
- **Gravity sets the size.** A volcano's height scales roughly as 1/g at the same magma pressure: Mars (0.38 g) has Olympus Mons at 21.9 km; Io (0.18 g) has paterae, not cones, because its crust is thin and its lavas very fluid. A lava world's tallest shield in kilometres is ≈ 8 km × (9.8 / g) on a stagnant lid, less where plates carry it off the hotspot ≈.

## 4. Ice: glacial forms

- **Erosion ∝ sliding speed** (`Ė = K_g u_b^l`, l ≈ 1 to 2; Herman et al. 2015), so glaciers cut deepest where they move fastest: the valley's middle, below the equilibrium line. Cordonnier et al. 2023 model it on a heightfield.
- **Forms, with sizes.** U-valleys with `y ∝ |x|^b`, b 1.5 to 2.5, 1 to 5 km wide, overdeepened 100 to 1,000 m (fjords to 1.3 km); hanging valleys whose floors stand 100 to 500 m above the trunk; cirques 0.5 to 2 km across with headwalls of 30 to 45° and above, their floors near the equilibrium line; arêtes and horns between them; moraines 10 to 100 m high, eskers, drumlins 0.5 to 2 km long in fields along the flow.
- **The equilibrium line** is the height where snow just lasts the year: about 5 to 6 km in the tropics, falling to sea level near 60 to 70° latitude (≈). The bake can place glacial forms where the ground stood above it, and the “glacial buzzsaw” caps a range's mean height near it (Brozović et al. 1997; Egholm et al. 2009).
- **Ice sheets** are plastic domes (`h ≈ √(2 τ₀ x / ρ g)`, τ₀ ≈ 50 to 150 kPa ≈), thicker on cold, large continents; they hide the ground and press it down by a third of their thickness (isostasy).
- **Icy moons' ice** is the crust itself: tidal flexing, not glaciers, makes the forms (Europa's double ridges by cyclic opening and closing, bands by spreading, chaos by melt-through or diapirs); craters relax as the ice flows, faster on warmer bodies.

## 5. Sediment and what it does to the picture

- **Deposition** where the river's capacity drops: the bake's G term (Yuan et al. 2019), with G ≈ 1 giving fans at range fronts and deltas at coasts. Fans: radius 1 to 10 km, slope 1 to 10° falling outward. Deltas: lobes 10 to 100 km, topsets under 0.1°.
- **Regolith** (the DESIGN's 8-bit field): soil is thin (under 1 m) on slopes over ≈30° and on ridges, thick (1 to 10 m) on gentle hillslopes and in hollows; production falls exponentially with depth (Heimsath et al. 1997, ≈ 0.1 mm/yr at zero depth). This is the rock-against-soil mask the ground layers want, from cause.
- **Valley fill** flattens the floor between steep walls: the slope tail of the target note's young belts (15% over 30°) sits beside flat floors (p10 1° in the Alps).
- **Wind**, on a dry world: sand moves where the wind's shear velocity passes ≈0.2 to 0.25 m/s on Earth (Bagnold 1941) and needs a supply; dunes' kind follows the wind's steadiness (barchans and transverse in one wind, linear in two, star in many: Wasson and Hyde 1983).

## 6. What the bake should take, in order

1. **θ = 0.45, n = 1, K = 10⁻⁵ with a lithology factor, κ = 0.004, a 35° clamp at 30 to 90 m.**
2. **U from the boundaries** with the widths of section 2: a front of 100 to 300 km, a plateau behind only where continents collide; zero elsewhere, so most land is low (the target note's section 1).
3. **Flexure and Airy roots**, so belts float and foreland basins sag; this also keeps the hypsometry's land mode near sea level.
4. **Volcanoes by kind and age**, sized by gravity, laid on before erosion runs, so old ones are cut.
5. **Test with the target note**: hypsometry, roughness by lag, slope tails, the S–A line, Hack's exponent, Hovius's spacing.

## Sources

Bagnold 1941; Bird 2003 (G³ 4); Braun and Willett 2013 (Geomorphology 180); Brozović 1997 (Science 276); Burbank 1996 (Nature 379); Burbank and Anderson 2011 (Tectonic Geomorphology); Cordonnier 2016 (CGF 35), 2018, 2023 (ACM TOG); Egholm 2009 (Nature 460); Fernandes and Dietrich 1997 (WRR 33); Harel 2016 (Geomorphology 268); Heimsath 1997 (Nature 388); Herman 2015 (Science 350); Kirby and Whipple 2012 (JSG 44); Montgomery and Brandon 2002 (EPSL 201); Parsons and Sclater 1977 (JGR 82); Roering 1999 (WRR 35); Stein and Stein 1992 (Nature 359); Stock and Montgomery 1999 (JGR 104); Wasson and Hyde 1983 (Nature 304); Whipple 2001 (AJS 301); Whipple and Tucker 1999 (JGR 104); Wobus 2006 (GSA SP 398); Wood 1980 (JVGR 7); Yuan 2019 (JGR ES 124).
