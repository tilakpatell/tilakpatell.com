"""The form every effect fills in: what goes in, what comes out.

weather.py works out the CAUSES of wear on a model or a wall, at true size,
and hands them to the effect of one kind (rock, plaster, metal, wood, cloth).
The effect turns causes into MARKS. weather.py writes the marks as masks and
as one USD layer over the clean material. An effect never reads USD, never
writes files and never takes a random number from a row number.

IN: effect(c, age) with c a Causes (weather.py) and age 0..1 (0 = new,
1 = as old as anything on Tatooine gets: about a century of sun and sand,
ours). Every array has one row per SAMPLE. A sample is a mesh point when the
mesh is already as fine as the kind's FINENESS_M, otherwise a texel of a
texture atlas weather.py makes for the model (primvar weather_st). The effect
does not need to know which.

  c.P          (n,3) position, metres, USD frame (east, up, -north)
  c.N          (n,3) unit normal, outward
  c.area       (n)   surface area the sample stands for, m2
  c.spacing    float mean distance between samples, m
  c.material   (n)   int, index into c.materials (the models lane's names)
  c.materials  list of material names, e.g. ["paint_red", "bare_steel"]
  c.part       (n)   int, index into c.parts (prim paths)
  c.rand       (n)   0..1, stable: from the recipe seed and the place only
  c.noise(scale_m, octaves=1) -> (n) smooth -1..1 noise in space, stable

  sun_hours    (n) hours a day in direct light of Tatoo I, with shadows
  sun2_hours   (n) the same for Tatoo II
  sun_dose     (n) 0..1 sunlight received on the face (cosine-weighted, both
                   suns by their brightness, year average). 1 = a flat roof
                   in the open. Bleaching and cracking of paint follow it.
  wind         (n) 0..1 how openly the face meets the main wind, with
                   shelter from whatever stands upwind
  blast        (n) 0..1 blown sand: wind x height profile, strongest in the
                   lowest 0.5 m on the windy side, nothing above 2 m
  rain_flow    (n) 0..1 water running down the face: log of the catchment
                   above it. Streaks follow it.
  rain_catch   (n) 0..1 rain that falls on this sample directly
  rain_lip     (n) 0..1 where water leaves a ledge and starts down a face:
                   where a streak starts
  drip         (n) 0..1 where water drops off an overhang
  wet          (n) 0..1 how long water stays: flat, hollow, shaded. Rust,
                   salt rings and dark stains only where this is high
  settle       (n) 0..1 where dust comes to rest: faces up, sheltered from
                   wind, open above, in hollows, not washed by rain
  sky          (n) 0..1 how much of the sky the sample sees
  foot         (n) metres above the ground below it
  touch        (n) 0..1 near doors, steps, handles, ladders, rails
  edge_1cm, edge_10cm, edge_1m      (n) 0..1 how sharply convex at that size
  hollow_1cm, hollow_10cm, hollow_1m (n) 0..1 how concave at that size
  wind_dir     (3) unit vector the wind comes FROM, USD frame
  sun_dir      (3) unit vector to Tatoo I at noon of the year-average day

OUT: a Result.
  masks         {name: (n) 0..1}  written as masks/<name>.exr or as
                primvars weather:<name>. Name what a person would see:
                "chips", "bleach", "streaks", "dust", "rust".
  displacement  (n) metres along the normal, out positive, added to the
                clean displacement. A chip or a pit is negative. Keep it
                under 0.02 m for rock and plaster and 0.003 m for metal and
                wood unless the kind's builder has measured otherwise.
  layers        [Layer]: in order, each mixed over the clean material.
  Layer(name, mask, inputs, blend)
     mask   a name in masks, or a constant 0..1
     inputs {shader input: value}. Value is a float, an (r,g,b), an (n)
            or (n,3) array (written as a texture or primvar), or a Node.
            Input names are those of MaterialX Standard Surface
            (base_color, specular_roughness, metalness, coat, ...);
            weather.py maps them to OpenPBR when the clean shader is that.
     blend  "mix" (default), "multiply" or "add"
  Node(category, type, inputs) a MaterialX node for millimetre detail that
     no sample grid can hold. It becomes ND_<category>_<type>, so type is
     the nodedef's suffix: Node("noise3d", "float", {"amplitude": 1.0,
     "pivot": 0.5}), Node("noise3d", "color3FA", ...). An input is a float,
     a string, a 3-tuple, ("mask", name) to read one of the masks, or
     another Node.

RULES (the owner: nothing may look like wax)
  - Every mark has a cause from c. Use age to say how far it has gone.
  - Large, middle and small marks together, with clean places between.
  - Breaks and chips have sharp rims: a step in displacement and colour,
    never a soft rounding of the whole object.
  - Tatooine is dry: little rust, only where c.wet is high. Much bleaching,
    sand-blasting and dust.
  - Random choices come from c.rand or c.noise, never from numpy.random.

An effect file holds FINENESS_M (the sample spacing it needs, metres) and
effect(c, age). weather.py keeps the causes, so an effect can be run again
with another age or another look in seconds.
"""
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Union

KINDS = ("rock", "plaster", "metal", "wood", "cloth")


@dataclass
class Node:
    category: str
    type: str
    inputs: Dict[str, Any] = field(default_factory=dict)


@dataclass
class Layer:
    name: str
    mask: Union[str, float]
    inputs: Dict[str, Any]
    blend: str = "mix"


@dataclass
class Result:
    masks: Dict[str, Any] = field(default_factory=dict)
    displacement: Optional[Any] = None
    layers: List[Layer] = field(default_factory=list)


def load(kind):
    """The effect module of a kind."""
    import importlib
    if kind not in KINDS:
        raise ValueError(f"kind must be one of {KINDS}, not {kind!r}")
    return importlib.import_module(f"{__name__}.{kind}")
