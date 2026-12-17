"""The VEX of the solved families and their settings. No Houdini import:
`bake.py` builds the network from these, `check.py` checks they format.

walls, globules: the photoevaporation solve of `nebula_pyro.py` (its optical
depth by doubling, its flow off the lit faces, Pyro's advection), started
from this family's cloud (CLOUD_*), with a little diffuse light so a shade
is not a perfect one (EVAPORATE), and read back by SETTLE.

shells: a blast's arrival time through the uneven gas, the Kompaneets
picture: the shock runs at a speed set by the density it meets (v as
1/sqrt(density), the ram pressure balanced), so T(x), the time it reaches x,
is the line integral of sqrt(density) from the blast (ARRIVE), corrected by
Huygens' principle so it wraps round a dense cloudlet rather than casting a
cone (RELAX, an eikonal relaxation). The shell now is the level set T = t;
behind it a thin layer still radiates as it cools (SHOCK).
"""

TURBULENCE = r"""
// turbulence: fBm warped by itself, so it folds into sheets and threads
vector w = set(0, 0, 0);
float amp = 1, freq = 1.7;
for (int o = 0; o < 4; o++) { w += amp * (vector(noise(q * freq + seed * {1.3, 2.1, 0.7})) - 0.5); amp *= 0.5; freq *= 2.1; }
vector p = q + w * %(warp)r;
p -= star * dot(p, star) * %(drawn)r;   // drawn out along the light (or the blast)
float f = 0, norm = 0;
amp = 1; freq = 2.6;
for (int o = 0; o < 8; o++) {
    float n = (noise(p * freq + seed * 3.1 + o * 7.7) - 0.5) * 2;
    float r = 1 - abs(n) * 2.2;
    f += amp * lerp(n, r, %(ridged)r); norm += amp; amp *= %(persist)r; freq *= 2.04;
}
f /= norm;
"""

CLOUD_WALLS = r"""
// The wall before the light: a thick slab, its top a ridged crest line, its
// face toward the eye, dense cores where peaks will stand, thin pockets where
// bays will be eaten. The cluster above eats the top and the face.
float seed = %(seed)r;
vector q = @P;
vector star = %(star)s;
""" + TURBULENCE + r"""
float turb = exp(%(contrast)r * (f - 0.18));
float ridge = 0, ra = 1, rn = 0;
vector rp = set(q.x * 1.4, q.z * 0.9, seed) * 2.2;
for (int o = 0; o < 5; o++) { float n = 1 - abs((noise(rp) - 0.5) * 2); ridge += ra * n * n; rn += ra; ra *= 0.5; rp *= 2.07; }
ridge /= rn;
float top = %(crest)r + %(tilt)r * q.x + %(relief)r * (ridge - 0.45) * 2;
float front = %(front)r + 0.14 * (noise(set(q.x * 2.1, q.y * 1.3, seed + 5)) - 0.5) * 2;
float d = max(q.y - top, q.z - front);
vector bases[] = %(bases)s;
vector tops[] = %(tops)s;
float radii[] = %(radii)s;
float denses[] = %(denses)s;
float peak = 0;
vector qw = q + w * 0.08;
for (int j = 0; j < len(bases); j++) {
    vector ab = tops[j] - bases[j];
    float h = clamp(dot(qw - bases[j], ab) / dot(ab, ab), 0, 1);
    float dj = length(qw - (bases[j] + ab * h)) - radii[j] * (1.15 - 0.45 * h);
    peak = max(peak, denses[j] * (1 - smooth(-0.05, 0.03, dj + %(ragged)r * 0.5 * (0.12 - f))));
}
vector bays[] = %(bays)s;
float bayr[] = %(bayr)s;
float bayt[] = %(bayt)s;
float thin = 1;
for (int b = 0; b < len(bays); b++) thin *= 1 - bayt[b] * (1 - smooth(0.0, bayr[b], length(q - bays[b]) + 0.12 * f));
float ragged = d + %(ragged)r * (0.12 - f) + 0.16 * (w.x + w.z);
float body = 1 - smooth(-0.07, 0.02, ragged);
float deep = 1 - smooth(-0.32, -0.04, d + 0.05 * (w.x + w.z));
float halo = 1 - smooth(0.0, 0.25, d);
// the foot: the slab thins downward into the cloud it belongs to, slowly and
// unevenly, so nowhere is there a floor (its density, not a cut, falls away)
float foot = pow(smooth(-1.1, 0.05, q.y + 0.4 * (noise(q * {2.3, 1.1, 2.3} + seed) - 0.5) * 2 + 0.1 * f), 2.2);
// its ends wander in and out along the ridge, so the brick has no sides
float edge = pow(pow(abs(q.x), 4) + pow(abs(q.z), 4), 0.25);
float env = 1 - smooth(0.5, 0.97, edge + 0.3 * (noise(q * {1.3, 2.1, 1.3} + seed * 2.3) - 0.5) * 2 + 0.06 * f);
@density = env * foot * turb * (thin * (%(body)r * body + %(core)r * deep + %(halo)r * halo) + %(ambient)r)
         + env * turb * peak;
"""

CLOUD_GLOBULES = r"""
// A thin cloud with a handful of dense, ragged cores in it. The light clears
// the thin cloud and leaves what each core shades.
float seed = %(seed)r;
vector q = @P;
vector star = %(star)s;
""" + TURBULENCE + r"""
float turb = exp(%(contrast)r * (f - 0.18));
float reach = %(reach)r;
float amb = %(ambient)r * exp(0.6 * %(contrast)r * (f - 0.1)) * (1 - smooth(reach - 0.3, reach, length(q * {1, 1, 1.25}) + 0.18 * f));
vector ats[] = %(ats)s;
vector axes[] = %(axes)s;
float radii[] = %(radii)s;
float stretch[] = %(stretch)s;
float denses[] = %(denses)s;
float core = 0;
for (int i = 0; i < len(ats); i++) {
    vector o = q - ats[i];
    float along = dot(o, axes[i]);
    vector across = o - axes[i] * along;
    float dist = sqrt(pow(along / stretch[i], 2) + dot(across, across)) - radii[i];
    // ragged at the core's own scale: the turbulence round it bites in
    float rag = dist + radii[i] * (%(ragged)r * 2.5 * (0.12 - f) + 0.6 * (w.x + w.y));
    core += denses[i] * turb * (1 - smooth(-0.45 * radii[i], 0.2 * radii[i], rag));
}
@density = amb + core;
"""

EVAPORATE = r"""
// Every photon absorbed takes its share of dust with it; a little diffuse
// light (scattered, and the gas's own recombination) reaches the shade too.
float flux = exp(-f@tau) + %(diffuse)r;
float gone = f@density * (1 - exp(-%(sigma)r * flux * %(rate)r * @TimeInc));
f@density = max(f@density - gone, 0);
f@temperature += gone * %(yield)r;
f@lit = exp(-f@tau);
"""

# The solved cloud on the bake's cube (as nebula_bake.SETTLE): its dust; the
# hot gas that left it, glowing as its density squared and brightest where
# the surface it left is turned to the light, plus `fill` of it in the open;
# the light left there. `foot` is the family's own.
SETTLE = r"""
vector star = normalize(%(star)s);
float seed = %(seed)r;
float e = 0.03;
vector g = 0;
for (int s = 1; s <= 2; s++) {
    float r = e * s;
    g += set(volumesample(1, "density", @P + {1,0,0} * r) - volumesample(1, "density", @P - {1,0,0} * r),
             volumesample(1, "density", @P + {0,1,0} * r) - volumesample(1, "density", @P - {0,1,0} * r),
             volumesample(1, "density", @P + {0,0,1} * r) - volumesample(1, "density", @P - {0,0,1} * r)) / s;
}
float turned = length(g) > 1e-4 ? dot(-normalize(g), star) : 0;
float facing = smooth(-0.25, 0.85, turned);
float n = volumesample(1, "density", @P);
float hot = max(volumesample(1, "temperature", @P), 0);
float lit = volumesample(1, "lit", @P);
float edge = pow(pow(abs(@P.x), 4) + pow(abs(@P.y), 4) + pow(abs(@P.z), 4), 0.25);
float env = 1 - smooth(0.82, 0.98, edge);
float torn = 0, amp = 1;
vector p = @P * {5, 2.2, 5} + seed;
for (int o = 0; o < 4; o++) { torn += amp * (noise(p) - 0.5) * 2; amp *= 0.55; p *= 2.07; }
float foot = %(foot)s;
@dust = max(n, 0) * env * foot;
@lit = lit;
@gas = env * foot * hot * hot * (%(fill)r + facing * facing);
@ion = lit;
"""
FOOT = {"walls": "smooth(-1.0, -0.6, @P.y + 0.25 * torn)", "globules": "1"}

ISM = r"""
// The gas the blast runs into: turbulent, lognormal, denser toward one side,
// with cloudlets near where the front now is and, maybe, a thin side.
float seed = %(seed)r;
vector q = @P;
vector star = normalize(q - %(centre)s + 1e-5);   // (drawn out along the blast's way)
""" + TURBULENCE + r"""
vector c = %(centre)s;
float ism = exp(%(contrast)r * (f - 0.15)) * exp(%(rise)r * dot(q - c, %(gradient)s));
vector ats[] = %(ats)s;
float radii[] = %(radii)s;
float denses[] = %(denses)s;
for (int i = 0; i < len(ats); i++)
    ism += denses[i] * exp(%(contrast)r * 0.5 * (f - 0.1)) * (1 - smooth(-0.4 * radii[i], 0.25 * radii[i], length(q - ats[i]) - radii[i] + radii[i] * 0.8 * (0.12 - f)));
if (%(thin_by)r > 0) {
    float a = dot(normalize(q - c + 1e-5), %(thin_toward)s);
    ism *= 1 - %(thin_by)r * smooth(1 - %(thin_width)r, 1, a + 0.1 * f);
}
@ism = ism;
"""

ARRIVE = r"""
// When the blast reaches here, along the straight way from where it went off.
vector c = %(centre)s;
vector o = @P - c;
float L = length(o);
int n = max(4, int(ceil(L / %(h)r)));
float t = 0;
for (int i = 0; i < n; i++) t += sqrt(max(volumesample(0, "ism", c + o * ((i + 0.5) / n)), 1e-4));
@arrive = t * L / n;
"""

RELAX = r"""
// Huygens: it may come sooner round the side of a dense cloudlet.
float e = %(e)r;
float here = sqrt(max(@ism, 1e-4));
float best = @arrive;
for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) {
    if (i == 0 && j == 0 && k == 0) continue;
    vector d = set(i, j, k) * e;
    vector at = @P + d;
    if (abs(at.x) > 1 || abs(at.y) > 1 || abs(at.z) > 1) continue;
    float there = sqrt(max(volumesample(0, "ism", at), 1e-4));
    best = min(best, volumesample(0, "arrive", at) + length(d) * 0.5 * (here + there));
}
@arrive = best;
"""

SHOCK = r"""
// The shell now: the level set arrive = t. Behind the front a thin layer
// still radiates as it cools, brighter where the gas it hit was denser (a
// slower, radiative shock), [O III] right behind the front, hydrogen and
// sulphur as it cools; the hot inside glows faintly; dust only ahead of it.
float tnow = %(tnow)r;
float layer = %(layer)r;
float slow = sqrt(max(@ism, 1e-4));
float behind = (tnow - @arrive) / slow;
float sheet = behind >= 0 ? exp(-behind / layer) : 0;
float edge = pow(pow(abs(@P.x), 4) + pow(abs(@P.y), 4) + pow(abs(@P.z), 4), 0.25);
float env = 1 - smooth(0.8, 0.98, edge);
float ball = 1 - smooth(0.86, 0.97, length(@P));
float hollow = behind > 0 ? %(hollow)r * exp(-behind / 0.3) : 0;
@gas = env * ball * (pow(@ism, %(bright)r) * sheet + hollow);
@ion = behind >= 0 ? exp(-behind / (0.45 * layer)) : 0;
// dust only in the dense clumps the blast has not reached yet
@dust = behind < 0 ? env * ball * %(dust)r * max(@ism - %(clump)r, 0) * (1 - exp(behind / 0.03)) : 0;
@lit = 1;
"""

PYRO = {"ragged": 0.24, "sigma": 60.0, "rate": 0.055, "yield": 1.0, "blow": 6.0, "wind": 0.5, "drag": 120.0, "diffuse": 0.0,
        "contrast": 3.4, "body": 1.5, "core": 2.6, "halo": 0.12, "ambient": 0.03, "cooling": 8.0, "disturbance": 0.3,
        "turbulence": 0.15, "frames": 60, "persist": 0.62, "warp": 0.16, "drawn": 0.55, "ridged": 0.45, "fill": 0.03}
DEFAULTS = {
    # the wall: dust held fast, the evaporated gas cooling fast (or it fogs the cavity)
    "walls": dict(PYRO, rate=0.11, drag=160.0, cooling=10.0, contrast=3.0, body=1.4, core=2.4, drawn=0.45),
    # the globules: the thin cloud cleared, the cores' shade kept, the cleared gas glowing round them
    "globules": dict(PYRO, diffuse=0.025, cooling=1.5, wind=0.9, blow=4.0, contrast=2.6, fill=0.35, ragged=0.3, drawn=0.35),
    # the shell: no Pyro; the gas it meets, how thin its sheets are, how bright
    # (finer turbulence than a cloud's, persist 0.78: the front's ripples are the gas's small-scale clumps)
    "shells": {"contrast": 3.2, "persist": 0.78, "warp": 0.22, "drawn": 0.0, "ridged": 0.6, "layer": 0.012, "bright": 0.5,
               "hollow": 0.001, "dust": 0.25, "clump": 1.5, "relax": 6},
}


def vec(v):
    return "{%r, %r, %r}" % tuple(float(x) for x in v)


def vecs(items):
    return "array(" + ", ".join(vec(v) for v in items) + ")" if items else "array()"


def nums(items):
    return "array(" + ", ".join("%r" % float(v) for v in items) + ")" if items else "array()"


def cloud(layout, opts):
    """The family's starting cloud (walls, globules) or its gas (shells)."""
    family = layout["family"]
    base = dict(opts, seed=float(layout["seed"]), star=vec(layout["star"]))
    if family == "walls":
        peaks, bays = layout["peaks"], layout["bays"]
        return CLOUD_WALLS % dict(base, crest=layout["crest"], tilt=layout["tilt"], relief=layout["relief"], front=layout["front"],
                                  bases=vecs([p["base"] for p in peaks]), tops=vecs([p["top"] for p in peaks]),
                                  radii=nums([p["radius"] for p in peaks]), denses=nums([p["dense"] for p in peaks]),
                                  bays=vecs([b["at"] for b in bays]), bayr=nums([b["radius"] for b in bays]), bayt=nums([b["thin"] for b in bays]))
    if family == "globules":
        cores = layout["cores"]
        return CLOUD_GLOBULES % dict(base, reach=layout["reach"], ambient=layout["ambient"],
                                     ats=vecs([c["at"] for c in cores]), axes=vecs([c["axis"] for c in cores]),
                                     radii=nums([c["radius"] for c in cores]), stretch=nums([c["stretch"] for c in cores]),
                                     denses=nums([c["dense"] for c in cores]))
    thin = layout["thin"] or {"toward": [0, 1, 0], "width": 0.5, "by": 0.0}
    clouds = layout["clouds"]
    return ISM % dict(base, centre=vec(layout["centre"]), gradient=vec(layout["gradient"]), rise=layout["rise"],
                      ats=vecs([c["at"] for c in clouds]), radii=nums([c["radius"] for c in clouds]), denses=nums([c["dense"] for c in clouds]),
                      thin_by=float(thin["by"]), thin_toward=vec(thin["toward"]), thin_width=float(thin["width"]))


def settle(layout, opts):
    return SETTLE % {"star": vec(layout["star"]), "seed": float(layout["seed"]), "foot": FOOT[layout["family"]], "fill": opts["fill"]}
