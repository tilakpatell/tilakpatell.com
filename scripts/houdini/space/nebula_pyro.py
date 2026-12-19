"""The photoevaporation solve behind `nebula_bake.py --solve pyro`: a DOP
network round Houdini's Pyro solver, OpenCL on the graphics chip. (The solver
will not run sparse and on OpenCL at once, and the cloud fills most of its
box: so the solve is dense.)

What real pillars are is what is left: a cluster's ultraviolet light eats a
clumpy molecular cloud, and dense knots outlast it and shadow what stands
behind them. So the form is not drawn here, it is solved:

  cloud     turbulent, lognormal dust, denser where the seed puts columns,
            heads and globules (CLOUD, a SOP wrangle). Frame 1 sources it.
  each step, in the solver's Sourcing input:
    tau_0 .. tau_n   the optical depth from every voxel to the cluster, by
                     doubling: tau(h*2) = tau(h) + tau(h) one h further on,
                     so n passes of one lookup each reach 2^n steps
    evaporate        dust lost in proportion to the light it absorbs, so the
                     front runs at flux / density and stops at dense gas; what
                     is lost becomes hot, ionised gas (`temperature`)
  in its Forces input:
    flow             the hot gas driven off the face it left and round the
                     cluster's wind; dense dust holds its velocity down
  Pyro              advection, projection, cooling, disturbance, turbulence.

build(geo, cloud, ...) -> the SOP that imports the last frame's fields.
"""
import os

CLOUD = r"""
// The molecular cloud before the light arrives. `d` is the seed's drawn form
// (columns on their spines, heads, fingers, globules, the floor); here it only
// says where the cloud is denser.
float seed = %(seed)r;
float d = @sdf;
float reach = max(f@reach, 0.02);    // the radius of the lobe this voxel belongs to
vector q = @P;
// turbulence: fBm warped by itself, so it folds into sheets and threads
vector w = set(0, 0, 0);
float amp = 1, freq = 1.7;
for (int o = 0; o < 4; o++) { w += amp * (vector(noise(q * freq + seed * {1.3, 2.1, 0.7})) - 0.5); amp *= 0.5; freq *= 2.1; }
// (stretched along the light: what it carves hangs in folds down the columns)
vector star = {%(x)r, %(y)r, %(z)r};
vector p = q + w * 0.16;
p -= star * dot(p, star) * %(stretch)r;
float f = 0, norm = 0;
amp = 1; freq = 2.6;
for (int o = 0; o < 8; o++) {
    float n = (noise(p * freq + seed * 3.1 + o * 7.7) - 0.5) * 2;
    float r = 1 - abs(n) * 2.2;
    f += amp * lerp(n, r, 0.45); norm += amp; amp *= 0.62; freq *= 2.04;
}
f /= norm;
float turb = exp(%(contrast)r * (f - 0.18));
// the form as a density: cores deep inside, ragged where the turbulence is thin
float ragged = d + %(ragged)r * (0.12 - f) + 0.16 * (w.x + w.z);
float body = 1 - smooth(-0.07, 0.02, ragged);
// (a core by its depth against its own lobe's radius: a thin stem is as dense
// inside as a head, so the light does not take the stem and leave the head afloat)
float core = smooth(0.18, 0.62, -d / reach + 0.4 * (w.x + w.z));
// the thin dust round the body, in threads: what the light leaves of it is
// the wisps and streaks a column frays into
float halo = (1 - smooth(0.0, 0.3, d)) * smooth(-0.12, 0.3, f);
// knots: small dense cores scattered through the cloud's halo, each in a
// sheath of thinner gas. The light stops on a knot, so it is left as a
// globule; it eats the sheath except in the knot's shadow, which is left as
// the globule's tail, pointing away from the cluster (M16's EGGs). A knot's
// edge is itself turbulent: no bean-smooth surface for the light to find.
float knot = 0, sheath = 0;
for (int o = 0; o < 3; o++) {
    float fr = %(knots)r * pow(1.9, o);
    int id; float n1, n2;
    wnoise(p * fr + seed * 5.3 + o * 11, id, n1, n2);
    float big = rand(id + o * 101);
    if (big > 0.985) {
        float rag = 0.45 + 1.1 * noise(p * fr * 4.7 + o * 3.3 + seed);
        knot = max(knot, (big - 0.9) * 10 * exp(-n1 * %(knotfall)r * rag - 2.2 * max(0, 0.25 - f)));
        sheath = max(sheath, exp(-n1 * 2.6));
    }
}
float edge = pow(pow(abs(q.x), 4) + pow(abs(q.y), 4) + pow(abs(q.z), 4), 0.25);
float env = 1 - smooth(0.6, 0.97, edge + 0.2 * (noise(q * 1.7 + seed * 2.3) - 0.5) * 2 + 0.05 * f);
@density = env * turb * (%(body)r * body + %(core)r * core + %(halo)r * halo + %(ambient)r)
         + env * %(knot)r * knot * max(1 - smooth(0.0, 0.3, d), body) * (0.6 + 0.8 * noise(p * 60))
         + env * turb * %(sheath)r * sheath * (1 - smooth(0.0, 0.3, d));
"""

REST_START = r"""
// Where each voxel's gas started (Pyro carries it with the flow: adv_extras): the bake keeps
// how far it has moved, and the site's grain finer than a voxel runs along that.
if (@SimFrame <= 2) v@rest = @P;
"""

TAU_FIRST = r"""
f@tau = f@density * %(sigma)r * %(h)r;
"""
TAU_PASS = r"""
vector to = @P + {%(x)r, %(y)r, %(z)r};
f@tau += volumesample(0, "tau", to);
"""

EVAPORATE = r"""
// Every photon absorbed takes its share of dust with it. With `photon` on, by
// count: a voxel loses what the light it absorbs can lift (the light reaching
// it, less what it lets through), so a front eats in at flux / density, thin gas
// goes fast and a dense core all but stands, and what stands shades a column
// behind it. Off, the old way: a share of each voxel by the light left there.
float own = f@density * %(sigma)r * %(h)r;
float flux = exp(-f@tau);
// (and the diffuse field, the cavity's own recombination light, that reaches into a
// shadow: thin gas there still goes, slowly, while a dense column stands)
float direct = exp(-max(f@tau - own, 0));
float inflow = max(direct, %(diffuse)r);
float gone = %(photon)r > 0.5
    ? min(f@density, %(eat)r * inflow * (1 - exp(-own)) * @TimeInc / %(h)r)
    : f@density * (1 - exp(-%(sigma)r * flux * %(rate)r * @TimeInc));
// the thinnest dust in the open is cleared outright (no speckle left floating)
f@density = max(f@density - gone, 0);
f@temperature += gone * %(yield)r;
f@lit = %(photon)r > 0.5 ? direct : flux;
"""

FLOW = r"""
// Hot gas leaves the face it came from; dense dust hardly moves.
vector star = {%(x)r, %(y)r, %(z)r};
float e = %(e)r;
vector g = set(volumesample(0, "density", @P + {1,0,0} * e) - volumesample(0, "density", @P - {1,0,0} * e),
               volumesample(0, "density", @P + {0,1,0} * e) - volumesample(0, "density", @P - {0,1,0} * e),
               volumesample(0, "density", @P + {0,0,1} * e) - volumesample(0, "density", @P - {0,0,1} * e));
float m = length(g);
vector off = m > 1e-5 ? -g / m : set(0, 0, 0);
float hot = min(f@temperature, 2.0);
float flux = exp(-f@tau);
v@vel += @TimeInc * (off * hot * %(blow)r * smooth(0.0, 0.5, m) - star * flux * %(wind)r * (1 - smooth(0.0, 0.6, f@density)));
v@vel *= exp(-@TimeInc * %(drag)r * f@density);
"""

DEFAULTS = {
    "ragged": 0.24, "knots": 6.0, "knot": 8.0, "sigma": 60.0, "rate": 0.055, "yield": 1.0, "blow": 6.0, "wind": 0.5, "drag": 120.0,
    "contrast": 3.4, "stretch": 0.85, "knotfall": 30.0, "sheath": 0.5, "body": 1.5, "core": 2.6, "halo": 0.22, "ambient": 0.03, "cooling": 8.0, "disturbance": 0.3,
    "turbulence": 0.15, "frames": 60,
    # photon-limited evaporation (EVAPORATE) and how fast a front eats in (units a
    # second at unit density); `along`: the drawn billows' share of the light's axis taken out
    "photon": 1.0, "eat": 0.12, "along": 0.85, "diffuse": 0.12,
    # 1: the solver keeps only the tiles that hold something (a 768 solve is about 50 GB dense, more than the card)
    "sparse": 0.0,
}


def set_parms(node, **values):
    for name, value in values.items():
        parm = node.parm(name)
        if parm is None:
            raise RuntimeError("%s has no parameter %s" % (node.path(), name))
        parm.set(value)


def field_wrangle(net, name, code, reads=""):
    """A Gas Field Wrangle whose input 0 is the object's own field `reads`: a
    volumesample() of another voxel reads that field only through it (with no
    data named, input 0 holds no fields, every sample reads 0, and the light's
    passes never added up: no column shaded another before 2026-12-17)."""
    node = net.createNode("gasfieldwrangle", name)
    set_parms(node, snippet=code, bindinputmenu1="dopdata", binddopuseself1=1, binddopinput1=reads)
    return node


def build(geo, cloud, star, res, opts, opencl=True):
    """geo: the geo node; cloud: the SOP whose `density` starts the solve."""
    # (HOUDINI_SPACE_CPU=1 solves on the processor, dense as on the card: a small solve while the card is someone else's, LANES.md)
    opencl = opencl and os.environ.get("HOUDINI_SPACE_CPU") != "1"
    sx, sy, sz = star
    net = geo.createNode("dopnet", "photoevaporation")
    size = 2.0
    box = net.createNode("smokeobject_sparse", "cloud")
    set_parms(box, divsize=size / res, clampsize=1, maxsizex=size, maxsizey=size, maxsizez=size, addflamefield=0, sparsesolve=int(opts["sparse"]))

    source = net.createNode("volumesource", "first_frame")
    set_parms(source, input="sop", soppath=cloud.path(), resizefields=1, numvolumes=1)
    source.parm("activation").setExpression("$SF <= 2")  # (an object made on frame 1 is first solved on frame 2)
    set_parms(source, volume1="density", vfield1="density")
    source.parm("voperator1").set("copy")

    steps = [source]
    for name, rank in (("tau", 0), ("lit", 0), ("rest", 1)):
        match = net.createNode("gasmatchfield", "make_" + name)
        set_parms(match, field=name, reffield="density", rank=rank, matchsamples=1)
        steps.append(match)
    steps.append(field_wrangle(net, "rest_start", REST_START))
    h = size / res
    steps.append(field_wrangle(net, "tau_0", TAU_FIRST % {"sigma": opts["sigma"], "h": h}))
    reach, k = h, 0
    while reach < 2.4:
        k += 1
        steps.append(field_wrangle(net, "tau_%d" % k, TAU_PASS % {"x": sx * reach, "y": sy * reach, "z": sz * reach}, reads="tau"))
        reach *= 2
    steps.append(field_wrangle(net, "evaporate", EVAPORATE % dict(opts, h=h)))
    chain = net.createNode("merge", "light_and_front")  # solved left to right
    for node in steps:
        chain.setNextInput(node)
    flow = field_wrangle(net, "flow", FLOW % dict(opts, x=sx, y=sy, z=sz, e=h * 2), reads="density")

    solver = net.createNode("pyrosolver_sparse", "pyro")
    set_parms(solver, opencl=1 if opencl else 0, sparse_dosolve=0, buoyancylift=0, gravaccel=0, tempcooling=opts["cooling"], enable_dissipation=0,
              enable_disturbance=1, disturbance=opts["disturbance"], disturbance_thresholdfield="temperature",
              enable_turbulence=1, turbulence=opts["turbulence"], turbulence_swirlsize=0.22, turbulence_usecontrol=0,
              resize_field="density temperature", resize_padding=0.1, adv_extras="rest")
    solver.setInput(0, box)
    solver.setInput(2, chain)
    solver.setInput(3, flow)
    net.node("file_output").setInput(0, solver)
    net.layoutChildren()
    return net


def last_frame(geo, net, name="solved"):
    """The solve's fields at the current frame, as volumes."""
    node = geo.createNode("dopimportfield", name)
    set_parms(node, doppath=net.path(), defobj="cloud", doposxform=0, fields=4)
    for i, field in enumerate(("density", "temperature", "lit", "rest"), 1):
        set_parms(node, **{"objname%d" % i: "cloud", "fieldname%d" % i: field})
    return node
