"""Who and what fills Mos Eisley's first district: writes town/people.json,
town/things.json and town/orders.md for the lane that makes the models.

Run:  python -I cast.py C:/Users/tilak/tatooine-master/town

Metres, x east, z north, from the middle of the first district. Heights and
sizes carry their source, in the order the plan trusts them: film (as seen on
screen, which for a costume is the actor), databank, legends, ours.

Places are set against town/plan.json: its own places are taken as they are,
the bay's stairs and floor are worked out from its bay record, and the rest are
ours, chosen on its streets (cast-places.json lists them all). Run again after
the plan changes and the crew's walk is measured again.
"""
import json
import math
import os
import sys

WALK = 1.4  # m/s, the crew's pace (the brief)

# ---------------------------------------------------------------- places
# Ours, chosen on the streets of plan.json (17 Dec). y is the walking level;
# the cantina floor is 0.8 m down (ours: Luke steps down into it on screen).
OUR_PLACES = {
    "main street":         {"at": [4, -12], "facing": 0},
    "speeder lot":         {"at": [32, -74], "facing": 0, "note": "on south-lane: the used-speeder dealer, where Luke sells the X-34"},
    "garage":              {"at": [65, -35], "facing": 270, "note": "on back-lane: an open workshop with a swoop and a speeder on blocks"},
    "water seller":        {"at": [20, 4.5], "facing": 180, "note": "on market-row"},
    "shade wall":          {"at": [-45, -32.5], "facing": 0, "note": "the south edge of west-alley, in the shade of the wall at noon"},
    "ronto lane":          {"at": [8, 18], "facing": 0, "note": "the north end of the main street"},
    "garindan corner":     {"at": [-15, 38], "facing": 270, "note": "where bay-lane leaves the cantina square, in sight of the bay gate"},
    "cantina entry steps": {"at": [10.5, 53], "facing": 0, "y": -0.8},
    "cantina bar":         {"at": [4.5, 63], "facing": 0, "y": -0.8, "note": "the middle of the dome"},
    "cantina band":        {"at": [-1.5, 66.5], "facing": 90, "y": -0.8},
    "cantina booth":       {"at": [10.5, 66.5], "facing": 270, "y": -0.8},
    "cantina tables":      {"at": [0.5, 59.5], "facing": 60, "y": -0.8},
}


def bay_places(bay):
    """The bay's stairs, floor and the Falcon's ramp from plan.json's bay record."""
    cx, cz = bay["centre"]
    r, d = bay["radius"], bay["depth"]
    f = math.radians(bay["stairs"][0]["facing"]) if bay.get("stairs") else math.radians(90)
    ux, uz = math.sin(f), math.cos(f)
    run = 11.0  # ours: 6 m at 0.18 m risers and 0.28 m treads is 9.3 m, plus a landing
    return {
        "bay 94 stairs top":  {"at": [round(cx + ux * (r - 0.5), 2), round(cz + uz * (r - 0.5), 2)], "facing": bay["stairs"][0]["facing"] if bay.get("stairs") else 90},
        "bay 94 stairs foot": {"at": [round(cx + ux * (r - 0.5 - run), 2), round(cz + uz * (r - 0.5 - run), 2)], "y": -d, "facing": 270},
        "bay 94 ramp foot":   {"at": [cx + 7, cz - 3], "y": -d, "facing": 60},
        "falcon ramp top":    {"at": [cx + 4, cz - 5.5], "y": -d + 1.5, "facing": 60},
        "bay 94 floor":       {"at": [cx, cz + 10], "y": -d, "facing": 180},
    }


# ---------------------------------------------------------------- sources
FILM = "film"
DB = "databank"
LEG = "legends"
OURS = "ours"

# Model files that already exist and may be used (free licences only; nothing
# taken from a game's files). Paths starting "repo:" are in tilakpatell.com.
HAVE = {
    "r2d2": "repo:public/models/galaxy/surface/r2d2.glb (CC BY 4.0, ThisIsntAPerson, Sketchfab)",
    "c3po": "repo:public/models/galaxy/surface/c3po.glb (CC BY 4.0, Telkar5, Sketchfab 'C-3PO Weight Shift', has a clip)",
    "luke": "repo:public/models/galaxy/crew/luke.glb (CC BY 4.0, fhfhhf, Sketchfab 'FB Luke Skywalker')",
    "jawa": "repo:public/models/galaxy/surface/jawa.glb (CC BY 4.0, michael50, Sketchfab 'SM_jawa')",
    "dewback": "repo:public/models/galaxy/surface/dewback.glb (CC BY 4.0, michael50); repo:public/models/gen3d/tatooine-dewback.glb (Meshy 7.5, 4K)",
    "ronto": "repo:public/models/galaxy/surface/ronto.glb (CC BY 4.0, michael50)",
    "eopie": "repo:public/models/galaxy/surface/eopie.glb (CC BY 4.0, michael50)",
    "gonk": "repo:public/models/galaxy/surface/gonk.glb (CC BY 4.0, Alana G)",
    "mousedroid": "repo:public/models/galaxy/surface/mousedroid.glb (CC BY 4.0, Ioana Oprisan)",
    "falcon": "repo:public/models/universe/arrivals/falcon.glb and repo:public/models/galaxy/lod/falcon.glb (both CC BY 4.0, Johnson Martin, Sketchfab)",
    "vaporator": "M/models/vaporator/ (models lane, in work); repo:public/models/tatooine/vaporator.glb (CC BY 4.0, tegnemaskin)",
}
MESHY = "a Meshy stand-in only, from a film still; too soft for the near shots"

# Let a few clips serve many: near-duplicates fold into one.
MERGE = {
    "tinker": "kneel_work", "squat_work": "kneel_work",
    "carry_back": "carry", "carry_shoulder": "carry",
    "pour": "pour_serve", "bar_serve": "pour_serve",
    "droid_3po_idle": "idle_stand", "droid_r2_idle": "droid_r2", "droid_r2_roll": "droid_r2",
    "ronto_idle": "ronto_walk", "jabba_move": "jabba_loop", "jabba_talk": "jabba_loop",
    "droid_idle": "idle_stand",
}
# Which skeleton each clip is made on. Humanoid clips retarget to Jawas and the
# biped aliens; the rest need their own rig.
RIG = {"droid_3po_walk": "humanoid, stiff", "droid_r2": "R2 unit", "dewback_idle": "dewback", "dewback_walk": "dewback",
       "ronto_walk": "ronto", "gonk_waddle": "GNK droid", "mouse_scurry": "mouse droid", "jabba_loop": "Hutt"}


def person(id, at, facing, who, height, hsrc, does, clips, holds=(), exists=None, need=1, note=None, count=1):
    clips = list(dict.fromkeys(MERGE.get(c, c) for c in clips))
    p = {
        "id": id, "at": at, "facing": facing, "who": who, "height": height,
        "does": does, "clips": list(clips), "holds": list(holds),
        "source": hsrc, "exists": exists, "need": need,
    }
    if count != 1:
        p["count"] = count
    if note:
        p["note"] = note
    return p


def people():
    P = []
    a = P.append
    # The crew (their way is the last entry)
    a(person("luke", "crew way", 0, "Luke Skywalker, farm tunic, sand-coloured", 1.75, FILM + ": Mark Hamill, 1.75 m",
             "walks the crew's way; at the bar is threatened by Ponda Baba", ["walk", "stairs_up", "stairs_down", "idle_stand", "lean_bar"],
             [], HAVE["luke"] + "; likeness not checked", 1))
    a(person("ben", "crew way", 0, "Ben Kenobi, brown Jedi cloak over cream robes", 1.77, FILM + ": Alec Guinness, 1.77 m",
             "walks the crew's way, hood down; at the bar draws his lightsaber", ["walk", "stairs_up", "stairs_down", "idle_stand", "lean_bar"],
             ["lightsaber hilt on belt"], None, 1))
    a(person("han", "bay 94 ramp foot", 210, "Han Solo, white shirt, black vest, gun belt", 1.85, FILM + ": Harrison Ford, 1.85 m",
             "meets the crew at the cantina booth, then walks back down to the ship", ["walk", "stairs_down", "stairs_up", "idle_stand", "sit_talk"],
             ["DL-44 blaster pistol in holster"], None, 1))
    a(person("chewbacca", "bay 94 ramp foot", 210, "Chewbacca, Wookiee, bandolier", 2.28, FILM + ": Peter Mayhew 2.21 m plus the suit's head; Wookieepedia, canon: 2.28 m",
             "with Han; walks the crew's way", ["walk", "stairs_up", "stairs_down", "idle_stand"],
             ["bowcaster on the back", "bandolier"], None, 1, note="fur is the hardest surface in the town: groom guides, not a texture"))
    a(person("c3po", "cantina square", 330, "C-3PO, gold protocol droid, sand-scuffed", 1.75, FILM + ": Anthony Daniels in the suit, about 1.75 m (Wookieepedia, canon: 1.67 m)",
             "walks the crew's way as far as the cantina door, then waits outside by the speeder", ["droid_3po_walk", "droid_3po_idle", "stairs_up", "stairs_down"],
             [], HAVE["c3po"], 1))
    a(person("r2d2", "cantina square", 330, "R2-D2, blue and white astromech, dusty", 1.09, FILM + ": the film's R2 unit, 1.09 m",
             "rolls the crew's way to the cantina door and waits with C-3PO", ["droid_r2_roll", "droid_r2_idle"],
             [], HAVE["r2d2"], 1, note="needs a ramp beside the bay stairs, or is carried: on screen he never climbs stairs"))
    # The checkpoint
    for i, (f, d) in enumerate([(180, "on guard at the checkpoint, rifle at port arms"),
                                (190, "questions the speeder's driver, leaning in ('these aren't the droids')"),
                                (160, "on guard, looking down the road"),
                                (200, "turns to wave the speeder on")]):
        a(person(f"trooper_{i+1}", "checkpoint", f, "Imperial sandtrooper: white armour, dusty, orange or black shoulder pauldron, backpack", 1.83,
                 LEG + ": stormtrooper 1.83 m", d, ["idle_guard", "talk_gesture", "walk"] if i == 1 else ["idle_guard", "walk"],
                 ["E-11 blaster rifle"], None, 1, note="one model; dirt and pauldron colour vary"))
    for i in range(2):
        a(person(f"dewback_rider_{i+1}", "checkpoint", 170 + 20 * i, "sandtrooper riding a dewback", 1.83, LEG + ": stormtrooper 1.83 m",
                 "sits a dewback beside the road, scanning the crowd", ["ride_sit"], ["E-11 blaster rifle", "reins"], None, 1))
        a(person(f"dewback_{i+1}", "checkpoint", 170 + 20 * i, "dewback, a large grey-green desert reptile with saddle and tack", 2.0,
                 DB + ": 2.0 m high, 5.5 m long", "stands, shifts its weight, swings its head; ridden", ["dewback_idle", "dewback_walk"],
                 ["saddle", "saddle bags"], HAVE["dewback"], 1))
    a(person("trooper_patrol_1", "main street", 0, "sandtrooper on patrol", 1.83, LEG + ": stormtrooper 1.83 m",
             "walks the street in a pair, checking doors ('search the area')", ["walk", "idle_guard"], ["E-11 blaster rifle"], None, 1, count=2))
    # The street
    a(person("ronto", "ronto lane", 0, "ronto, a tall pack beast, laden", 4.5, DB + ": 4.5 m high, 6.5 m long",
             "walks the lane slowly under a load of packs, startles at a swoop", ["ronto_walk", "ronto_idle"], ["pack frame", "bundles", "jars"], HAVE["ronto"], 1))
    for i in range(2):
        a(person(f"jawa_rider_{i+1}", "ronto lane", 0, "Jawa riding the ronto", 1.0, "canon (sizes.json jawa): about 1.0 m, 0.9 to 1.2",
                 "rides the ronto, holding a strap", ["ride_sit"], [], HAVE["jawa"], 1))
    a(person("jawa_speeder", "cantina square", 300, "Jawa, brown hooded robe, glowing eyes", 1.0, "canon (sizes.json jawa): about 1.0 m",
             "pokes at the parked landspeeder's engine while the crew is inside", ["tinker", "idle_stand"], ["small tool"], HAVE["jawa"], 1))
    for i in range(3):
        a(person(f"jawa_trader_{i+1}", "market north", 270, "Jawa trader", 1.0, "canon (sizes.json jawa): about 1.0 m",
                 ["haggles over a droid head, gesturing", "carries a bundle of scrap on its back", "squats by the blanket of parts"][i],
                 [["talk_gesture", "idle_stand"], ["carry_back", "walk"], ["squat_work"]][i],
                 [["droid head"], ["scrap bundle"], ["ionisation blaster"]][i], HAVE["jawa"], 2))
    a(person("garindan", "garindan corner", 90, "Garindan, a Kubaz spy: dark robes, hood, trunk-like snout, goggles", 1.85, LEG + ": 1.85 m",
             "watches the crew go by, talks into a comlink, follows them to the bay door", ["comlink_talk", "walk", "idle_stand"], ["comlink"], None, 1))
    a(person("dealer", "speeder lot", 270, "the used-speeder dealer: a Vuvrian with a large bulbous head, robes", 1.5, OURS + ": by eye beside Luke in the film, check against a still",
             "haggles over Luke's speeder, waves a hand at the price", ["talk_gesture", "idle_stand"], ["data pad"], None, 2))
    a(person("vendor", "market", 90, "market vendor, human, layered sun-faded robes and head wrap", 1.72, OURS,
             "haggles with a customer over a jar, hands moving", ["talk_gesture", "idle_stand"], ["clay jar"], None, 1))
    a(person("customer", "market", 270, "customer, human, desert cloak", 1.78, OURS,
             "haggles, shakes head, points at another jar", ["talk_gesture", "idle_stand"], ["coin pouch"], None, 1))
    a(person("porter", "market", 0, "porter, human, bare forearms, head wrap", 1.75, OURS,
             "carries a tall jar on the shoulder from the market to the water seller", ["carry_shoulder", "walk"], ["tall clay jar"], None, 1))
    a(person("water_seller", "water seller", 270, "water seller, human, old, robes", 1.68, OURS,
             "pours water from a jug into a customer's flask", ["pour", "idle_stand"], ["metal jug", "drum of water"], None, 2))
    a(person("mechanic", "garage", 90, "mechanic, human, grease-stained overalls and goggles on the forehead", 1.80, OURS,
             "kneels by a speeder on blocks with its engine cowl off, working with a wrench", ["kneel_work", "idle_stand"], ["pipe wrench", "blowtorch"], None, 2))
    a(person("mechanic_droid", "garage", 270, "a battered labour droid passing parts (a WED treadwell or a small binary-load-lifter type)", 1.5, OURS,
             "holds up a part for the mechanic", ["droid_idle"], ["engine part"], None, 3))
    a(person("sweeper", "cantina square", 180, "woman, human, plain robe and shawl", 1.65, OURS,
             "sweeps sand out of her doorway into the street", ["sweep"], ["broom"], None, 1))
    a(person("sleeper_1", "shade wall", 90, "old man, human, hood over the face", 1.75, OURS,
             "asleep sitting against the wall in the shade", ["sleep_sit"], ["walking stick"], None, 2))
    a(person("sleeper_2", "shade wall", 90, "a Jawa curled up asleep", 1.0, "canon (sizes.json jawa): about 1.0 m",
             "asleep curled against a crate in the shade", ["sleep_sit"], [], HAVE["jawa"], 3))
    a(person("gonk", "main street", 0, "GNK power droid, a walking box on two short legs", 1.1, LEG + ": about 1.1 m",
             "waddles slowly along the street", ["gonk_waddle"], [], HAVE["gonk"], 2))
    a(person("mouse_droid", "bay 94 floor", 0, "MSE-6 mouse droid", 0.25, LEG + ": 0.25 m high, 0.5 m long",
             "zips across the bay floor and turns away", ["mouse_scurry"], [], HAVE["mousedroid"], 3))
    a(person("swoop_rider", "ronto lane", 180, "swoop rider, human, flight goggles", 1.78, OURS,
             "rides a swoop down the lane, swerving past the ronto", ["ride_sit"], ["swoop bike"], None, 3))
    # The cantina
    a(person("wuher", "cantina bar", 180, "Wuher, the bartender, human, grubby apron", 1.80, OURS + ": by eye beside Luke",
             "wipes a glass, says 'we don't serve their kind here'", ["bar_serve", "idle_stand", "talk_gesture"], ["glass", "rag"], None, 1))
    for i, inst in enumerate(["Kloo horn", "Kloo horn", "Fanfar", "Fizzz (clarinet-like)", "Ommni box (drum)", "Bandfill (Kloo horn)", "Gasan string drum"]):
        a(person(f"band_{i+1}", "cantina band", 120, "Bith musician of Figrin D'an and the Modal Nodes: large bald head, black eyes, dark suit", 1.80,
                 LEG + ": Bith about 1.8 m", f"plays the {inst}" + (", leads the band (Figrin D'an)" if i == 0 else ""),
                 ["band_play"], [inst], None, 1, note="one model, seven times; the clip is one loop with the hands per instrument"))
    a(person("greedo", "cantina booth", 270, "Greedo, Rodian bounty hunter, green skin, spined head, vest", 1.73, LEG + ": 1.73 m",
             "sits in the booth across from Han with his blaster on him", ["sit_talk"], ["DT-12 blaster pistol"], None, 1))
    a(person("ponda_baba", "cantina bar", 210, "Ponda Baba, Aqualish: tusked face, heavy coat", 1.70, LEG + ": 1.70 m",
             "shoves Luke at the bar", ["lean_bar", "talk_gesture"], ["drink"], None, 1))
    a(person("evazan", "cantina bar", 150, "Dr Evazan, human, scarred face, dark coat", 1.73, OURS + ": by eye beside Luke",
             "threatens Luke at the bar", ["lean_bar", "talk_gesture"], ["drink", "blaster pistol"], None, 1))
    a(person("momaw_nadon", "cantina tables", 60, "Momaw Nadon, Ithorian ('Hammerhead'): long curved head, robes", 1.95, LEG + ": about 1.9 to 2.0 m",
             "sits at a table, drinking", ["sit_drink"], ["drink"], None, 2))
    a(person("muftak", "cantina tables", 240, "Muftak, Talz: white fur, four eyes", 2.10, LEG + ": 2.1 m",
             "stands by the wall", ["idle_stand"], [], None, 2))
    a(person("kabe", "cantina tables", 240, "Kabe, Chadra-Fan: small, bat-like", 1.0, LEG + ": about 1.0 m",
             "sits beside Muftak, sipping", ["sit_drink"], ["drink"], None, 3))
    a(person("lak_sivrak", "cantina tables", 80, "Lak Sivrak, Shistavanen: wolf-like face, flight jacket", 1.80, LEG + ": about 1.8 m",
             "sits drinking", ["sit_drink"], ["drink"], None, 2))
    a(person("tonnika_sisters", "cantina tables", 200, "the Tonnika sisters, two human women, high-collared gowns", 1.70, OURS,
             "sit together, talking", ["sit_talk"], ["drinks"], None, 3, count=2))
    a(person("cantina_jawas", "cantina tables", 300, "two Jawas at a table", 1.0, "canon (sizes.json jawa): about 1.0 m",
             "sit side by side, drinking", ["sit_drink"], ["drinks"], HAVE["jawa"], 3, count=2))
    a(person("patrons", "cantina tables", 0, "four more patrons from the film's crowd: a Snivvian ('Snaggletooth'), a Duros, a Rodian, a horned Devaronian", 1.75, OURS,
             "drink, talk, watch the fight at the bar", ["sit_drink", "sit_talk", "lean_bar"], ["drinks"], None, 3, count=4))
    # Bay 94, the Special Edition scene
    a(person("jabba", "bay 94 floor", 330, "Jabba the Hutt, as in the Special Edition", 1.75, "canon (Wookieepedia): 3.9 m long; 1.75 m at the head is ours",
             "slithers across the bay floor to the Falcon to talk to Han", ["jabba_move", "jabba_talk"], [], None, 3))
    a(person("boba_fett", "bay 94 floor", 330, "Boba Fett, Mandalorian armour", 1.83, FILM + ": Jeremy Bulloch, 1.83 m",
             "walks behind Jabba, turns to look at the camera", ["walk", "idle_stand"], ["EE-3 carbine"], None, 3))
    a(person("bay_troopers", "bay 94 gate", 180, "stormtroopers bursting into the bay", 1.83, LEG + ": stormtrooper 1.83 m",
             "run in at the stairs top and fire down at the Falcon", ["run", "fire_rifle"], ["E-11 blaster rifle"], None, 3, count=2))
    return P


def things():
    T = []

    def t(id, name, count, size, where, exists, reference, need, size_source, note=None):
        r = {"id": id, "name": name, "count": count, "size": size, "where": where,
             "exists": exists, "reference": reference, "need": need, "size_source": size_source}
        if note:
            r["note"] = note
        T.append(r)

    S = "M/town/scans/"
    # need 1: what the crew walks past and touches
    t("landspeeder_x34", "Luke's X-34 landspeeder: open cockpit, three round turbines, one cowl missing", 1, [1.9, 1.0, 3.4],
      ["checkpoint", "cantina square", "speeder lot"], None, "A New Hope, the checkpoint and the speeder outside the cantina", 1,
      "canon (sizes.json landspeeder_x34): 3.4 m long, 1.9 m wide, 1.0 m high, floats 0.5 m up",
      "no free model: the site's own is from a game, so it is not used")
    t("falcon", "Millennium Falcon, landed, ramp down", 1, [25.6, 8.3, 34.75], ["bay 94 floor"], HAVE["falcon"],
      "A New Hope, Docking Bay 94", 1, "canon (sizes.json millennium_falcon): 34.75 m long; width 25.6 m and height 8.3 m are legends",
      "the free model is fine at 50 m; the ramp, landing legs and underside need detail for the crew's first steps")
    t("bay94_stairs", "bay 94 stair flights from the rim down to the floor, with landings and a pipe handrail", 2, [1.6, 6.0, 11.0],
      ["bay 94 stairs top", "bay 94 stairs foot"], None, "A New Hope, the troopers run down into the bay", 1,
      OURS + ": 6 m drop (sizes.json docking_bay_94 depth), risers 0.18 m, treads 0.28 m")
    t("bay94_door", "the bay's street door: a thick-framed opening in the wall with a heavy door that slides aside", 1, [3.0, 3.2, 0.6],
      ["bay 94 gate"], None, "A New Hope, the crew enters the bay", 1, OURS + ": by eye beside the crew")
    t("bay94_fittings", "bay floor fittings: fuel hoses and hose reels, a power cart, floor drains and grates, cable runs, scorch marks", 12, [1.2, 1.0, 1.5],
      ["bay 94 floor"], S + "old_military_compressor (as the power cart), " + S + "propane_tank",
      "A New Hope, the Falcon's bay", 1, OURS)
    t("bay94_lights", "floodlights on short masts round the bay rim", 6, [0.6, 3.0, 0.6], ["bay 94 stairs top"], None,
      "A New Hope, Docking Bay 94", 2, OURS)
    t("door_house", "house door: a heavy metal sliding door, rounded corners, inside a deep plastered frame", 30, [1.1, 2.1, 0.15],
      ["every house front"], None, "A New Hope, the Mos Eisley street; Tunisian set doors at Ajim", 1, OURS + ": by eye beside a 1.8 m person")
    t("door_cantina", "the cantina's entry: a dark doorway in a blocky vestibule, steps down inside", 1, [1.6, 2.4, 1.2],
      ["cantina door"], None, "A New Hope, Luke and Ben enter the cantina", 1, OURS + ": by eye beside Ben")
    t("cantina_bar", "the cantina's bar: a long curved counter with taps and a dispenser behind", 1, [9.0, 1.1, 2.0],
      ["cantina bar"], None, "A New Hope, the cantina", 1, OURS)
    t("cantina_stools_tables", "cantina stools, small round tables and booths with curved seats", 18, [0.5, 0.75, 0.5],
      ["cantina tables", "cantina booth", "cantina bar"], S + "metal_stool_02 (stools only)", "A New Hope, the cantina", 1, OURS)
    t("band_instruments", "the band's instruments: Kloo horns, Fanfar, Fizzz, Ommni box, Gasan string drum", 7, [0.3, 0.7, 0.3],
      ["cantina band"], None, "A New Hope, Figrin D'an and the Modal Nodes", 1, OURS)
    t("blasters", "hand weapons: E-11 rifles (8), DL-44 (1), Greedo's DT-12 (1), Ben's lightsaber hilt (1), EE-3 (1)", 12, [0.1, 0.25, 0.5],
      ["held by the people"], None, "A New Hope", 1, LEG + ": E-11 about 0.45 m long; lightsaber hilt 0.28 m")
    t("droid_detector", "the droid detector beside the cantina door", 1, [0.3, 0.6, 0.2], ["cantina door"], None,
      "A New Hope, 'we don't serve their kind here'", 2, OURS)
    t("cloth_door", "cloth hung across doorways and windows, faded, frayed, moving a little in the wind", 12, [1.1, 2.0, 0.02],
      ["house fronts", "market"], None, "Tunisian medinas; Mos Espa in The Phantom Menace", 1, OURS, "Vellum in the wind, baked as a loop")
    t("awning_cloth", "cloth awnings on poles over stalls and doors, sun-bleached, patched", 14, [3.0, 2.4, 2.0],
      ["market", "water seller", "garage", "market north"], None, "Mos Espa market in The Phantom Menace; Djerba markets", 1, OURS, "Vellum, pinned to poles")
    t("stall", "market stall: pole frame, counter, hung goods", 4, [3.0, 2.6, 2.0], ["market"],
      "repo:public/models/tatooine/stall.glb (" + MESHY + ")", "Mos Espa market in The Phantom Menace", 1, OURS)
    t("jar_clay", "clay jars, tall and squat, plain and glazed, some cracked", 40, [0.4, 0.6, 0.4],
      ["market", "water seller", "door steps"], S + "ceramic_pot, ceramic_vase_01..04, antique_ceramic_vase_01, jug_01",
      "Poly Haven scans; Tunisian pottery", 1, "Poly Haven's measured sizes (credit.json)")
    t("crate_metal", "metal cargo crates, dented, paint worn to bare metal at the edges", 30, [1.0, 0.6, 0.6],
      ["bay 94 floor", "garage", "main street", "checkpoint"],
      "repo:public/models/galaxy/surface/rustycrate.glb, bevelcrate.glb (CC BY 4.0, tegnemaskin); " + S + "old_military_crate, ammo_box, metal_toolbox",
      "A New Hope, cargo in the bay and the street", 1, OURS)
    t("drum", "metal drums, rusted, sand-scoured", 20, [0.56, 0.88, 0.56], ["garage", "water seller", "bay 94 floor"],
      S + "Barrel_01 (use its oxide_grey maps, not the hazard ones), barrel_03, barrel_stove; repo:public/models/galaxy/surface/barrel.glb (CC BY 4.0, tegnemaskin)",
      "Poly Haven scans", 1, "Poly Haven's measured size")
    t("vaporator", "GX-8 moisture vaporator", 6, [0.6, 3.5, 0.6], ["roofs", "yards"], HAVE["vaporator"],
      "A New Hope, the Lars farm", 1, "canon (sizes.json moisture_vaporator): 3.5 m")
    t("pipe_wall", "pipes and conduits down walls and over doors, 8 to 15 cm, clamped, sand-scoured", 40, [0.12, 4.0, 0.12],
      ["house walls"], S + "modular_industrial_pipes_01", "A New Hope, the street walls", 1, OURS)
    t("vent_round", "round vents and ports set in walls", 30, [0.5, 0.5, 0.2], ["house walls", "cantina"], None,
      "A New Hope, the cantina's front", 1, OURS)
    # need 2: dressing of the district
    t("vent_box", "boxy roof and wall units: condensers, fans, cooling boxes", 25, [0.8, 0.6, 0.6], ["roofs"],
      S + "exterior_aircon_unit (repaint: sun-bleached, no logos)", "A New Hope, the rooftops", 2, "Poly Haven's measured size")
    t("antenna", "roof antennas: thin masts with crossbars, a few small dishes", 20, [0.6, 4.0, 0.6], ["roofs"], None,
      "A New Hope, the wide shot over Mos Eisley", 2, OURS)
    t("dish", "small dish antennas", 8, [0.7, 0.9, 0.5], ["roofs"], None, "A New Hope, the rooftops", 2, OURS)
    t("wall_box", "wall boxes, meters and junction boxes with cables", 20, [0.4, 0.6, 0.2], ["house walls"],
      S + "utility_box_01, utility_box_02, power_box_01", "Poly Haven scans", 2, "Poly Haven's measured size")
    t("cables", "cables slung between walls and roofs", 20, [0.03, 0.03, 6.0], ["between houses"], S + "modular_electric_cables",
      "Poly Haven scan", 2, OURS)
    t("water_tank", "water tanks on pads with pipes", 4, [1.8, 2.2, 1.8], ["yards", "water seller"],
      "repo:public/models/tatooine/tanks.glb (" + MESHY + ")", "A New Hope, the Lars farm", 2, OURS)
    t("tools", "mechanic's tools: pipe wrench, adjustable wrench, sledgehammer, crowbar, blowtorch, tool chest, oil cans", 12, [0.1, 0.1, 0.4],
      ["garage", "bay 94 floor"], S + "pipe_wrench, adjustable_wrench, sledgehammer_01, crowbar_01, brass_blowtorch, metal_tool_chest, small_oil_can_01, oil_tin, can_rusted",
      "Poly Haven scans", 2, "Poly Haven's measured sizes")
    t("brooms", "brooms of bundled fibre", 3, [0.3, 1.4, 0.1], ["cantina square", "house doors"], S + "wooden_broom", "Poly Haven scan", 2, "Poly Haven's measured size")
    t("pots_metal", "brass and tin pots and jugs, hung or stacked as goods", 12, [0.25, 0.3, 0.25], ["market", "water seller"],
      S + "brass_pot_01, metal_jug", "Poly Haven scans", 2, "Poly Haven's measured sizes")
    t("baskets", "woven baskets of goods", 10, [0.5, 0.35, 0.5], ["market"], S + "wicker_basket_02", "Poly Haven scan; Mos Espa market", 2, "Poly Haven's measured size")
    t("jerrycan", "fuel and water cans", 8, [0.35, 0.47, 0.17], ["garage", "bay 94 floor"], S + "metal_jerrycan", "Poly Haven scan", 2, "Poly Haven's measured size")
    t("rack", "metal shelving racks in the garage and bay", 3, [1.0, 1.8, 0.45], ["garage", "bay 94 floor"], S + "worn_metal_rack", "Poly Haven scan", 2, "Poly Haven's measured size")
    t("bin", "metal bins of rubbish", 4, [0.5, 0.7, 0.5], ["main street"], S + "metal_trash_can", "Poly Haven scan", 2, "Poly Haven's measured size")
    t("speeder_parked", "other parked landspeeders, older and plainer than Luke's", 4, [2.0, 1.1, 4.2], ["speeder lot", "main street"], None,
      "A New Hope, the speeder lot and the street", 2, OURS)
    t("speeder_truck", "A-A5 heavy speeder truck", 1, [3.0, 3.0, 9.0], ["main street"],
      "repo:public/models/galaxy/surface/speedertruck.glb (CC BY 4.0, LarsH.)", "Rogue One, Jedha; seen on Tatooine in later shows", 2, OURS)
    t("garage_speeder", "a speeder on blocks with its cowl off and its engine showing", 1, [1.8, 1.2, 3.8], ["garage"], None,
      "A New Hope, street; ours", 2, OURS)
    t("droid_parts", "droid parts for sale: heads, arms, a torso, wires, on a blanket", 15, [0.3, 0.3, 0.3], ["market north"], None,
      "A New Hope, the Jawas' sale at the farm", 2, OURS)
    t("tack", "dewback saddles and tack, ronto pack frame and bundles", 3, [1.5, 1.0, 2.0], ["checkpoint", "ronto lane"], None,
      "A New Hope, the dewbacks", 2, OURS)
    t("signs", "signs in Aurebesh on walls and over shops, faded and chipped (original designs)", 10, [1.2, 0.5, 0.05],
      ["house fronts"], None, "A New Hope, the street", 2, OURS, "original text, as the site's rule asks")
    t("lamps", "wall lamps and small round lights by doors", 10, [0.2, 0.3, 0.2], ["house doors", "cantina"], None,
      "A New Hope, the street at dusk", 2, OURS)
    t("tarp", "tarps over cargo piles, roped down", 8, [2.0, 1.0, 2.0], ["bay 94 floor", "garage"], None, "ours", 2, OURS, "Vellum, then frozen")
    t("scrap_heap", "heaps of scrap against walls", 6, [3.0, 1.5, 2.0], ["back lanes"], "repo:public/models/tatooine/junk.glb (" + MESHY + ")",
      "ours", 2, OURS)
    t("drinks", "glasses, mugs and bottles at the bar and tables", 40, [0.08, 0.15, 0.08], ["cantina bar", "cantina tables"], None,
      "A New Hope, the cantina", 2, OURS)
    t("stools_street", "stools by stalls and doors", 8, [0.35, 0.5, 0.35], ["market", "garage"], S + "metal_stool_02", "Poly Haven scan", 2, "Poly Haven's measured size")
    # need 3
    t("swoop", "swoop bike", 2, [1.2, 1.2, 4.0], ["ronto lane", "garage"], "repo:public/models/galaxy/surface/swoop.glb (source not credited: check first)",
      "A New Hope Special Edition, the street", 3, OURS)
    t("hitching_post", "posts to tie a dewback or eopie to", 2, [0.3, 1.2, 0.3], ["checkpoint"], None, "ours", 3, OURS)
    t("bay94_gantry", "a gantry crane over part of the bay floor", 1, [12.0, 7.0, 2.0], ["bay 94 floor"], None, "ours", 3, OURS)
    return T


# ---------------------------------------------------------------- the crew's way
CREW_WAY = [
    ("falcon ramp top", None),
    ("bay 94 ramp foot", None),
    ("bay 94 stairs foot", None),
    ("bay 94 stairs top", None),
    ("bay 94 gate", None),
    ("bay-lane", [-26, 43]),
    ("bay-lane", [-16, 40]),
    ("cantina square", None),
    ("cantina door", None),
    ("cantina entry steps", None),
    ("cantina bar", None),
]


def place_xyz(name, at, places):
    if at is None:
        p = places[name]
        return [p["at"][0], p.get("y", 0.0), p["at"][1]]
    return [at[0], 0.0, at[1]]


def crew_way(places):
    out = [place_xyz(n, a, places) for n, a in CREW_WAY]
    names = [n for n, _ in CREW_WAY]
    there = sum(math.dist(out[i], out[i + 1]) for i in range(len(out) - 1))
    pts = out + out[-2::-1]
    nm = names + names[-2::-1]
    return {
        "id": "crew_way", "who": "Luke, Ben, C-3PO and R2-D2 (to the cantina door); Han and Chewbacca (the way back)",
        "does": "down the Falcon's ramp in Docking Bay 94, up the stairs, along the street, into the cantina and back",
        "at": "bay 94 ramp foot", "facing": 0, "height": None,
        "path_names": nm,
        "path": [[round(p[0], 2), round(p[1], 2), round(p[2], 2)] for p in pts],
        "path_note": "points are [x east, y up, z north]; y is the walking level, the bay floor at -6",
        "length_m": round(2 * there, 1), "one_way_m": round(there, 1),
        "time_s": round(2 * there / WALK, 1), "pace_m_s": WALK,
        "clips": ["walk", "stairs_up", "stairs_down", "droid_r2", "droid_3po_walk"],
        "holds": [], "source": OURS + ": the route follows A New Hope's order of places; the distances are plan.json's",
    }


def inside_poly(x, z, poly):
    c = False
    for i in range(len(poly)):
        x1, z1 = poly[i]; x2, z2 = poly[(i + 1) % len(poly)]
        if (z1 > z) != (z2 > z) and x < x1 + (z - z1) * (x2 - x1) / (z2 - z1):
            c = not c
    return c


def check_places(places, plan):
    """Names any outdoor place that falls inside a house (the cantina's own rooms are meant to)."""
    bad = []
    for k, v in places.items():
        for h in plan.get("houses", []):
            if inside_poly(v["at"][0], v["at"][1], h["footprint"]) and not (k.startswith("cantina ") and h["id"].startswith("cantina")):
                bad.append((k, h["id"]))
    for k, h in bad:
        print("inside a house:", k, h)
    return bad


def load_plan(town):
    p = os.path.join(town, "plan.json")
    if not os.path.exists(p):
        return None
    with open(p, encoding="utf8") as f:
        return json.load(f)


def main():
    town = sys.argv[1] if len(sys.argv) > 1 else "C:/Users/tilak/tatooine-master/town"
    plan = load_plan(town)
    if not plan:
        raise SystemExit("plan.json is not there yet: the places are set against it")
    places = {}
    for pl in plan.get("places", []):
        places[pl["name"]] = {"at": pl["at"], "facing": pl.get("facing", 0), "from": "plan.json"}
    bay = next((b for b in plan.get("bays", []) if b["id"] in ("bay-94", "bay94", "docking-bay-94")), None)
    if bay:
        for k, v in bay_places(bay).items():
            places.setdefault(k, dict(v, **{"from": "plan.json bay " + bay["id"] + ", worked out"}))
    for k, v in OUR_PLACES.items():
        places.setdefault(k, dict(v, **{"from": "ours, on plan.json's streets"}))
    inside = check_places(places, plan)
    P = people()
    way = crew_way(places)
    P.append(way)
    T = things()

    # clips: which serve how many
    uses = {}
    for p in P:
        if p["id"] == "crew_way":
            continue
        n = p.get("count", 1)
        for c in p["clips"]:
            uses[c] = uses.get(c, 0) + n
    heads = sum(p.get("count", 1) for p in P if p["id"] != "crew_way")

    os.makedirs(os.path.join(town, "work"), exist_ok=True)
    with open(os.path.join(town, "people.json"), "w", encoding="utf8") as f:
        json.dump(P, f, indent=1, ensure_ascii=False)
    with open(os.path.join(town, "things.json"), "w", encoding="utf8") as f:
        json.dump(T, f, indent=1, ensure_ascii=False)
    with open(os.path.join(town, "work", "cast-places.json"), "w", encoding="utf8") as f:
        json.dump({"note": "the place names people.json uses, with where each comes from", "places": places}, f, indent=1)
    write_orders(town, P, T, uses, heads, way, places)
    print("people", heads, "entries", len(P), "things", len(T), "clips", len(uses), "crew way", way["length_m"], "m", way["time_s"], "s")


def write_orders(town, P, T, uses, heads, way, places):
    L = []
    w = L.append
    w("# Mos Eisley, first district: what to make")
    w("")
    w("For the lane that makes the models. Written by tat-town from `town/people.json` and `town/things.json` (made by `scripts/houdini/world/town/cast.py`). "
      "Sizes are in metres; each says where it comes from, in this order of trust: the film as seen (for a costume, the actor), the Databank, Legends, ours. "
      "Need 1 is what the crew walks past and touches in the first shots; 2 fills the district; 3 can wait.")
    w("")
    w("The bar for all of it: photographs, not wax. Real scale, real wear (sand in every seam, paint worn back to metal on edges, sun-bleached cloth), "
      "4K maps or better, and nothing smooth that should be rough. A model that exists here is a starting point, not a finished thing: say when it is not good enough.")
    w("")
    w(f"## People, droids and animals ({heads} in all)")
    w("")
    w("| need | id | who | height (m) | source of the height | where | does | holds | clips | a model that exists |")
    w("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for p in sorted([p for p in P if p["id"] != "crew_way"], key=lambda p: (p["need"], p["id"])):
        n = p.get("count", 1)
        who = p["who"] + (f" (x{n})" if n > 1 else "")
        w(f"| {p['need']} | {p['id']} | {who} | {p['height']} | {p['source']} | {p['at']} | {p['does']} | {', '.join(p['holds']) or '-'} | {', '.join(p['clips'])} | {p['exists'] or 'none: make'} |")
    w("")
    w("## The crew's way")
    w("")
    w(f"Down the Falcon's ramp in Docking Bay 94, up the stairs, along the street, into the cantina and back: {way['length_m']} m there and back "
      f"({way['one_way_m']} m one way), {way['time_s']} s at {WALK} m a second ({way['time_s']/60:.1f} minutes). "
      "Points are [x east, y up, z north] from the middle of the first district; the bay floor is 6 m down.")
    w("")
    for n, p in zip(way["path_names"][: len(CREW_WAY)], way["path"][: len(CREW_WAY)]):
        w(f"- {n}: {p}")
    w("")
    ours = sorted(k for k, v in places.items() if not v["from"].startswith("plan.json"))
    w("Places come from `plan.json` where it names them (cantina door, cantina square, checkpoint, market, market north, bay 94 gate); the bay's stairs and floor are "
      "worked out from its bay record; these are ours, on its streets: " + ", ".join(ours) + ". All are in `town/work/cast-places.json`. Run `cast.py` again when the plan changes.")
    w("")
    w(f"## Clips ({len(uses)}, and how many figures each serves)")
    w("")
    w("| clip | serves | rig |")
    w("| --- | --- | --- |")
    for c, n in sorted(uses.items(), key=lambda x: -x[1]):
        w(f"| {c} | {n} | {RIG.get(c, 'humanoid')} |")
    w("")
    w("A few carry most of the town: `walk`, `idle_stand`, `idle_guard`, `talk_gesture`, `sit_drink` and `band_play`. The humanoid clips share one skeleton; "
      "the Jawas, the droids, the dewback, the ronto, Jabba and the mouse droid need their own.")
    w("")
    w(f"## Things ({len(T)} kinds, {sum(t['count'] for t in T)} pieces)")
    w("")
    w("| need | id | what | count | size w x h x d (m) | source of the size | where | exists | reference |")
    w("| --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for t in sorted(T, key=lambda t: (t["need"], t["id"])):
        sz = " x ".join(str(x) for x in t["size"])
        note = f" ({t['note']})" if t.get("note") else ""
        w(f"| {t['need']} | {t['id']} | {t['name']}{note} | {t['count']} | {sz} | {t['size_source']} | {', '.join(t['where'])} | {t['exists'] or 'none: make'} | {t['reference']} |")
    w("")
    w("## Downloaded for this list")
    w("")
    w("Poly Haven, CC0, glTF with 4K maps, each in `town/scans/<id>/` with its `credit.json` (page, author, licence, Poly Haven's measured size):")
    w("")
    scans = os.path.join(town, "scans")
    if os.path.isdir(scans):
        for d in sorted(os.listdir(scans)):
            c = os.path.join(scans, d, "credit.json")
            if os.path.exists(c) and json.load(open(c, encoding="utf8")).get("polycount"):
                with open(c, encoding="utf8") as f:
                    cr = json.load(f)
                sz = " x ".join(str(x) for x in (cr.get("real_size_m") or []))
                w(f"- `{d}`: {cr.get('title')}, by {cr.get('author')}, {sz} m, {cr.get('polycount')} polygons")
    w("")
    w("Not used, and why: the site's own landspeeder, stormtroopers, sandtroopers, Falcon (surface) and Jawa (bf2017) come from games; "
      "the XJ-6 airspeeder and the 'Viper droid' on Sketchfab are taken from games too. The Meshy stand-ins are named where they exist but none is good enough near the camera.")
    with open(os.path.join(town, "orders.md"), "w", encoding="utf8") as f:
        f.write("\n".join(L) + "\n")


if __name__ == "__main__":
    main()
