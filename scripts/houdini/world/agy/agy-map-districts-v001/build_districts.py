"""Build verified OpenUSD district assemblies, road network, and 55-place coverage audit.

Outputs strictly to C:\\Users\\tilak\\tatooine-master\\work\\agy-map-districts-v001\\
Zero edits to active Codex manager worktrees. Peak RAM kept well under 0.8 GiB.
Single-threaded BLAS/OpenUSD, mmap read-only terrain sampling.
"""
from __future__ import annotations

import ctypes
import ctypes.wintypes
import hashlib
import json
import math
import os
import random
import sys
from pathlib import Path
from typing import Any

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
os.environ["MKL_NUM_THREADS"] = "1"
os.environ["NUMEXPR_NUM_THREADS"] = "1"
os.environ["PXR_WORK_THREAD_LIMIT"] = "1"

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, Vt

MASTER = Path(r"C:\Users\tilak\tatooine-master")
OUT_DIR = MASTER / "work" / "agy-map-districts-v001"
PLANET_SCRIPTS = Path(
    r"C:\Users\tilak\src\tilakpatell.com\.claude\worktrees\tatooine-world-assembly\scripts\houdini\world\planet"
)
sys.path.insert(0, str(PLANET_SCRIPTS))
import cube  # type: ignore
import geo  # type: ignore

R_M = 5_232_500.0
ANCHOR_LAT = 33.6
ANCHOR_LON = 8.0
NEAR_N = 65536
NEAR_I0 = 37120
NEAR_J0 = 56064
NEAR_SIZE = 2560
GLOB_N = 4096

PROV_NAMES = {
    1: "reg",
    2: "sand_sea",
    3: "bedded_rock",
    4: "mountains",
    5: "salt_pan",
    6: "escarpment_badlands",
    7: "old_sea_floor",
}

# Verified on-disk asset catalog: (rel_path_from_MASTER, defaultPrim, minY, size_xyz, notes)
# Probed directly via Usd.Stage.Open in this session.
ASSET_CATALOG: dict[str, tuple[str, str, float, tuple[float, float, float], str]] = {
    # Hero models
    "anakin_home": ("models/anakin_home/anakin_home.usd", "/anakin_home", 0.0, (34.0, 7.8, 24.0), "static"),
    "bantha": ("models/bantha/bantha.usd", "/bantha", 0.0, (2.02, 2.52, 3.60), "static_skel0"),
    "bantha_ii_skiff": ("models/bantha_ii_skiff/bantha_ii_skiff.usd", "/bantha_ii_skiff", 0.0, (4.40, 2.60, 9.50), "static"),
    "bf_gamorrean_guard": ("models/bf_gamorrean_guard/bf_gamorrean_guard.usd", "/bf_gamorrean_guard", 0.0, (1.54, 1.78, 2.64), "rigged_skel1"),
    "bf_gonk": ("models/bf_gonk/bf_gonk.usd", "/bf_gonk", 0.0, (0.13, 1.02, 0.32), "rigged_skel1"),
    "bf_moisturevaporator_01": ("models/bf_moisturevaporator_01/bf_moisturevaporator_01.usd", "/bf_moisturevaporator_01", -0.38, (0.73, 3.88, 0.76), "static"),
    "bf_moisturevaporator_02": ("models/bf_moisturevaporator_02/bf_moisturevaporator_02.usd", "/bf_moisturevaporator_02", -0.64, (0.71, 3.73, 0.71), "static"),
    "bf_sandcrawler": ("models/bf_sandcrawler/bf_sandcrawler.usd", "/bf_sandcrawler", 0.0, (18.0, 20.0, 40.0), "static"),
    "bf_scurrier": ("models/bf_scurrier/bf_scurrier.usd", "/bf_scurrier", 0.0, (0.10, 0.34, 0.73), "rigged_skel1"),
    "bf_treadwell": ("models/bf_treadwell/bf_treadwell.usd", "/bf_treadwell", 0.0, (0.57, 0.94, 0.83), "rigged_skel1"),
    "bf_vaporator_01": ("models/bf_vaporator_01/bf_vaporator_01.usd", "/bf_vaporator_01", -0.14, (0.86, 2.84, 0.93), "static"),
    "boulder1": ("models/boulder1/boulder1.usd", "/boulder1", -0.25, (3.20, 3.32, 3.09), "rock"),
    "boulder2": ("models/boulder2/boulder2.usd", "/boulder2", -0.40, (6.00, 3.67, 4.62), "rock"),
    "dewback": ("models/dewback/dewback.usd", "/dewback", 0.0, (1.14, 1.36, 3.00), "static_skel0_anim_separate"),
    "gx8": ("models/gx8/gx8.usd", "/gx8", 0.0, (1.02, 2.70, 0.95), "static"),
    "homestead": ("models/homestead/homestead.usd", "/homestead", 0.0, (6.42, 3.53, 7.20), "static"),
    "jawa": ("models/jawa/jawa.usd", "/jawa", 0.0, (0.60, 1.00, 0.25), "static_skel0"),
    "khetanna": ("models/khetanna/khetanna.usd", "/khetanna", 0.0, (21.30, 20.00, 30.00), "static"),
    "krayt": ("models/krayt/krayt.usd", "/krayt", -0.78, (23.08, 6.79, 30.00), "static"),
    "person_farmer": ("models/person_farmer/person_farmer.usd", "/World", 0.0, (0.69, 1.80, 0.36), "static_skel0"),
    "person_townsfolk_b": ("models/person_townsfolk_b/person_townsfolk_b.usd", "/World", 0.0, (0.69, 1.80, 0.37), "static_skel0"),
    "person_townsfolk_c": ("models/person_townsfolk_c/person_townsfolk_c.usd", "/World", 0.0, (0.71, 1.80, 0.49), "static_skel0"),
    "podengine": ("models/podengine/podengine.usd", "/podengine", -0.35, (7.00, 3.37, 3.58), "static"),
    "sandstone_01": ("models/sandstone-01/sandstone-01.usd", "/sandstone_01", -0.3, (4.0, 2.5, 4.0), "rock"),
    "sarlacc": ("models/sarlacc/sarlacc.usd", "/sarlacc", -2.24, (11.80, 5.48, 11.80), "static"),
    "talus1": ("models/talus1/talus1.usd", "/talus1", -0.20, (6.74, 0.85, 4.80), "rock"),
    "talus2": ("models/talus2/talus2.usd", "/talus2", -0.15, (4.00, 0.83, 3.34), "rock"),
    "tusken_female": ("models/tusken_female/tusken_female.usd", "/tusken_female", 0.0, (0.98, 1.68, 0.35), "static_skel0"),
    "tusken_raider": ("models/tusken_raider/tusken_raider.usd", "/tusken_raider", -0.23, (1.53, 2.36, 0.60), "rigged_skel1"),
    "tuskshelter": ("models/tuskshelter/tuskshelter.usd", "/tuskshelter", 0.0, (4.74, 3.44, 5.50), "static"),
    "tusktent": ("models/tusktent/tusktent.usd", "/tusktent", 0.0, (5.16, 2.68, 5.50), "static"),
    "vaporator": ("models/vaporator/vaporator.usd", "/vaporator", 0.0, (0.49, 2.70, 0.49), "static"),
    # Town kit (300k-face PBR textured USD buildings)
    "anchor_cantina": ("town/kit/anchor_cantina/anchor_cantina.usd", "/anchor_cantina", 0.0, (15.0, 6.0, 12.0), "kit"),
    "anchor_cistern": ("town/kit/anchor_cistern/anchor_cistern.usd", "/anchor_cistern", 0.0, (13.0, 4.0, 11.0), "kit"),
    "anchor_garage": ("town/kit/anchor_garage/anchor_garage.usd", "/anchor_garage", 0.0, (20.0, 5.0, 15.0), "kit"),
    "anchor_house": ("town/kit/anchor_house/anchor_house.usd", "/anchor_house", 0.0, (8.0, 5.0, 7.0), "kit"),
    "anchor_shed": ("town/kit/anchor_shed/anchor_shed.usd", "/anchor_shed", 0.0, (30.0, 7.0, 15.0), "kit"),
    "anchor_store": ("town/kit/anchor_store/anchor_store.usd", "/anchor_store", 0.0, (15.0, 5.0, 10.0), "kit"),
    "arena_bridge": ("town/kit/arena_bridge/arena_bridge.usd", "/arena_bridge", 0.0, (70.0, 18.0, 8.0), "kit"),
    "arena_stand": ("town/kit/arena_stand/arena_stand.usd", "/arena_stand", 0.0, (30.0, 15.0, 25.0), "kit"),
    "arena_tower": ("town/kit/arena_tower/arena_tower.usd", "/arena_tower", 0.0, (10.0, 30.0, 10.0), "kit"),
    "bestine_cantina": ("town/kit/bestine_cantina/bestine_cantina.usd", "/bestine_cantina", 0.0, (20.0, 6.0, 15.0), "kit"),
    "bestine_capitol": ("town/kit/bestine_capitol/bestine_capitol.usd", "/bestine_capitol", 0.0, (40.0, 14.0, 30.0), "kit"),
    "entha_casino": ("town/kit/entha_casino/entha_casino.usd", "/entha_casino", 0.0, (25.0, 10.0, 20.0), "kit"),
    "entha_hub": ("town/kit/entha_hub/entha_hub.usd", "/entha_hub", 0.0, (16.0, 9.0, 16.0), "kit"),
    "entha_pen": ("town/kit/entha_pen/entha_pen.usd", "/entha_pen", 0.0, (18.0, 4.0, 18.0), "kit"),
    "entha_townhouse": ("town/kit/entha_townhouse/entha_townhouse.usd", "/entha_townhouse", 0.0, (12.0, 8.0, 12.0), "kit"),
    "espa_cell_dome": ("town/kit/espa_cell_dome/espa_cell_dome.usd", "/espa_cell_dome", 0.0, (6.0, 4.5, 6.0), "kit"),
    "espa_cityhall": ("town/kit/espa_cityhall/espa_cityhall.usd", "/espa_cityhall", 0.0, (30.0, 10.0, 30.0), "kit"),
    "espa_compound": ("town/kit/espa_compound/espa_compound.usd", "/espa_compound", 0.0, (40.0, 8.0, 20.0), "kit"),
    "espa_dome_annex": ("town/kit/espa_dome_annex/espa_dome_annex.usd", "/espa_dome_annex", 0.0, (10.0, 6.5, 8.0), "kit"),
    "frontier_house": ("town/kit/frontier_house/frontier_house.usd", "/frontier_house", 0.0, (8.0, 4.5, 7.0), "kit"),
    "garsa_sanctuary": ("town/kit/garsa_sanctuary/garsa_sanctuary.usd", "/garsa_sanctuary", 0.0, (30.0, 11.0, 25.0), "kit"),
    "pelgo_house": ("town/kit/pelgo_house/pelgo_house.usd", "/pelgo_house", 0.0, (8.0, 5.0, 8.0), "kit"),
    "pelgo_mine": ("town/kit/pelgo_mine/pelgo_mine.usd", "/pelgo_mine", 0.0, (20.0, 8.0, 18.0), "kit"),
    "pelgo_saloon": ("town/kit/pelgo_saloon/pelgo_saloon.usd", "/pelgo_saloon", 0.0, (16.0, 7.0, 14.0), "kit"),
    "pelgo_tower": ("town/kit/pelgo_tower/pelgo_tower.usd", "/pelgo_tower", 0.0, (8.0, 14.0, 8.0), "kit"),
    "pit_hangar": ("town/kit/pit_hangar/pit_hangar.usd", "/pit_hangar", 0.0, (25.0, 14.0, 35.0), "kit"),
    "taike_cantina": ("town/kit/taike_cantina/taike_cantina.usd", "/taike_cantina", 0.0, (16.0, 6.0, 12.0), "kit"),
    "taike_mayor": ("town/kit/taike_mayor/taike_mayor.usd", "/taike_mayor", 0.0, (18.0, 7.0, 14.0), "kit"),
    "taike_wall": ("town/kit/taike_wall/taike_wall.usd", "/taike_wall", 0.0, (10.0, 4.0, 2.0), "kit"),
    "tosche_main": ("town/kit/tosche_main/tosche_main.usd", "/tosche_main", 0.0, (25.0, 7.0, 18.0), "kit"),
    "tosche_reactor": ("town/kit/tosche_reactor/tosche_reactor.usd", "/tosche_reactor", 0.0, (15.0, 8.0, 15.0), "kit"),
    "watto_shop": ("town/kit/watto_shop/watto_shop.usd", "/watto_shop", 0.0, (10.0, 5.5, 8.0), "kit"),
    "wayfar_cantina": ("town/kit/wayfar_cantina/wayfar_cantina.usd", "/wayfar_cantina", 0.0, (18.0, 6.0, 14.0), "kit"),
    "wayfar_office": ("town/kit/wayfar_office/wayfar_office.usd", "/wayfar_office", 0.0, (12.0, 5.0, 10.0), "kit"),
    "wayfar_water": ("town/kit/wayfar_water/wayfar_water.usd", "/wayfar_water", 0.0, (15.0, 12.0, 15.0), "kit"),
    "windbreak": ("town/kit/windbreak/windbreak.usd", "/windbreak", 0.0, (10.0, 2.5, 0.6), "kit"),
    # Hero town clusters (v003)
    "hero_dockingbay": ("town/hero/v003/dockingbay.usd", "/dockingbay", 0.0, (30.0, 8.0, 30.0), "hero"),
    "hero_eisleyarch": ("town/hero/v003/eisleyarch.usd", "/eisleyarch", 0.0, (12.0, 7.0, 4.0), "hero"),
    "hero_eisleydome": ("town/hero/v003/eisleydome.usd", "/eisleydome", 0.0, (14.0, 9.0, 14.0), "hero"),
    "hero_eisleytower": ("town/hero/v003/eisleytower.usd", "/eisleytower", 0.0, (8.0, 18.0, 8.0), "hero"),
    "hero_espahouse": ("town/hero/v003/espahouse.usd", "/espahouse", 0.0, (10.0, 6.0, 10.0), "hero"),
    "hero_junk": ("town/hero/v003/junk.usd", "/junk", 0.0, (8.0, 3.0, 8.0), "hero"),
    "hero_tanks": ("town/hero/v003/tanks.usd", "/tanks", 0.0, (6.0, 4.0, 6.0), "hero"),
    # Dress v002 (Battlefront Tatooine props)
    "awning_a": ("town/dress/v002/awning_market_01a.usd", "/awning_market_01a", -0.21, (5.44, 5.21, 4.70), "dress"),
    "awning_b": ("town/dress/v002/awning_market_01b.usd", "/awning_market_01b", -0.21, (7.62, 5.21, 6.90), "dress"),
    "awning_g": ("town/dress/v002/awning_market_01g.usd", "/awning_market_01g", -2.57, (5.75, 7.95, 5.92), "dress"),
    "banner_hang": ("town/dress/v002/awning_market_hangingcloth_01.usd", "/awning_market_hangingcloth_01", -0.99, (4.92, 0.99, 0.29), "dress"),
    "banner_vert": ("town/dress/v002/awning_market_hangingcloth_02_a.usd", "/awning_market_hangingcloth_02_a", -2.22, (0.26, 2.22, 0.36), "dress"),
    "bbq_01": ("town/dress/v002/bbq_01.usd", "/bbq_01", -0.02, (1.72, 1.45, 2.42), "dress"),
    "bbq_canopy": ("town/dress/v002/bbq_canopy_01.usd", "/bbq_canopy_01", -0.06, (3.46, 2.75, 2.26), "dress"),
    "beastmooring_01": ("town/dress/v002/beastmooring_01.usd", "/beastmooring_01", 0.0, (1.07, 2.71, 1.07), "dress"),
    "beastmooring_02": ("town/dress/v002/beastmooring_02.usd", "/beastmooring_02", 0.0, (1.94, 0.64, 2.02), "dress"),
    "cableground_01": ("town/dress/v002/cableground_01.usd", "/cableground_01", -0.09, (7.66, 0.18, 13.09), "dress"),
    "cableground_02": ("town/dress/v002/cableground_02.usd", "/cableground_02", -0.16, (12.55, 0.21, 12.37), "dress"),
    "cagehanging": ("town/dress/v002/cagehanging_02_static.usd", "/cagehanging_02_static", -1.39, (0.59, 1.39, 0.60), "dress"),
    "controlpanel_01": ("town/dress/v002/controlpanelsmall_01.usd", "/controlpanelsmall_01", 0.0, (0.33, 0.19, 0.42), "dress"),
    "controlpanel_02": ("town/dress/v002/controlpanelsmall_02.usd", "/controlpanelsmall_02", 0.0, (0.43, 0.42, 0.11), "dress"),
    "displaymarket_01": ("town/dress/v002/displaymarket_01.usd", "/displaymarket_01", 0.0, (0.61, 0.89, 0.61), "dress"),
    "landspeeder_02": ("town/dress/v002/landspeeder_02.usd", "/landspeeder_02", 0.03, (3.72, 1.46, 6.99), "dress_vehicle"),
    "landspeeder_03": ("town/dress/v002/landspeeder_03.usd", "/landspeeder_03", -0.02, (3.95, 1.59, 7.09), "dress_vehicle"),
    "machinewall_01": ("town/dress/v002/machinewallmedium_01.usd", "/machinewallmedium_01", 0.0, (0.57, 2.00, 0.26), "dress"),
    "carpet_draped": ("town/dress/v002/moseisley_carpetdraped_01.usd", "/moseisley_carpetdraped_01", -1.77, (1.61, 1.80, 1.02), "dress"),
    "carpet_rolled": ("town/dress/v002/moseisley_carpetrolled_01.usd", "/moseisley_carpetrolled_01", -0.04, (0.35, 3.05, 0.38), "dress"),
    "clothpole_01": ("town/dress/v002/moseisley_clothhangingpole_01.usd", "/moseisley_clothhangingpole_01", -1.28, (0.62, 1.28, 0.31), "dress"),
    "clothpole_02": ("town/dress/v002/moseisley_clothhangingpole_02.usd", "/moseisley_clothhangingpole_02", -1.78, (1.71, 1.78, 0.55), "dress"),
    "ropes_01": ("town/dress/v002/moseisley_ropes_generic_01.usd", "/moseisley_ropes_generic_01", -2.08, (3.87, 2.17, 5.37), "dress"),
    "tarp_01": ("town/dress/v002/moseisley_tarp_01.usd", "/moseisley_tarp_01", -1.70, (6.63, 1.67, 8.72), "dress"),
    "tarp_m04": ("town/dress/v002/o_lndmk_moseisley_tarp_m_04.usd", "/o_lndmk_moseisley_tarp_m_04", -1.25, (6.48, 1.09, 8.60), "dress"),
    "fruit_01": ("town/dress/v002/o_tatooinemarket_fruit_01.usd", "/o_tatooinemarket_fruit_01", -0.08, (0.30, 0.17, 0.32), "dress"),
    "market_animal_01": ("town/dress/v002/o_tatooinemarket_animal_01.usd", "/o_tatooinemarket_animal_01", -0.16, (0.98, 0.33, 0.77), "dress"),
    "box_stack": ("town/dress/v002/pf_box_m_01_stack_01_combined.usd", "/pf_box_m_01_stack_01_combined", -0.95, (1.63, 1.90, 2.09), "dress"),
    "box_wallstack": ("town/dress/v002/pf_box_m_01_wallstack_01_combined.usd", "/pf_box_m_01_wallstack_01_combined", -0.94, (0.86, 1.88, 2.58), "dress"),
    "junk_wreck_m04": ("town/dress/v002/pf_junk_02_wreckgeneric_m_04_combined.usd", "/pf_junk_02_wreckgeneric_m_04_combined", -0.68, (3.92, 1.34, 1.38), "dress"),
    "junk_scrap_s01": ("town/dress/v002/pf_junk_04_scrapgeneric_s_01_combined.usd", "/pf_junk_04_scrapgeneric_s_01_combined", -0.38, (0.66, 0.75, 1.26), "dress"),
    "junk_wreck_m02": ("town/dress/v002/pf_junk_05_wreckgeneric_m_02_combined.usd", "/pf_junk_05_wreckgeneric_m_02_combined", -1.14, (4.61, 2.32, 3.28), "dress"),
    "box_street": ("town/dress/v002/pf_street_10_box_m_01_b_combined.usd", "/pf_street_10_box_m_01_b_combined", -0.93, (1.52, 1.86, 1.30), "dress"),
    "pipewall_01": ("town/dress/v002/pipewall_01.usd", "/pipewall_01", 0.0, (0.29, 2.05, 0.30), "dress"),
    "scrap_s01": ("town/dress/v002/scrapgeneric_s_01.usd", "/scrapgeneric_s_01", 0.0, (0.29, 0.50, 0.26), "dress"),
    "scrap_s02": ("town/dress/v002/scrapgeneric_s_02.usd", "/scrapgeneric_s_02", 0.0, (0.26, 0.34, 0.26), "dress"),
    "stall_awning": ("town/dress/v002/stalltable_01_awning.usd", "/stalltable_01_awning", -0.03, (2.01, 2.37, 1.61), "dress"),
    "stall_a": ("town/dress/v002/stalltable_a_01.usd", "/stalltable_a_01", 0.0, (2.11, 0.90, 0.79), "dress"),
    "stall_b": ("town/dress/v002/stalltable_b_01.usd", "/stalltable_b_01", 0.0, (2.35, 1.00, 1.15), "dress"),
    "tableoutdoor": ("town/dress/v002/tableoutdoor_01.usd", "/tableoutdoor_01", 0.0, (0.68, 0.70, 0.68), "dress"),
    "tankwater_03": ("town/dress/v002/tankwater_03.usd", "/tankwater_03", 0.0, (1.52, 3.43, 1.22), "dress"),
    "carpet_large": ("town/dress/v002/tat_carpetlarge_01.usd", "/tat_carpetlarge_01", -0.01, (3.34, 0.03, 2.33), "dress"),
    "carpet_med": ("town/dress/v002/tat_carpetmedium_01.usd", "/tat_carpetmedium_01", 0.0, (2.47, 0.02, 1.11), "dress"),
    "torch_s01": ("town/dress/v002/torch_s_01.usd", "/torch_s_01", 0.0, (0.36, 0.99, 0.36), "dress"),
    "vase_s01": ("town/dress/v002/vase_s_01.usd", "/vase_s_01", -0.02, (0.39, 0.61, 0.39), "dress"),
    "vase_s02": ("town/dress/v002/vase_s_02.usd", "/vase_s_02", 0.0, (0.24, 0.23, 0.24), "dress"),
    "waterpurifier_01": ("town/dress/v002/waterpurifier_01.usd", "/waterpurifier_01", -0.02, (0.35, 0.60, 0.35), "dress"),
    "watertank_01": ("town/dress/v002/watertank_01.usd", "/watertank_01", 0.0, (0.85, 2.63, 0.90), "dress"),
    "wreck_m01": ("town/dress/v002/wreckgeneric_m_01.usd", "/wreckgeneric_m_01", -1.44, (0.68, 2.89, 0.61), "dress"),
    "wreck_m03": ("town/dress/v002/wreckgeneric_m_03.usd", "/wreckgeneric_m_03", -0.02, (2.59, 0.64, 1.21), "dress"),
    # town/props (Poly Haven / PBR)
    "barrel_01": ("town/props/Barrel_01/Barrel_01.usd", "/Prop", 0.0, (0.56, 0.88, 0.56), "prop"),
    "barrel_03": ("town/props/barrel_03/barrel_03.usd", "/Prop", 0.0, (0.63, 0.93, 0.64), "prop"),
    "ceramic_pot": ("town/props/ceramic_pot/ceramic_pot.usd", "/Prop", 0.0, (0.66, 0.37, 0.50), "prop"),
    "ceramic_vase_01": ("town/props/ceramic_vase_01/ceramic_vase_01.usd", "/Prop", 0.0, (0.20, 0.40, 0.20), "prop"),
    "jug_01": ("town/props/jug_01/jug_01.usd", "/Prop", 0.0, (0.28, 0.21, 0.17), "prop"),
    "metal_jerrycan": ("town/props/metal_jerrycan/metal_jerrycan.usd", "/Prop", 0.0, (0.35, 0.46, 0.17), "prop"),
    "metal_stool_02": ("town/props/metal_stool_02/metal_stool_02.usd", "/Prop", 0.0, (0.45, 0.46, 0.47), "prop"),
    "metal_toolbox": ("town/props/metal_toolbox/metal_toolbox.usd", "/Prop", 0.0, (0.40, 0.30, 0.27), "prop"),
    "compressor": ("town/props/old_military_compressor/old_military_compressor.usd", "/Prop", 0.0, (0.60, 1.18, 1.68), "prop"),
    "mil_crate": ("town/props/old_military_crate/old_military_crate.usd", "/Prop", 0.0, (1.82, 0.30, 0.98), "prop"),
    "power_box_01": ("town/props/power_box_01/power_box_01.usd", "/Prop", 0.0, (0.46, 0.50, 0.40), "prop"),
    "propane_tank": ("town/props/propane_tank/propane_tank.usd", "/Prop", 0.0, (0.34, 0.55, 0.34), "prop"),
    "utility_box_01": ("town/props/utility_box_01/utility_box_01.usd", "/Prop", 0.0, (0.52, 1.12, 0.43), "prop"),
    "vaporator_tall": ("town/props/vaporator_tegnemaskin/vaporator_tegnemaskin.usd", "/Prop", 0.0, (0.84, 4.60, 0.84), "prop"),
    "wicker_basket": ("town/props/wicker_basket_02/wicker_basket_02.usd", "/Prop", 0.0, (0.35, 0.20, 0.25), "prop"),
    "aircon_unit": ("town/props/exterior_aircon_unit/exterior_aircon_unit.usd", "/Prop", 0.0, (0.9, 0.7, 0.4), "prop"),
    "airduct_circ": ("town/props/modular_airduct_circular_01/modular_airduct_circular_01.usd", "/Prop", 0.0, (1.0, 0.5, 0.5), "prop"),
}


def get_peak_rss_mb() -> float:
    class PROCESS_MEMORY_COUNTERS(ctypes.Structure):
        _fields_ = [
            ("cb", ctypes.wintypes.DWORD),
            ("PageFaultCount", ctypes.wintypes.DWORD),
            ("PeakWorkingSetSize", ctypes.c_size_t),
            ("WorkingSetSize", ctypes.c_size_t),
            ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
            ("QuotaPagedPoolUsage", ctypes.c_size_t),
            ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
            ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
            ("PagefileUsage", ctypes.c_size_t),
            ("PeakPagefileUsage", ctypes.c_size_t),
        ]
    pmc = PROCESS_MEMORY_COUNTERS()
    pmc.cb = ctypes.sizeof(pmc)
    k32 = ctypes.windll.kernel32
    k32.GetCurrentProcess.restype = ctypes.c_void_p
    k32.K32GetProcessMemoryInfo.argtypes = [ctypes.c_void_p, ctypes.POINTER(PROCESS_MEMORY_COUNTERS), ctypes.wintypes.DWORD]
    k32.K32GetProcessMemoryInfo.restype = ctypes.wintypes.BOOL
    k32.K32GetProcessMemoryInfo(k32.GetCurrentProcess(), ctypes.byref(pmc), pmc.cb)
    return pmc.PeakWorkingSetSize / (1024.0 * 1024.0)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


class TerrainSampler:
    def __init__(self) -> None:
        self.near_h = np.load(MASTER / "planet/map/v002/near/height.npy", mmap_mode="r")
        self.near_m = np.load(MASTER / "planet/map/v002/near/masks.npy", mmap_mode="r")
        self.glob_h = np.load(MASTER / "planet/map/v002/planet/height.npy", mmap_mode="r")
        self.glob_m = np.load(MASTER / "planet/map/v002/planet/masks.npy", mmap_mode="r")

    def sample_en(self, e_m: float, n_m: float) -> dict[str, Any]:
        lat, lon = geo.region_to_latlon(e_m, n_m, ANCHOR_LAT, ANCHOR_LON, R_M)
        return self.sample_latlon(float(lat), float(lon))

    def sample_latlon(self, lat: float, lon: float) -> dict[str, Any]:
        d = cube.dir_of_latlon(lat, lon)
        f, s, t = cube.face_of(d)
        fi = int(f)
        if fi == 0:
            if_ = (float(s) + 1.0) * 0.5 * NEAR_N - 0.5 - NEAR_I0
            jf_ = (float(t) + 1.0) * 0.5 * NEAR_N - 0.5 - NEAR_J0
            ir, jr = int(round(if_)), int(round(jf_))
            if 0 <= ir < NEAR_SIZE and 0 <= jr < NEAR_SIZE:
                # bilinear height
                i0 = max(0, min(NEAR_SIZE - 2, int(math.floor(if_))))
                j0 = max(0, min(NEAR_SIZE - 2, int(math.floor(jf_))))
                fx = max(0.0, min(1.0, if_ - i0))
                fy = max(0.0, min(1.0, jf_ - j0))
                h00 = float(self.near_h[j0, i0])
                h10 = float(self.near_h[j0, i0 + 1])
                h01 = float(self.near_h[j0 + 1, i0])
                h11 = float(self.near_h[j0 + 1, i0 + 1])
                hv = (1 - fx) * (1 - fy) * h00 + fx * (1 - fy) * h10 + (1 - fx) * fy * h01 + fx * fy * h11
                mv = self.near_m[jr, ir]
                return {
                    "h_m": round(hv, 3),
                    "src": "near_125m",
                    "rock": round(float(mv[0]) / 255.0, 3),
                    "sand": round(float(mv[1]) / 255.0, 3),
                    "salt": round(float(mv[2]) / 255.0, 3),
                    "gravel": round(float(mv[3]) / 255.0, 3),
                    "dunes": round(float(mv[4]) / 255.0, 3),
                    "province": PROV_NAMES.get(int(mv[7]), str(int(mv[7]))),
                }
        gi = max(0, min(GLOB_N - 1, int(round((float(s) + 1.0) * 0.5 * GLOB_N - 0.5))))
        gj = max(0, min(GLOB_N - 1, int(round((float(t) + 1.0) * 0.5 * GLOB_N - 0.5))))
        hv = float(self.glob_h[fi, gj, gi])
        mv = self.glob_m[fi, gj, gi]
        return {
            "h_m": round(hv, 3),
            "src": "global_2km",
            "rock": round(float(mv[0]) / 255.0, 3),
            "sand": round(float(mv[1]) / 255.0, 3),
            "salt": round(float(mv[2]) / 255.0, 3),
            "gravel": round(float(mv[3]) / 255.0, 3),
            "dunes": round(float(mv[4]) / 255.0, 3),
            "province": PROV_NAMES.get(int(mv[7]), str(int(mv[7]))),
        }


def resolve_default_prims() -> dict[str, str]:
    """Verify every catalog entry exists and read its actual defaultPrim (LoadNone, instant)."""
    verified: dict[str, str] = {}
    for key, (rel, expected_dp, _miny, _sz, _cat) in ASSET_CATALOG.items():
        fp = MASTER / rel
        if not fp.exists():
            raise FileNotFoundError(f"Catalog asset missing on disk: {key} -> {fp}")
        st = Usd.Stage.Open(str(fp), Usd.Stage.LoadNone)
        if not st:
            raise RuntimeError(f"Failed to open USD: {fp}")
        dp = st.GetDefaultPrim()
        actual = str(dp.GetPath()) if dp else expected_dp
        verified[key] = actual
    return verified


def new_district_stage(filename: str, root_name: str, doc: str) -> tuple[Usd.Stage, UsdGeom.Xform]:
    out_path = OUT_DIR / filename
    if out_path.exists():
        out_path.unlink()
    st = Usd.Stage.CreateNew(str(out_path))
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    st.SetMetadata("documentation", doc)
    root = UsdGeom.Xform.Define(st, f"/{root_name}")
    st.SetDefaultPrim(root.GetPrim())
    root.GetPrim().SetCustomDataByKey("tatooine:coordinateFrame", "unbent chart metres (+X east, +Y radial up, +Z south)")
    root.GetPrim().SetCustomDataByKey("tatooine:author", "agy-map-districts-v001")
    root.GetPrim().SetCustomDataByKey("tatooine:doNotDoubleBend", True)
    return st, root


def make_site_xform(
    st: Usd.Stage,
    parent_path: str,
    name: str,
    xyz: tuple[float, float, float],
    meta: dict[str, Any],
) -> str:
    p = f"{parent_path}/{name}"
    xf = UsdGeom.Xform.Define(st, p)
    xf.AddTranslateOp().Set(Gf.Vec3d(*xyz))
    prim = xf.GetPrim()
    for k, v in meta.items():
        if isinstance(v, (list, tuple)) and len(v) == 2 and all(isinstance(x, (int, float)) for x in v):
            v = Gf.Vec2d(float(v[0]), float(v[1]))
        elif isinstance(v, (list, tuple)):
            v = Vt.DoubleArray([float(x) for x in v])
        prim.SetCustomDataByKey(f"tatooine:{k}", v)
    return p


def place_asset(
    st: Usd.Stage,
    def_prims: dict[str, str],
    parent_path: str,
    name: str,
    asset_key: str,
    dx: float,
    dz: float,
    yaw_deg: float = 0.0,
    scale: float = 1.0,
    embed_m: float = 0.02,
    dy_override: float | None = None,
    pitch_deg: float = 0.0,
    roll_deg: float = 0.0,
    purpose: str | None = None,
    role: str = "set_dressing",
    extra_meta: dict[str, Any] | None = None,
) -> str:
    rel, _expected_dp, min_y, _sz, cat = ASSET_CATALOG[asset_key]
    dp = def_prims[asset_key]
    rel_from_out = f"../../{rel}"
    p = f"{parent_path}/{name}"
    xf = UsdGeom.Xform.Define(st, p)
    dy = dy_override if dy_override is not None else (-min_y * scale - embed_m)
    xf.AddTranslateOp().Set(Gf.Vec3d(round(dx, 3), round(dy, 3), round(dz, 3)))
    if yaw_deg != 0.0 or pitch_deg != 0.0 or roll_deg != 0.0:
        xf.AddRotateYXZOp().Set(Gf.Vec3f(float(pitch_deg), float(yaw_deg), float(roll_deg)))
    if scale != 1.0:
        xf.AddScaleOp().Set(Gf.Vec3f(float(scale), float(scale), float(scale)))
    prim = xf.GetPrim()
    prim.GetReferences().AddReference(rel_from_out, Sdf.Path(dp))
    if purpose:
        UsdGeom.Imageable(prim).CreatePurposeAttr(purpose)
    prim.SetCustomDataByKey("tatooine:assetKey", asset_key)
    prim.SetCustomDataByKey("tatooine:assetCategory", cat)
    prim.SetCustomDataByKey("tatooine:role", role)
    prim.SetCustomDataByKey("tatooine:reseatMode", "raycast_local_y")
    prim.SetCustomDataByKey("tatooine:embedM", round(embed_m, 4))
    if extra_meta:
        for k, v in extra_meta.items():
            prim.SetCustomDataByKey(f"tatooine:{k}", v)
    return p


def place_hook(
    st: Usd.Stage,
    parent_path: str,
    name: str,
    dx: float,
    dy: float,
    dz: float,
    yaw_deg: float,
    hook_kind: str,
    target_id: str,
    note: str,
) -> str:
    p = f"{parent_path}/{name}"
    xf = UsdGeom.Xform.Define(st, p)
    xf.AddTranslateOp().Set(Gf.Vec3d(round(dx, 3), round(dy, 3), round(dz, 3)))
    if yaw_deg != 0.0:
        xf.AddRotateYOp().Set(float(yaw_deg))
    UsdGeom.Imageable(xf.GetPrim()).CreatePurposeAttr(UsdGeom.Tokens.guide)
    pr = xf.GetPrim()
    pr.SetCustomDataByKey("tatooine:hookKind", hook_kind)
    pr.SetCustomDataByKey("tatooine:targetId", target_id)
    pr.SetCustomDataByKey("tatooine:note", note)
    return p


def sanitize_name(s: str) -> str:
    out = "".join(ch if ch.isalnum() or ch == "_" else "_" for ch in s)
    return ("p_" + out) if out and out[0].isdigit() else out


def add_life_cluster(
    st: Usd.Stage,
    def_prims: dict[str, str],
    parent_path: str,
    specs: list[tuple[str, str, float, float, float, str]],
) -> int:
    """specs: (label, asset_key, dx, dz, yaw_deg, behavior)"""
    grp = f"{parent_path}/LifeAnchors"
    UsdGeom.Xform.Define(st, grp)
    for idx, (label, akey, dx, dz, yaw, behav) in enumerate(specs):
        nm = sanitize_name(f"{label}_{idx:02d}")
        place_asset(
            st, def_prims, grp, nm, akey, dx, dz, yaw_deg=yaw,
            embed_m=0.0, role="life_anchor",
            extra_meta={"isSpawnAnchor": True, "behavior": behav, "rigged": "skel1" in ASSET_CATALOG[akey][4]},
        )
    return len(specs)


def build_mos_espa(def_prims: dict[str, str], ts: TerrainSampler) -> dict[str, Any]:
    doc = "Mos Espa AAA district set-dressing: market & domed quarters, Watto's junkshop yard, Anakin & Shmi's slave quarters courtyard, Grand Arena approach plaza & banners, vaporators, and rigged NPC/droid anchors."
    st, root = new_district_stage("mos_espa_district.usda", "MosEspaDistrict", doc)
    rn = str(root.GetPath())
    counts: dict[str, int] = {}

    # 1. EspaCity Market Quarters & Watto's Junkshop Yard (v4 seats-readback.json EspaCity origin)
    ec_en = (-107255.7, 76612.6)
    ec_s = ts.sample_en(*ec_en)
    ec_y = ec_s["h_m"]
    ec = make_site_xform(st, rn, "EspaMarketAndWatto", (ec_en[0], ec_y, -ec_en[1]), {
        "siteId": "mos_espa",
        "v4OriginEN": list(ec_en),
        "terrainSampleSrc": ec_s["src"],
        "note": "Aligns to /World/EspaDiagnostic/EspaCity [-107255.7, 0, -76612.6]. Additive dressing & Watto yard.",
        "legacyTownOffsetNote": "town/mos_espa/v001/layout.json uses stale regionX=4090, regionZ=8290; shifted here to v4.",
    })

    # Civic core anchor dressing around Espa City Hall & Garsa's Sanctuary
    civic = f"{ec}/CivicMarketQuarter"
    UsdGeom.Xform.Define(st, civic)
    # Buildings positioned matching town/mos_espa/v001/layout.json local (x, -z_north)
    civic_bldgs = [
        ("garsa_sanctuary", "garsa_sanctuary", 0.0, -62.0, 180.0, 1.0, "landmark_no_dup_if_espacity"),
        ("espa_cityhall", "espa_cityhall", -60.0, 70.0, 45.0, 1.0, "landmark_no_dup_if_espacity"),
        ("dome_nw_01", "espa_dome_annex", -28.0, -34.0, 20.0, 1.0, "domed_quarter"),
        ("dome_ne_01", "espa_dome_annex", 30.0, -30.0, 195.0, 1.0, "domed_quarter"),
        ("dome_sw_01", "espa_cell_dome", -34.0, 22.0, 75.0, 1.0, "domed_quarter"),
        ("dome_se_01", "espa_cell_dome", 36.0, 18.0, 260.0, 1.0, "domed_quarter"),
        ("compound_west", "espa_compound", -98.0, -18.0, 90.0, 1.0, "domed_quarter"),
        ("compound_east", "espa_compound", 88.0, 28.0, 270.0, 1.0, "domed_quarter"),
    ]
    for nm, akey, dx, dz, yaw, sc, role in civic_bldgs:
        # Mark hero kit duplicates guide-friendly via customData flag
        place_asset(st, def_prims, civic, nm, akey, dx, dz, yaw_deg=yaw, scale=sc, embed_m=0.15, role=role,
                    extra_meta={"suppressWhenEspaCityActive": role.startswith("landmark_no_dup")})

    # Market Plaza awnings, stalls, carpets, fruit, vases, torches, vaporators
    mkt = f"{ec}/MarketStreetDressing"
    UsdGeom.Xform.Define(st, mkt)
    rng = random.Random(101)
    market_props = [
        ("awning_m01", "awning_a", -16.0, -12.0, 15.0),
        ("awning_m02", "awning_b", 18.0, -14.0, 190.0),
        ("awning_m03", "awning_g", -18.0, 16.0, 80.0),
        ("awning_m04", "awning_a", 16.0, 14.0, 265.0),
        ("awning_m05", "awning_b", 0.0, -34.0, 0.0),
        ("tarp_m01", "tarp_01", -32.0, -6.0, 35.0),
        ("tarp_m02", "tarp_m04", 32.0, -2.0, 210.0),
        ("stall_01", "stall_awning", -12.0, -6.0, 90.0),
        ("stall_02", "stall_awning", 12.0, -6.0, 270.0),
        ("stall_03", "stall_a", -12.0, 2.0, 90.0),
        ("stall_04", "stall_b", 12.0, 2.0, 270.0),
        ("stall_05", "stall_awning", -8.0, 14.0, 180.0),
        ("stall_06", "stall_a", 8.0, 14.0, 180.0),
        ("stall_07", "stall_b", -4.0, -24.0, 0.0),
        ("stall_08", "stall_awning", 5.0, -24.0, 0.0),
        ("bbq_canopy_01", "bbq_canopy", 24.0, 10.0, 225.0),
        ("bbq_01", "bbq_01", 23.0, 10.5, 225.0),
        ("display_01", "displaymarket_01", -10.5, -5.2, 40.0),
        ("display_02", "displaymarket_01", 10.5, 1.5, 310.0),
        ("carpet_01", "carpet_large", 0.0, -10.0, 0.0),
        ("carpet_02", "carpet_med", -9.5, 2.5, 90.0),
        ("carpet_03", "carpet_draped", -15.5, -13.5, 18.0),
        ("carpet_04", "carpet_rolled", 13.8, -5.0, 35.0),
        ("clothpole_01", "clothpole_01", -6.0, -18.0, 10.0),
        ("clothpole_02", "clothpole_02", 6.0, -18.0, 190.0),
        ("clothpole_03", "clothpole_02", -24.0, 4.0, 85.0),
        ("clothpole_04", "clothpole_01", 24.0, -8.0, 275.0),
        ("fruit_01", "fruit_01", -11.8, -5.8, 12.0),
        ("fruit_02", "fruit_01", 11.8, 2.2, 88.0),
        ("animal_mkt_01", "market_animal_01", 22.8, 9.8, 45.0),
        ("tankwater_01", "tankwater_03", -26.0, -24.0, 15.0),
        ("watertank_01", "watertank_01", 26.0, -22.0, 180.0),
        ("purifier_01", "waterpurifier_01", -24.5, -23.0, 15.0),
        ("vap_mkt_01", "bf_moisturevaporator_01", -42.0, -40.0, 22.0),
        ("vap_mkt_02", "bf_moisturevaporator_02", 44.0, -38.0, 140.0),
        ("vap_mkt_03", "vaporator", -48.0, 36.0, 70.0),
        ("vap_mkt_04", "gx8", 50.0, 34.0, 290.0),
        ("mooring_01", "beastmooring_01", -28.0, 16.0, 45.0),
        ("mooring_02", "beastmooring_02", 29.0, -14.0, 130.0),
        ("speeder_mkt_01", "landspeeder_02", -6.0, 30.0, 112.0),
        ("speeder_mkt_02", "landspeeder_03", 12.0, 32.0, 250.0),
        ("table_01", "tableoutdoor", 21.0, 12.0, 15.0),
        ("table_02", "tableoutdoor", 25.0, 12.5, 40.0),
        ("stool_01", "metal_stool_02", 20.3, 12.0, 90.0),
        ("stool_02", "metal_stool_02", 21.7, 12.0, 270.0),
        ("stool_03", "metal_stool_02", 24.4, 12.6, 80.0),
        ("box_stk_01", "box_stack", -16.5, 8.0, 32.0),
        ("box_stk_02", "box_wallstack", 15.8, -10.5, 200.0),
        ("box_st_01", "box_street", -20.0, -18.0, 55.0),
        ("vase_01", "ceramic_pot", -10.2, -7.2, 20.0),
        ("vase_02", "ceramic_vase_01", -10.6, -6.7, 70.0),
        ("vase_03", "vase_s01", 10.6, -4.6, 15.0),
        ("vase_04", "vase_s02", 10.9, -4.3, 120.0),
        ("basket_01", "wicker_basket", -11.0, 3.3, 35.0),
        ("basket_02", "wicker_basket", 11.2, 3.1, 215.0),
        ("jug_01", "jug_01", -9.8, 2.9, 60.0),
        ("barrel_m01", "barrel_01", -14.8, 8.8, 0.0),
        ("barrel_m02", "barrel_03", -14.1, 9.2, 45.0),
        ("torch_m01", "torch_s01", -5.5, -52.0, 0.0),
        ("torch_m02", "torch_s01", 5.5, -52.0, 0.0),
        ("torch_m03", "torch_s01", -6.0, 22.0, 0.0),
        ("torch_m04", "torch_s01", 6.0, 22.0, 0.0),
    ]
    for nm, akey, dx, dz, yaw in market_props:
        place_asset(st, def_prims, mkt, nm, akey, dx, dz, yaw_deg=yaw, embed_m=0.02, role="market_prop")

    # Watto's Junkshop & 22x19m Walled Scrap Yard (layout.json: (-880, +900 north) => (-880, -900 USD south))
    watto = f"{ec}/WattoJunkshopYard"
    UsdGeom.Xform.Define(st, watto)
    wx, wz = -880.0, -900.0
    place_asset(st, def_prims, watto, "watto_shop_building", "watto_shop", wx, wz, yaw_deg=145.0, embed_m=0.10, role="landmark_no_dup_if_espacity")
    watto_props = [
        ("yard_wall_n", "windbreak", wx - 2.0, wz - 20.0, 5.0),
        ("yard_wall_e", "windbreak", wx + 12.0, wz - 12.0, 95.0),
        ("yard_wall_w", "windbreak", wx - 16.0, wz - 11.0, 90.0),
        ("yard_wall_s", "windbreak", wx - 11.0, wz - 1.0, 2.0),
        ("front_awning", "awning_a", wx + 4.5, wz + 5.2, 145.0),
        ("workbench_stall", "stall_b", wx + 3.8, wz + 4.0, 145.0),
        ("podengine_01", "podengine", wx - 6.0, wz - 14.0, 38.0),
        ("podengine_02", "podengine", wx + 5.0, wz - 15.5, 162.0),
        ("wreck_big_01", "junk_wreck_m02", wx - 10.5, wz - 10.0, 72.0),
        ("wreck_big_02", "junk_wreck_m04", wx + 2.5, wz - 9.2, 118.0),
        ("wreck_03", "wreck_m01", wx - 12.5, wz - 16.2, 24.0),
        ("wreck_04", "wreck_m03", wx + 8.0, wz - 11.0, 200.0),
        ("scrap_01", "junk_scrap_s01", wx - 1.5, wz - 7.5, 45.0),
        ("scrap_02", "junk_scrap_s01", wx + 6.5, wz - 6.5, 130.0),
        ("scrap_03", "scrap_s01", wx + 3.0, wz + 3.1, 80.0),
        ("scrap_04", "scrap_s02", wx + 4.6, wz + 3.2, 165.0),
        ("cables_01", "cableground_01", wx - 2.0, wz - 12.0, 25.0),
        ("panel_01", "controlpanel_01", wx + 3.2, wz + 3.8, 145.0),
        ("panel_02", "controlpanel_02", wx - 3.5, wz - 6.0, 90.0),
        ("compressor_01", "compressor", wx - 4.8, wz - 5.5, 40.0),
        ("toolbox_01", "metal_toolbox", wx + 4.9, wz + 3.9, 10.0),
        ("jerrycan_01", "metal_jerrycan", wx + 5.4, wz + 3.6, 55.0),
        ("propane_01", "propane_tank", wx + 5.8, wz + 3.1, 0.0),
        ("crate_stk_01", "box_stack", wx - 8.2, wz - 5.2, 15.0),
        ("crate_stk_02", "box_wallstack", wx + 9.2, wz - 6.5, 270.0),
        ("mil_crate_01", "mil_crate", wx + 1.8, wz - 13.0, 75.0),
        ("barrel_w01", "barrel_01", wx + 7.5, wz - 4.2, 0.0),
        ("barrel_w02", "barrel_03", wx + 8.1, wz - 4.6, 30.0),
        ("vap_watto", "bf_vaporator_01", wx - 14.5, wz - 18.0, 12.0),
        ("tank_watto", "tankwater_03", wx + 10.0, wz - 17.5, 180.0),
    ]
    for nm, akey, dx, dz, yaw in watto_props:
        place_asset(st, def_prims, watto, nm, akey, dx, dz, yaw_deg=yaw, embed_m=0.03, role="watto_junkyard")
    place_hook(st, watto, "hook_watto_counter", wx + 3.5, 1.4, wz + 4.5, 145.0, "npc_missing_hero", "watto", "Toydarian hovering junkdealer Watto (missing mesh -> Meshy/Blender queue)")
    place_hook(st, watto, "hook_pit_droid_01", wx - 2.5, 0.0, wz - 8.5, 25.0, "droid_missing_hero", "pit_droid", "DUM-series pit droid inspecting podengine")
    place_hook(st, watto, "hook_r2d2_visitor", wx + 6.5, 0.0, wz + 6.2, 325.0, "droid_promote_glb", "r2d2", "Promote existing GLB models/galaxy/surface/r2d2.glb to USD")

    # Life anchors at EspaCity Market & Watto
    counts["mos_espa_city_life"] = add_life_cluster(st, def_prims, ec, [
        ("vendor_west", "person_townsfolk_b", -10.0, -6.0, 90.0, "vendor_stall_idle"),
        ("vendor_east", "person_townsfolk_c", 10.0, 2.0, 270.0, "vendor_stall_idle"),
        ("shopper_01", "person_farmer", -2.5, -8.5, 15.0, "market_browse"),
        ("shopper_02", "person_townsfolk_b", 4.2, -11.0, 200.0, "market_walk"),
        ("shopper_03", "person_townsfolk_c", -6.0, 12.0, 340.0, "market_walk"),
        ("cook_bbq", "person_farmer", 22.0, 11.2, 45.0, "cook_idle"),
        ("jawa_trader", "jawa", -14.0, 12.0, 120.0, "scavenge_idle"),
        ("gonk_mkt", "bf_gonk", 14.5, -3.5, 260.0, "droid_patrol"),
        ("treadwell_watto", "bf_treadwell", wx - 3.5, wz - 11.0, 45.0, "droid_repair_idle"),
        ("gonk_watto", "bf_gonk", wx + 4.0, wz - 11.5, 180.0, "droid_idle"),
        ("scurrier_01", "bf_scurrier", -3.0, -16.0, 75.0, "critter_dart"),
        ("dewback_moored", "dewback", -28.0, 18.2, 130.0, "beast_moored"),
        ("bantha_caravan", "bantha", 31.0, -16.0, 290.0, "beast_moored"),
    ])

    # 2. Anakin & Shmi's Slave Quarters Courtyard (v4 seats-readback.json EspaQuarters exact origin)
    eq_en = (-107539.8, 75864.7)
    eq_y = -97.655242  # exact split A native height from landmarks/work/mgr-landmarks/espa/v002/seats-readback.json
    eq = make_site_xform(st, rn, "SlaveQuarters_AnakinHome", (eq_en[0], eq_y, -eq_en[1]), {
        "siteId": "mos_espa_slave_quarters",
        "heroId": "anakin_home",
        "v4OriginEN": list(eq_en),
        "groundYSource": "landmarks/work/mgr-landmarks/espa/v002/seats-readback.json (stationSplit A)",
        "thresholdFloorY": -97.575242,
        "note": "18x14 m Hadada/Ommarsia ghorfa courtyard + backyard podracer assembly bay.",
    })
    # Reference anakin_home with suppress flag so layering over espa-seats.usda won't double-render heroId=4
    place_asset(st, def_prims, eq, "anakin_home_ref", "anakin_home", 0.0, 0.0, yaw_deg=0.0, embed_m=0.05,
                role="hero_no_dup_if_espaquarters", purpose=UsdGeom.Tokens.proxy,
                extra_meta={"suppressWhenEspaQuartersActive": True})
    sq_props = [
        ("neighbor_ghorfa_w", "espa_cell_dome", -24.0, -8.0, 90.0),
        ("neighbor_ghorfa_e", "espa_cell_dome", 24.0, -6.0, 270.0),
        ("neighbor_annex_s", "espa_dome_annex", -18.0, 18.0, 15.0),
        ("courtyard_tarp", "tarp_01", 4.0, 12.0, 20.0),
        ("porch_awning", "awning_a", -2.5, 13.5, 180.0),
        ("courtyard_carpet_01", "carpet_large", 0.0, 13.0, 0.0),
        ("courtyard_carpet_02", "carpet_med", 5.5, 13.2, 90.0),
        ("cloth_line_01", "clothpole_02", -9.0, 14.5, 15.0),
        ("cloth_line_02", "clothpole_01", 9.0, 14.0, 175.0),
        ("tea_table", "tableoutdoor", 1.2, 13.0, 0.0),
        ("stool_sq_01", "metal_stool_02", 0.4, 13.0, 90.0),
        ("stool_sq_02", "metal_stool_02", 2.0, 13.0, 270.0),
        ("water_tank_sq", "tankwater_03", -12.0, 11.0, 0.0),
        ("purifier_sq", "waterpurifier_01", -10.8, 11.5, 0.0),
        ("pot_sq_01", "ceramic_pot", -4.2, 12.6, 15.0),
        ("vase_sq_01", "ceramic_vase_01", -3.8, 12.2, 60.0),
        ("jug_sq_01", "jug_01", 1.3, 13.1, 30.0),
        ("basket_sq_01", "wicker_basket", -4.6, 13.1, 80.0),
        ("vap_sq_01", "gx8", -15.5, 15.5, 45.0),
        ("vap_sq_02", "vaporator", 16.5, 15.0, 220.0),
        # Anakin's backyard podracer workbay (south/rear side outside building footprint z=-22..-15)
        ("pod_engine_l", "podengine", -3.2, -19.5, 0.0),
        ("pod_engine_r", "podengine", 3.2, -19.5, 0.0),
        ("pod_cables", "cableground_01", 0.0, -18.0, 0.0),
        ("pod_panel", "controlpanel_01", -1.2, -15.8, 0.0),
        ("pod_compressor", "compressor", 6.2, -16.8, 270.0),
        ("pod_toolbox", "metal_toolbox", -5.8, -16.5, 40.0),
        ("pod_jerrycan", "metal_jerrycan", -6.2, -16.0, 15.0),
        ("pod_crate_01", "box_stack", 7.8, -18.5, 18.0),
        ("pod_scrap_01", "junk_scrap_s01", -7.5, -19.0, 110.0),
        ("pod_barrel", "barrel_01", 6.8, -15.5, 0.0),
        ("torch_sq_01", "torch_s01", -3.5, 15.0, 0.0),
        ("torch_sq_02", "torch_s01", 3.5, 15.0, 0.0),
    ]
    for nm, akey, dx, dz, yaw in sq_props:
        place_asset(st, def_prims, eq, nm, akey, dx, dz, yaw_deg=yaw, embed_m=0.02, role="slave_quarters_prop")
    place_hook(st, eq, "hook_shmi_porch", 0.5, 0.0, 12.8, 180.0, "npc_missing_hero", "shmi_skywalker", "Shmi Skywalker porch evening talk anchor")
    place_hook(st, eq, "hook_anakin_pod", 0.0, 0.0, -16.5, 180.0, "npc_missing_hero", "anakin_tpm", "Young Anakin working on Radon-Ulzer podracer engines")
    place_hook(st, eq, "hook_podracer_cockpit", 0.0, 0.0, -25.0, 0.0, "vehicle_missing_hero", "podracer_anakin", "Needs bespoke Anakin podracer cockpit + energy binder harness connecting twin podengines")
    place_hook(st, eq, "hook_c3po_bare", -1.6, 0.0, 12.2, 20.0, "droid_promote_glb", "c3po", "Promote models/galaxy/surface/c3po.glb (TPM bare-frame variant preferred)")
    counts["slave_quarters_life"] = add_life_cluster(st, def_prims, eq, [
        ("neighbor_01", "person_townsfolk_b", -12.0, 16.0, 70.0, "courtyard_sweep"),
        ("neighbor_02", "person_townsfolk_c", 12.5, 16.5, 290.0, "courtyard_chat"),
        ("treadwell_bay", "bf_treadwell", 4.5, -17.0, 315.0, "droid_repair_idle"),
        ("scurrier_sq", "bf_scurrier", -10.0, 18.0, 120.0, "critter_dart"),
    ])

    # 3. Grand Arena Approach Plaza & Banners (v4 EspaArena exact origin)
    ea_en = (-104787.8, 77012.6)
    ea_s = ts.sample_en(*ea_en)
    ea_y = ea_s["h_m"]
    ea = make_site_xform(st, rn, "GrandArenaApproach", (ea_en[0], ea_y, -ea_en[1]), {
        "siteId": "mos_espa_grand_arena",
        "v4OriginEN": list(ea_en),
        "terrainSampleSrc": ea_s["src"],
        "note": "Aligns to /World/EspaDiagnostic/EspaArena. Adds ceremonial approach plaza, banner pylons, spectator stalls & pit-crew bay.",
    })
    # Arena hero framing (marked guide-suppressed when EspaArena is loaded to prevent duplicates)
    for nm, akey, dx, dz, yaw in [
        ("arena_bridge_ref", "arena_bridge", 0.0, 0.0, 90.0),
        ("arena_tower_nw", "arena_tower", -42.0, -48.0, 0.0),
        ("arena_tower_ne", "arena_tower", 42.0, -48.0, 0.0),
        ("arena_tower_sw", "arena_tower", -42.0, 48.0, 0.0),
        ("arena_tower_se", "arena_tower", 42.0, 48.0, 0.0),
        ("pit_hangar_01", "pit_hangar", -58.0, -78.0, 180.0),
        ("pit_hangar_02", "pit_hangar", -26.0, -78.0, 180.0),
        ("pit_hangar_03", "pit_hangar", 26.0, -78.0, 180.0),
        ("pit_hangar_04", "pit_hangar", 58.0, -78.0, 180.0),
    ]:
        place_asset(st, def_prims, ea, nm, akey, dx, dz, yaw_deg=yaw, embed_m=0.25,
                    role="arena_no_dup_if_espaarena", purpose=UsdGeom.Tokens.proxy,
                    extra_meta={"suppressWhenEspaArenaActive": True})

    # Ceremonial approach avenue (140 m running west from arena gate toward Mos Espa)
    for i in range(6):
        ax = -68.0 - i * 18.0
        for side, az in [("n", -11.5), ("s", 11.5)]:
            place_asset(st, def_prims, ea, f"banner_pole_{side}_{i:02d}", "clothpole_02", ax, az, yaw_deg=90.0, scale=2.2, embed_m=0.05, role="arena_banner")
            place_asset(st, def_prims, ea, f"banner_flag_{side}_{i:02d}", "banner_vert", ax, az, yaw_deg=0.0, scale=1.9, dy_override=3.8, embed_m=0.0, role="arena_banner")
            place_asset(st, def_prims, ea, f"torch_ave_{side}_{i:02d}", "torch_s01", ax + 2.5, az * 0.85, yaw_deg=0.0, scale=1.6, embed_m=0.05, role="arena_lighting")
        if i in (1, 3, 4):
            place_asset(st, def_prims, ea, f"spec_awning_n_{i:02d}", "awning_b", ax, -19.5, yaw_deg=0.0, embed_m=0.02, role="arena_plaza")
            place_asset(st, def_prims, ea, f"spec_stall_n_{i:02d}", "stall_awning", ax, -17.0, yaw_deg=180.0, embed_m=0.02, role="arena_plaza")
            place_asset(st, def_prims, ea, f"spec_fruit_n_{i:02d}", "fruit_01", ax + 0.5, -16.8, yaw_deg=0.0, embed_m=0.02, role="arena_plaza")
            place_asset(st, def_prims, ea, f"spec_awning_s_{i:02d}", "awning_a", ax, 19.0, yaw_deg=180.0, embed_m=0.02, role="arena_plaza")
            place_asset(st, def_prims, ea, f"spec_bbq_s_{i:02d}", "bbq_canopy", ax, 16.8, yaw_deg=0.0, embed_m=0.02, role="arena_plaza")

    # Pit-crew staging bay (in front of pit hangars)
    pit_props = [
        ("pit_pod_01", "podengine", -42.0, -58.0, 0.0),
        ("pit_pod_02", "podengine", 42.0, -58.0, 180.0),
        ("pit_cables_01", "cableground_02", -42.0, -52.0, 0.0),
        ("pit_cables_02", "cableground_02", 42.0, -52.0, 0.0),
        ("pit_panel_01", "controlpanel_01", -36.0, -56.0, 90.0),
        ("pit_panel_02", "controlpanel_02", 36.0, -56.0, 270.0),
        ("pit_comp_01", "compressor", -35.0, -60.0, 45.0),
        ("pit_crate_01", "box_stack", -49.0, -61.0, 10.0),
        ("pit_crate_02", "box_wallstack", 49.0, -61.0, 190.0),
        ("pit_speeder_01", "landspeeder_02", -88.0, -24.0, 75.0),
        ("pit_speeder_02", "landspeeder_03", -96.0, 24.0, 285.0),
        ("pit_tank_01", "tankwater_03", -62.0, -56.0, 0.0),
        ("pit_vap_01", "bf_moisturevaporator_01", -124.0, -22.0, 15.0),
        ("pit_vap_02", "bf_moisturevaporator_02", -124.0, 22.0, 195.0),
        ("pit_vap_03", "vaporator_tall", -66.0, -22.0, 0.0),
        ("pit_vap_04", "vaporator_tall", -66.0, 22.0, 180.0),
    ]
    for nm, akey, dx, dz, yaw in pit_props:
        place_asset(st, def_prims, ea, nm, akey, dx, dz, yaw_deg=yaw, embed_m=0.03, role="arena_pitcrew")
    place_hook(st, ea, "hook_arena_banner_gantry", -66.0, 10.0, 0.0, 90.0, "hero_missing_mesh", "arena_banner_gantry", "Grand ornamental podrace banner arch spanning 23 m avenue")
    place_hook(st, ea, "hook_boonta_start_grid", 0.0, 0.5, 0.0, 90.0, "vehicle_missing_hero", "podracer_sebulba", "Boonta Eve Classic start grid (needs Sebulba & Anakin podracer hero meshes)")
    counts["arena_life"] = add_life_cluster(st, def_prims, ea, [
        ("crowd_01", "person_townsfolk_b", -76.0, -14.0, 150.0, "spectator_cheer"),
        ("crowd_02", "person_townsfolk_c", -82.0, 14.0, 20.0, "spectator_cheer"),
        ("crowd_03", "person_farmer", -98.0, -13.0, 175.0, "spectator_walk"),
        ("crowd_04", "person_townsfolk_b", -104.0, 13.0, 355.0, "spectator_walk"),
        ("pit_gonk", "bf_gonk", -38.0, -57.0, 90.0, "droid_pit_idle"),
        ("pit_treadwell", "bf_treadwell", 39.0, -57.0, 270.0, "droid_repair_idle"),
        ("pit_jawa", "jawa", -46.0, -55.0, 45.0, "scavenge_idle"),
        ("arena_bantha", "bantha", -132.0, 26.0, 95.0, "beast_moored"),
        ("arena_dewback", "dewback", -130.0, -26.0, 110.0, "beast_moored"),
    ])

    st.GetRootLayer().Save()
    return {"file": "mos_espa_district.usda", "life_anchors": counts, "sites": ["EspaMarketAndWatto", "SlaveQuarters_AnakinHome", "GrandArenaApproach"]}


def build_jabba_carkoon(def_prims: dict[str, str], ts: TerrainSampler) -> dict[str, Any]:
    doc = "Jabba's Palace cliff-bastion rock plinth, terraced canyon approach dressing, skiff staging, and Great Pit of Carkoon depressed sand funnel with concentric rib dressing, Sarlacc, sail barge & skiffs."
    st, root = new_district_stage("jabba_carkoon_district.usda", "JabbaCarkoonDistrict", doc)
    rn = str(root.GetPath())
    counts: dict[str, int] = {}

    # 1. Jabba's Palace (v4 canonical pivot [-34582.4, 73.324, -51519.9] from landmark_grounding_patch.json)
    jp_en = (-34582.4, 51519.9)
    jp_y = 73.324  # t5j_anchor_terrain_m from landmark_grounding_patch.json
    jp = make_site_xform(st, rn, "JabbaPalaceApproach", (jp_en[0], jp_y, -jp_en[1]), {
        "siteId": "jabba_palace",
        "v4OriginEN": list(jp_en),
        "groundYSource": "work/agy-landmarks-scene-v001/landmark_grounding_patch.json (t5j_anchor_terrain_m)",
        "companionLayer": "placement/work/mgr-land-palace/v002/low-tower-seat.usda (+4.556 m lift)",
        "note": "Cliff-bastion rock plinth collar eliminates floating skirts; gate approach aligns to local (3.906, 2.490, 14.550).",
    })

    # Cliff-bastion rock plinth ring (36 overlapping real rock assets under the palace skirt perimeter!)
    plinth = f"{jp}/CliffBastionRockPlinth"
    UsdGeom.Xform.Define(st, plinth)
    rng = random.Random(202)
    rock_keys = ["boulder2", "boulder1", "sandstone_01", "talus1", "talus2"]
    for i in range(36):
        ang = (2.0 * math.pi * i) / 36.0
        # Leave gate canyon entry clear around angle facing +Z south (local 3.9, 14.55) => ~1.30 rad
        deg = math.degrees(ang)
        if 65.0 <= deg <= 115.0:
            continue
        rad = 46.0 + rng.uniform(-3.0, 5.0)
        dx = math.cos(ang) * rad
        dz = math.sin(ang) * rad
        akey = rock_keys[i % 3]  # chunky cliff boulders/sandstone
        sc = rng.uniform(2.6, 4.4)
        place_asset(st, def_prims, plinth, f"bastion_rock_{i:02d}", akey, dx, dz,
                    yaw_deg=rng.uniform(0, 360), scale=sc, dy_override=-sc * 0.9,
                    embed_m=0.0, role="cliff_bastion_plinth")
    # Inner talus apron sealing the rock plinth toe onto the desert floor
    for i in range(28):
        ang = (2.0 * math.pi * i) / 28.0
        deg = math.degrees(ang)
        if 68.0 <= deg <= 112.0:
            continue
        rad = 56.0 + rng.uniform(-2.0, 4.0)
        place_asset(st, def_prims, plinth, f"bastion_talus_{i:02d}", "talus1" if i % 2 == 0 else "talus2",
                    math.cos(ang) * rad, math.sin(ang) * rad,
                    yaw_deg=deg + 90.0, scale=rng.uniform(2.2, 3.6), dy_override=-0.45,
                    embed_m=0.0, role="cliff_bastion_toe")

    # Terraced canyon approach road (extending south/south-west from gate local (3.906, 2.490, 14.550))
    road = f"{jp}/TerracedCanyonApproach"
    UsdGeom.Xform.Define(st, road)
    for i in range(9):
        t = i * 16.0
        cx = 3.9 + t * 0.14
        cz = 20.0 + t
        for side, sgn in [("w", -1.0), ("e", 1.0)]:
            lat = 10.5 + (i % 2) * 1.8
            place_asset(st, def_prims, road, f"approach_rock_{side}_{i:02d}",
                        "sandstone_01" if i % 2 == 0 else "boulder2",
                        cx + sgn * lat, cz, yaw_deg=rng.uniform(0, 360),
                        scale=rng.uniform(1.6, 2.9), dy_override=-0.8, embed_m=0.0, role="canyon_approach_rock")
            if i < 6:
                place_asset(st, def_prims, road, f"approach_torch_{side}_{i:02d}", "torch_s01",
                            cx + sgn * 6.8, cz, yaw_deg=0.0, scale=1.5, embed_m=0.04, role="gate_lighting")
        if i in (0, 2, 4):
            place_asset(st, def_prims, road, f"approach_banner_{i:02d}", "clothpole_02",
                        cx - 7.6, cz + 2.0, yaw_deg=90.0, scale=2.0, embed_m=0.04, role="gate_banner")
            place_asset(st, def_prims, road, f"approach_cage_{i:02d}", "cagehanging",
                        cx + 7.4, cz + 1.5, yaw_deg=0.0, dy_override=2.6, embed_m=0.0, role="gate_dressing")

    # Gate entry dressing & skiff staging pad
    gate_props = [
        ("gate_crates_w", "box_stack", -3.2, 22.0, 14.0),
        ("gate_crates_e", "box_wallstack", 10.5, 22.5, 192.0),
        ("gate_barrel_01", "barrel_01", -1.6, 20.5, 0.0),
        ("gate_barrel_02", "barrel_03", -0.9, 20.8, 30.0),
        ("gate_tank_w", "tankwater_03", -7.5, 24.0, 90.0),
        ("gate_tank_e", "watertank_01", 13.0, 24.0, 270.0),
        ("gate_mooring_01", "beastmooring_01", -10.0, 32.0, 20.0),
        ("gate_mooring_02", "beastmooring_02", 16.0, 34.0, 160.0),
        ("gate_vap_01", "bf_moisturevaporator_01", -16.0, 28.0, 0.0),
        ("gate_vap_02", "bf_moisturevaporator_02", 22.0, 30.0, 180.0),
        ("gate_pipe_01", "pipewall_01", 8.8, 17.5, 0.0),
        ("gate_skiff_pad", "bantha_ii_skiff", 22.0, 48.0, 210.0),
    ]
    for nm, akey, dx, dz, yaw in gate_props:
        dy_ov = 2.6 if akey == "bantha_ii_skiff" else None
        place_asset(st, def_prims, road, nm, akey, dx, dz, yaw_deg=yaw, dy_override=dy_ov, embed_m=0.03, role="gate_entry_dressing")
    place_hook(st, road, "hook_jabba_plinth_hero", 0.0, 0.0, 0.0, 0.0, "hero_missing_mesh", "jabba_cliff_bastion_plinth", "Bespoke sculpted rock spur plinth mesh to replace boulder collar on final hero pass")
    place_hook(st, road, "hook_droids_arrival", 3.9, 0.0, 30.0, 180.0, "droid_promote_glb", "r2d2_c3po", "R2-D2 & C-3PO approaching Jabba's gate door")
    counts["jabba_life"] = add_life_cluster(st, def_prims, road, [
        ("gamorrean_l", "bf_gamorrean_guard", 0.8, 18.8, 175.0, "guard_gate_post"),
        ("gamorrean_r", "bf_gamorrean_guard", 7.0, 18.8, 185.0, "guard_gate_post"),
        ("gonk_service", "bf_gonk", 11.2, 24.5, 250.0, "droid_patrol"),
        ("jawa_courtier", "jawa", -5.2, 28.0, 90.0, "scavenge_idle"),
        ("bantha_gate", "bantha", -12.0, 34.0, 150.0, "beast_moored"),
        ("dewback_gate", "dewback", 17.5, 36.0, 210.0, "beast_moored"),
        ("scurrier_gate", "bf_scurrier", 2.0, 40.0, 60.0, "critter_dart"),
    ])

    # 2. Great Pit of Carkoon (exact v4 anchor [-6817.1, 429.057, -40157.8] per land/work/mgr-land-carkoon/v002/README.md)
    pc_en = (-6817.1, 40157.8)
    pc_y = 429.057  # provisional 4 m grade from carkoon/v002/README.md
    pc = make_site_xform(st, rn, "GreatPitOfCarkoon", (pc_en[0], pc_y, -pc_en[1]), {
        "siteId": "pit_of_carkoon",
        "v4OriginEN": list(pc_en),
        "groundYSource": "land/work/mgr-land-carkoon/v002/README.md (4 m grade 429.056852 m)",
        "rimDiameterM": 22.0,
        "pitDepthM": 6.0,
        "companionOverlay": "land/work/mgr-land-carkoon/v002/carkoon-w001-overlay.usdc",
        "note": "Concentric organic Maw/rib sand-funnel dressing + Sarlacc at -5.45 m + Khetanna sail barge + twin skiffs.",
    })
    # Hero Sarlacc nested inside 22 m pit throat at EXACT carkoon/v002 provisional offset (423.607 - 429.057 = -5.45 m)
    place_asset(st, def_prims, pc, "sarlacc_hero", "sarlacc", 0.0, 0.0, yaw_deg=18.0,
                dy_override=-5.45, embed_m=0.0, role="sarlacc_no_dup_with_carkoon_v002",
                extra_meta={"animalWorldY": 423.607, "contactWorldY": 423.057})

    # Concentric organic Maw/rib terrain dressing rings (inner throat r=7.5m, rim r=11.0m, outer dune collar r=16.5m)
    maw = f"{pc}/ConcentricMawAndRimDressing"
    UsdGeom.Xform.Define(st, maw)
    for i in range(16):
        ang = (2.0 * math.pi * i) / 16.0
        deg = math.degrees(ang)
        # Inner sloped funnel talus ribs angled inward toward the maw
        place_asset(st, def_prims, maw, f"inner_rib_{i:02d}", "talus2",
                    math.cos(ang) * 7.8, math.sin(ang) * 7.8,
                    yaw_deg=-deg + 90.0, pitch_deg=26.0, scale=1.05,
                    dy_override=-2.75, embed_m=0.0, role="maw_inner_rib")
    for i in range(18):
        ang = (2.0 * math.pi * i) / 18.0
        deg = math.degrees(ang)
        r = 11.4 + rng.uniform(-0.6, 0.9)
        akey = "talus1" if i % 3 != 0 else "boulder1"
        sc = rng.uniform(0.65, 1.15) if akey == "talus1" else rng.uniform(0.55, 0.85)
        place_asset(st, def_prims, maw, f"rim_collar_{i:02d}", akey,
                    math.cos(ang) * r, math.sin(ang) * r,
                    yaw_deg=-deg, pitch_deg=12.0, scale=sc,
                    dy_override=-0.45, embed_m=0.0, role="maw_rim_collar")
    for i in range(12):
        ang = (2.0 * math.pi * i) / 12.0 + 0.14
        r = 16.8 + rng.uniform(-1.0, 2.2)
        place_asset(st, def_prims, maw, f"outer_drift_{i:02d}", "talus2" if i % 2 == 0 else "wreck_m03",
                    math.cos(ang) * r, math.sin(ang) * r,
                    yaw_deg=rng.uniform(0, 360), scale=rng.uniform(0.7, 1.25),
                    dy_override=-0.28, embed_m=0.0, role="funnel_debris")
    place_hook(st, maw, "hook_carkoon_rib_beak", 0.0, -3.5, 0.0, 0.0, "hero_missing_mesh", "carkoon_rib_beak", "Bespoke organic sand-funnel rib collar bridging 11.8 m sarlacc to 22 m funnel rim")

    # Sail Barge (Khetanna, 30 m) + Two Bantha-II Skiffs (9.5 m) hovering over the pit
    fleet = f"{pc}/BargeAndSkiffStaging"
    UsdGeom.Xform.Define(st, fleet)
    place_asset(st, def_prims, fleet, "khetanna_sail_barge", "khetanna", 26.0, 18.0, yaw_deg=235.0,
                dy_override=5.5, embed_m=0.0, roll_deg=-2.5, role="hero_vessel",
                extra_meta={"hoverAGL_m": 5.5, "note": "Flanking SE above rim, overlooking execution skiff"})
    place_asset(st, def_prims, fleet, "prisoner_skiff_01", "bantha_ii_skiff", -2.5, -10.5, yaw_deg=110.0,
                dy_override=4.0, embed_m=0.0, roll_deg=1.5, role="hero_vessel",
                extra_meta={"hoverAGL_m": 4.0, "note": "North lip execution skiff aligned over pit throat"})
    place_asset(st, def_prims, fleet, "guard_skiff_02", "bantha_ii_skiff", -15.5, 8.5, yaw_deg=42.0,
                dy_override=3.8, embed_m=0.0, roll_deg=-1.8, role="hero_vessel",
                extra_meta={"hoverAGL_m": 3.8, "note": "West lip security skiff"})
    place_hook(st, fleet, "hook_khetanna_deck_cast", 24.0, 11.5, 16.0, 235.0, "npc_missing_hero", "jabba_barge_cast", "Jabba/Leia/R2-D2 deck staging anchor")
    place_hook(st, fleet, "hook_skiff_plank_luke", -1.5, 4.9, -6.5, 180.0, "npc_missing_hero", "luke_rotj_skiff", "Execution plank tip facing pit mouth")
    counts["carkoon_life"] = add_life_cluster(st, def_prims, fleet, [
        ("skiff_guard_01", "bf_gamorrean_guard", -15.2, 7.8, 35.0, "guard_skiff_deck"),
        ("skiff_guard_02", "bf_gamorrean_guard", -3.0, -10.2, 115.0, "guard_skiff_deck"),
    ])
    # Seat skiff guards onto deck elevation (+4.8 m / +5.0 m)
    for gnm, gy in [("skiff_guard_01_00", 4.65), ("skiff_guard_02_01", 4.85)]:
        gp = st.GetPrimAtPath(f"{fleet}/LifeAnchors/{gnm}")
        if gp:
            tr = UsdGeom.Xform(gp).GetOrderedXformOps()[0]
            cur = tr.Get()
            tr.Set(Gf.Vec3d(cur[0], gy, cur[2]))

    st.GetRootLayer().Save()
    return {"file": "jabba_carkoon_district.usda", "life_anchors": counts, "sites": ["JabbaPalaceApproach", "GreatPitOfCarkoon"]}


def build_homestead_anchorhead_tosche(def_prims: dict[str, str], ts: TerrainSampler) -> dict[str, Any]:
    doc = "Lars Moisture Farm, Tosche Station, Anchorhead, Bestine, plus outpost settlements (Freetown, Wayfar, Mos Taike, Mos Entha) with canon vaporators, power gear, awnings, speeders, and life anchors."
    st, root = new_district_stage("homestead_anchorhead_tosche.usda", "HomesteadAnchorheadToscheDistrict", doc)
    rn = str(root.GetPath())
    counts: dict[str, int] = {}

    # 1. Lars Moisture Farm (v4 exact pivot [-17341.6, 123.45346, 47334.1])
    lf_en = (-17341.6, -47334.1)
    lf_y = 123.45346
    lf = make_site_xform(st, rn, "LarsMoistureFarm", (lf_en[0], lf_y, -lf_en[1]), {
        "siteId": "lars_homestead",
        "v4OriginEN": list(lf_en),
        "groundYSource": "landmarks/work/mgr-landmarks/farm-palace/v001/terrain-contract.json",
        "pitRadiusExclusionM": 9.5,
        "note": "Avoids sunken courtyard aperture (r=8.25 m). Dresses rim berm, garage yard, Shmi graves, 16-unit vaporator array & Jawa halt.",
    })
    # Rim berm stones wrapping r=9.8..12.2 m outside pit lip
    rng = random.Random(303)
    rim = f"{lf}/CourtyardRimBerm"
    UsdGeom.Xform.Define(st, rim)
    for i in range(18):
        ang = (2.0 * math.pi * i) / 18.0
        deg = math.degrees(ang)
        if 10.0 <= deg <= 45.0:
            continue  # leave dome porch entrance clear
        r = rng.uniform(9.9, 12.1)
        place_asset(st, def_prims, rim, f"berm_stone_{i:02d}", "talus2" if i % 2 == 0 else "boulder1",
                    math.cos(ang) * r, math.sin(ang) * r,
                    yaw_deg=rng.uniform(0, 360), scale=rng.uniform(0.32, 0.58) if i % 2 else rng.uniform(0.55, 0.9),
                    dy_override=-0.16, embed_m=0.0, role="pit_rim_berm")
    # Garage/entry utility apron (offset +8 east, -10 north => +8, -10 USD south)
    yard = f"{lf}/GarageAndUtilityYard"
    UsdGeom.Xform.Define(st, yard)
    lars_props = [
        ("dome_cistern", "tankwater_03", 12.5, 4.0, 220.0),
        ("dome_purifier", "waterpurifier_01", 11.4, 3.6, 220.0),
        ("garage_standin", "anchor_garage", 14.0, -14.0, 135.0),
        ("garage_cables", "cableground_01", 10.5, -10.5, 45.0),
        ("garage_comp", "compressor", 11.5, -7.8, 120.0),
        ("garage_toolbox", "metal_toolbox", 10.8, -6.8, 15.0),
        ("garage_jerrycan", "metal_jerrycan", 10.4, -6.3, 60.0),
        ("garage_propane", "propane_tank", 12.2, -6.4, 0.0),
        ("garage_panel", "controlpanel_01", 11.8, -8.2, 135.0),
        ("garage_powerbox", "power_box_01", 12.8, -9.2, 45.0),
        ("garage_crates", "box_stack", 16.5, -8.5, 135.0),
        ("garage_barrel_01", "barrel_01", 15.2, -7.2, 0.0),
        ("garage_barrel_02", "barrel_03", 15.8, -6.6, 25.0),
        ("luke_speeder_x34_proxy", "landspeeder_02", 18.0, 12.0, 118.0),
        ("family_speeder_v35_proxy", "landspeeder_03", 23.0, -4.0, 145.0),
        ("grave_shmi_01", "boulder1", -21.0, -16.0, 15.0),
        ("grave_shmi_02", "boulder1", -22.8, -14.6, 80.0),
        ("grave_shmi_03", "boulder1", -24.4, -13.2, 145.0),
        ("rim_mooring", "beastmooring_01", 16.0, 18.5, 30.0),
    ]
    for nm, akey, dx, dz, yaw in lars_props:
        sc = 0.24 if nm.startswith("grave_") else 1.0
        dy_ov = -0.18 if nm.startswith("grave_") else None
        extra = {"suppressWhenLarsGarageBuilt": True} if akey == "anchor_garage" else None
        if "proxy" in nm:
            extra = {"standInFor": "landspeeder_x34" if "x34" in nm else "landspeeder_v35"}
        place_asset(st, def_prims, yard, nm, akey, dx, dz, yaw_deg=yaw, scale=sc, dy_override=dy_ov,
                    embed_m=0.03, role="lars_yard", extra_meta=extra)
    place_hook(st, yard, "hook_shmi_graves", -22.8, 0.8, -14.6, 135.0, "hero_missing_mesh", "lars_shmi_graves", "Three canon AOTC grave stones facing the twin sunset")

    # Canon-radius perimeter moisture-vaporator array (16 vaporators, 26..135 m radius!)
    vap_grp = f"{lf}/PerimeterVaporatorArray"
    UsdGeom.Xform.Define(st, vap_grp)
    vap_types = ["bf_moisturevaporator_01", "bf_moisturevaporator_02", "gx8", "vaporator", "bf_vaporator_01", "vaporator_tall"]
    vap_ring = [
        # Inner ring (26..42 m) — clearly visible in establishing homestead shots
        (-28.0, 18.0), (-34.0, -4.0), (-18.0, -32.0), (8.0, -34.0), (34.0, -24.0), (38.0, 8.0),
        (26.0, 28.0), (-4.0, 32.0),
        # Outer working farm grid (65..135 m) — inhabited horizon!
        (-68.0, 42.0), (-82.0, -18.0), (-54.0, -76.0), (14.0, -92.0), (76.0, -64.0), (96.0, 22.0),
        (68.0, 86.0), (-18.0, 108.0),
    ]
    for i, (vx, vz) in enumerate(vap_ring):
        vkey = vap_types[i % len(vap_types)]
        place_asset(st, def_prims, vap_grp, f"vaporator_{i:02d}", vkey, vx, vz,
                    yaw_deg=rng.uniform(0, 360), embed_m=0.35 if vkey != "vaporator_tall" else 0.45,
                    role="moisture_vaporator")
        if i % 3 == 0:
            place_asset(st, def_prims, vap_grp, f"vap_utility_{i:02d}", "utility_box_01", vx + 1.4, vz + 0.8,
                        yaw_deg=rng.uniform(0, 360), embed_m=0.02, role="vaporator_service")

    # Jawa sandcrawler droid-sale halt 130 m SW of dome (ANH iconic scene)
    jawa_halt = f"{lf}/JawaDroidSaleHalt"
    UsdGeom.Xform.Define(st, jawa_halt)
    jx, jz = -62.0, 118.0
    place_asset(st, def_prims, jawa_halt, "jawa_crawler_halt", "bf_sandcrawler", jx, jz, yaw_deg=52.0, embed_m=0.15, role="sandcrawler_halt")
    place_asset(st, def_prims, jawa_halt, "jawa_scrap_01", "junk_wreck_m04", jx + 16.0, jz - 12.0, yaw_deg=35.0, embed_m=0.04, role="jawa_sale")
    place_asset(st, def_prims, jawa_halt, "jawa_crates_01", "box_stack", jx + 12.0, jz - 14.0, yaw_deg=10.0, embed_m=0.03, role="jawa_sale")
    place_hook(st, jawa_halt, "hook_droid_lineup", jx + 14.0, 0.0, jz - 16.0, 142.0, "droid_promote_glb", "r2d2_r5d4_c3po", "R5-D4 motivator blow & R2-D2 sale line-up")
    counts["lars_life"] = add_life_cluster(st, def_prims, lf, [
        ("owen_proxy", "person_farmer", 6.5, 8.5, 315.0, "farm_inspect"),
        ("beru_proxy", "person_townsfolk_b", 5.0, 9.8, 300.0, "farm_idle"),
        ("gonk_sale", "bf_gonk", jx + 11.5, jz - 17.5, 142.0, "droid_lineup"),
        ("treadwell_sale", "bf_treadwell", jx + 13.5, jz - 18.8, 142.0, "droid_lineup"),
        ("jawa_01", "jawa", jx + 10.5, jz - 15.0, 140.0, "jawa_haggle"),
        ("jawa_02", "jawa", jx + 15.5, jz - 13.5, 155.0, "jawa_haggle"),
        ("jawa_03", "jawa", jx + 17.0, jz - 15.2, 165.0, "jawa_guard"),
        ("scurrier_farm", "bf_scurrier", 22.0, 8.0, 90.0, "critter_dart"),
    ])

    # 2. Tosche Station (v4 [-143.3, 117.044, 44370.2], fixing stale town layout (500, -20500))
    ts_en = (-143.3, -44370.2)
    ts_s = ts.sample_en(*ts_en)
    ts_y = 117.044
    tst = make_site_xform(st, rn, "ToscheStation", (ts_en[0], ts_y, -ts_en[1]), {
        "siteId": "tosche_station",
        "v4OriginEN": list(ts_en),
        "groundYSource": "work/agy-landmarks-scene-v001/landmark_grounding_patch.json (near 125 m sample)",
        "legacyTownOffsetNote": "town/tosche_station/v001/layout.json uses stale regionX=500, regionZ=-20500.",
    })
    tosche_items = [
        ("tosche_main", "tosche_main", 0.0, 0.0, 250.0, "building"),
        ("tosche_garage", "anchor_garage", 26.0, 6.0, 250.0, "building"),
        ("tosche_reactor", "tosche_reactor", 14.0, -26.0, 250.0, "building"),
        ("tosche_tanks", "hero_tanks", -14.0, 16.0, 200.0, "industrial"),
        ("tosche_junk", "hero_junk", 34.0, 18.0, 120.0, "industrial"),
        # Power station pylons, condensers, conduits & cable runs
        ("pylon_nw", "vaporator_tall", -22.0, -28.0, 0.0, "power_pylon"),
        ("pylon_ne", "vaporator_tall", 36.0, -30.0, 90.0, "power_pylon"),
        ("pylon_sw", "vaporator_tall", -26.0, 28.0, 180.0, "power_pylon"),
        ("pylon_se", "vaporator_tall", 42.0, 26.0, 270.0, "power_pylon"),
        ("condenser_01", "bf_moisturevaporator_01", 6.0, -34.0, 250.0, "condenser"),
        ("condenser_02", "bf_moisturevaporator_02", 22.0, -34.0, 250.0, "condenser"),
        ("condenser_03", "bf_vaporator_01", 2.0, -36.0, 70.0, "condenser"),
        ("aircon_01", "aircon_unit", 14.0, -18.0, 160.0, "condenser"),
        ("airduct_01", "airduct_circ", 12.0, -19.5, 70.0, "condenser"),
        ("cable_reactor_main", "cableground_02", 7.0, -13.0, 20.0, "conduit"),
        ("cable_main_garage", "cableground_01", 14.0, 4.0, 95.0, "conduit"),
        ("powerbox_01", "power_box_01", 10.5, -18.0, 70.0, "conduit"),
        ("powerbox_02", "power_box_01", -11.5, 10.0, 250.0, "conduit"),
        ("utilbox_01", "utility_box_01", 17.5, -18.0, 160.0, "conduit"),
        ("utilbox_02", "utility_box_01", -14.0, -6.0, 250.0, "conduit"),
        ("comp_tosche", "compressor", 21.5, 12.5, 160.0, "service"),
        ("watertank_ts", "tankwater_03", -15.5, -12.0, 70.0, "service"),
        ("machinewall_ts", "machinewall_01", 19.0, 0.5, 250.0, "service"),
        ("ctrl_01", "controlpanel_01", 16.5, 13.0, 250.0, "service"),
        # 6 parked speeders (per sources/tosche_station.json)
        ("speeder_01", "landspeeder_02", -12.0, 2.0, 160.0, "speeder_parking"),
        ("speeder_02", "landspeeder_03", -16.0, 5.5, 168.0, "speeder_parking"),
        ("speeder_03", "landspeeder_02", -20.0, 9.0, 152.0, "speeder_parking"),
        ("speeder_04", "landspeeder_03", 12.0, 18.0, 205.0, "speeder_parking"),
        ("speeder_05", "landspeeder_02", 26.0, 16.5, 240.0, "speeder_parking"),
        ("speeder_06", "landspeeder_03", 30.0, -8.5, 255.0, "speeder_parking"),
        # Hangout awning & benches outside
        ("hangout_awning", "awning_b", -12.5, -6.0, 250.0, "hangout"),
        ("hangout_tarp", "tarp_01", -9.0, 8.0, 160.0, "hangout"),
        ("table_ts_01", "tableoutdoor", -12.5, -5.2, 25.0, "hangout"),
        ("table_ts_02", "tableoutdoor", -13.8, -7.2, 70.0, "hangout"),
        ("stool_ts_01", "metal_stool_02", -11.8, -5.2, 90.0, "hangout"),
        ("stool_ts_02", "metal_stool_02", -13.2, -5.2, 270.0, "hangout"),
        ("stool_ts_03", "metal_stool_02", -13.1, -7.2, 110.0, "hangout"),
        ("bbq_ts", "bbq_01", -15.0, -8.0, 250.0, "hangout"),
        ("crate_ts_01", "box_stack", 24.0, 13.5, 160.0, "service"),
        ("barrel_ts_01", "barrel_01", 22.0, 14.2, 0.0, "service"),
        ("barrel_ts_02", "barrel_03", 22.7, 14.5, 40.0, "service"),
        ("toolbox_ts", "metal_toolbox", 23.0, 12.8, 12.0, "service"),
        ("torch_ts_01", "torch_s01", -12.0, -1.0, 0.0, "lighting"),
        ("torch_ts_02", "torch_s01", -10.0, 4.0, 0.0, "lighting"),
    ]
    for nm, akey, dx, dz, yaw, role in tosche_items:
        place_asset(st, def_prims, tst, nm, akey, dx, dz, yaw_deg=yaw,
                    embed_m=0.4 if role in ("power_pylon", "condenser") else 0.05, role=role)
    place_hook(st, tst, "hook_tosche_power_pylon", -22.0, 8.0, -28.0, 0.0, "hero_missing_mesh", "tosche_power_pylon", "Bespoke 14 m industrial power-converter condenser mast & conduit hatch")
    place_hook(st, tst, "hook_skyhopper_pad", -36.0, 0.0, -8.0, 110.0, "vehicle_missing_hero", "t16_skyhopper", "Luke/Fixer T-16 Skyhopper parking pad")
    counts["tosche_life"] = add_life_cluster(st, def_prims, tst, [
        ("fixer_proxy", "person_farmer", -12.0, -6.0, 45.0, "hangout_sit"),
        ("camie_proxy", "person_townsfolk_b", -13.5, -6.6, 225.0, "hangout_sit"),
        ("mechanic_01", "person_townsfolk_c", 23.0, 10.5, 250.0, "repair_idle"),
        ("gonk_ts", "bf_gonk", 16.0, -16.0, 190.0, "droid_power"),
        ("treadwell_ts", "bf_treadwell", 24.5, 11.2, 160.0, "droid_repair_idle"),
        ("scurrier_ts", "bf_scurrier", -6.0, 15.0, 35.0, "critter_dart"),
    ])

    # 3. Anchorhead Main Street & Vaporator Farm (v4 [-38.6, 101.034, 42372.9])
    ah_en = (-38.6, -42372.9)
    ah_y = 101.034
    ah = make_site_xform(st, rn, "AnchorheadDistrict", (ah_en[0], ah_y, -ah_en[1]), {
        "siteId": "anchorhead",
        "v4OriginEN": list(ah_en),
        "groundYSource": "work/agy-landmarks-scene-v001/landmark_grounding_patch.json (near 125 m sample)",
        "legacyTownOffsetNote": "town/anchorhead/v001/layout.json uses stale regionX=-2000, regionZ=-20000.",
    })
    ah_items = [
        ("anchor_store", "anchor_store", -14.0, -20.0, 180.0, "landmark"),
        ("anchor_cantina", "anchor_cantina", 26.0, 20.0, 0.0, "landmark"),
        ("anchor_shed", "anchor_shed", 120.0, -32.0, 180.0, "landmark"),
        ("anchor_garage_w", "anchor_garage", -74.0, 22.0, 0.0, "landmark"),
        ("anchor_garage_e", "anchor_garage", 72.0, 26.0, 0.0, "landmark"),
        ("cistern_01", "anchor_cistern", -48.0, -48.0, 90.0, "cistern"),
        ("cistern_02", "anchor_cistern", 52.0, -56.0, 0.0, "cistern"),
        ("cistern_03", "anchor_cistern", -62.0, 58.0, 0.0, "cistern"),
        # Main street adobe houses (x east, z south = -z_north)
        ("house_01", "anchor_house", -44.0, -18.0, 180.0, "block"),
        ("house_02", "anchor_house", -30.0, -19.0, 180.0, "block"),
        ("house_03", "anchor_house", 8.0, -18.0, 180.0, "block"),
        ("house_04", "anchor_house", 24.0, -20.0, 180.0, "block"),
        ("house_05", "anchor_house", 40.0, -19.0, 180.0, "block"),
        ("house_06", "anchor_house", -42.0, 19.0, 0.0, "block"),
        ("house_07", "anchor_house", -22.0, 18.0, 0.0, "block"),
        ("house_08", "anchor_house", -4.0, 20.0, 0.0, "block"),
        ("house_09", "anchor_house", 46.0, 20.0, 0.0, "block"),
        ("house_10", "espa_cell_dome", 62.0, -18.0, 90.0, "block"),
        # Street dressing (awnings, stalls, crates, carpets, speeders, moorings, torches)
        ("awning_ah_01", "awning_a", -14.0, -13.0, 180.0, "street_prop"),
        ("awning_ah_02", "awning_b", 26.0, 13.0, 0.0, "street_prop"),
        ("stall_ah_01", "stall_awning", -6.0, -13.0, 180.0, "street_prop"),
        ("stall_ah_02", "stall_a", 12.0, -12.5, 180.0, "street_prop"),
        ("fruit_ah_01", "fruit_01", -6.2, -12.6, 0.0, "street_prop"),
        ("carpet_ah_01", "carpet_med", 18.0, 12.5, 0.0, "street_prop"),
        ("pot_ah_01", "ceramic_pot", -10.5, -14.0, 20.0, "street_prop"),
        ("vase_ah_01", "ceramic_vase_01", -10.1, -14.2, 45.0, "street_prop"),
        ("basket_ah_01", "wicker_basket", 12.6, -12.2, 30.0, "street_prop"),
        ("tank_ah_01", "tankwater_03", -22.0, -24.0, 0.0, "street_prop"),
        ("moor_ah_01", "beastmooring_01", 19.0, 13.0, 0.0, "street_prop"),
        ("moor_ah_02", "beastmooring_02", -20.0, 12.0, 90.0, "street_prop"),
        ("speeder_ah_01", "landspeeder_02", -2.0, -8.5, 92.0, "street_prop"),
        ("speeder_ah_02", "landspeeder_03", 38.0, 9.0, 268.0, "street_prop"),
        ("crate_ah_01", "box_stack", 106.0, -24.0, 15.0, "street_prop"),
        ("crate_ah_02", "box_wallstack", -64.0, 16.0, 90.0, "street_prop"),
        ("barrel_ah_01", "barrel_01", -62.5, 15.0, 0.0, "street_prop"),
        ("torch_ah_01", "torch_s01", -18.0, -12.5, 0.0, "street_prop"),
        ("torch_ah_02", "torch_s01", 22.0, 12.5, 0.0, "street_prop"),
        ("torch_ah_03", "torch_s01", 30.0, 12.5, 0.0, "street_prop"),
    ]
    for i in range(12):
        ang = (2.0 * math.pi * i) / 12.0
        r = 105.0 + (i % 3) * 24.0
        ah_items.append((f"vap_ah_{i:02d}", ["gx8", "bf_moisturevaporator_01", "bf_moisturevaporator_02", "vaporator"][i % 4],
                         math.cos(ang) * r, math.sin(ang) * r * 0.72, rng.uniform(0, 360), "vaporator_farm"))
    for nm, akey, dx, dz, yaw, role in ah_items:
        place_asset(st, def_prims, ah, nm, akey, dx, dz, yaw_deg=yaw,
                    embed_m=0.3 if role == "vaporator_farm" else 0.05, role=role)
    counts["anchorhead_life"] = add_life_cluster(st, def_prims, ah, [
        ("farmer_01", "person_farmer", -14.0, -12.0, 180.0, "store_chat"),
        ("farmer_02", "person_farmer", 25.0, 11.5, 10.0, "cantina_entry"),
        ("town_01", "person_townsfolk_b", -5.5, -11.5, 180.0, "vendor_stall_idle"),
        ("town_02", "person_townsfolk_c", 4.0, -6.0, 90.0, "street_walk"),
        ("gonk_ah", "bf_gonk", -66.0, 15.0, 90.0, "droid_patrol"),
        ("treadwell_ah", "bf_treadwell", 68.0, 19.0, 180.0, "droid_repair_idle"),
        ("bantha_ah", "bantha", 18.0, 15.5, 80.0, "beast_moored"),
        ("dewback_ah", "dewback", -21.0, 13.8, 250.0, "beast_moored"),
        ("scurrier_ah", "bf_scurrier", 12.0, -2.0, 270.0, "critter_dart"),
    ])

    # 4. Bestine Capitol Square, Starport Apron & Junkyard (v4 [-60518.3, Y, -18399.8])
    be_en = (-60518.3, 18399.8)
    be_s = ts.sample_en(*be_en)
    be = make_site_xform(st, rn, "BestineDistrict", (be_en[0], be_s["h_m"], -be_en[1]), {
        "siteId": "bestine",
        "v4OriginEN": list(be_en),
        "terrainSampleSrc": be_s["src"],
        "legacyTownOffsetNote": "town/bestine/v001/layout.json uses stale regionX=-56353.1, regionZ=-147739.9.",
    })
    be_items = [
        ("bestine_capitol", "bestine_capitol", 0.0, -70.0, 180.0, "civic_landmark"),
        ("bestine_cantina", "bestine_cantina", 60.0, 30.0, 270.0, "civic_landmark"),
        ("capitol_dome", "hero_eisleydome", -58.0, -64.0, 0.0, "civic_block"),
        ("capitol_tower_w", "hero_eisleytower", -34.0, -52.0, 0.0, "civic_block"),
        ("capitol_tower_e", "hero_eisleytower", 34.0, -52.0, 0.0, "civic_block"),
        ("plaza_arch_n", "hero_eisleyarch", 0.0, -34.0, 0.0, "civic_block"),
        ("plaza_arch_s", "hero_eisleyarch", 0.0, 34.0, 180.0, "civic_block"),
        ("civic_house_w1", "anchor_house", -44.0, -18.0, 90.0, "civic_block"),
        ("civic_house_w2", "hero_espahouse", -44.0, 18.0, 90.0, "civic_block"),
        ("civic_house_e1", "anchor_house", 46.0, -18.0, 270.0, "civic_block"),
        ("civic_house_e2", "hero_espahouse", 62.0, -18.0, 270.0, "civic_block"),
        ("starport_bay_01", "hero_dockingbay", 118.0, 62.0, 113.0, "starport"),
        ("starport_bay_02", "hero_dockingbay", 156.0, 24.0, 203.0, "starport"),
        ("junkyard_wall_n", "windbreak", -98.0, 72.0, 0.0, "junkyard"),
        ("junkyard_wall_e", "windbreak", -88.0, 82.0, 90.0, "junkyard"),
        ("junkyard_pod", "podengine", -98.0, 86.0, 42.0, "junkyard"),
        ("junkyard_wreck_01", "junk_wreck_m02", -104.0, 82.0, 15.0, "junkyard"),
        ("junkyard_wreck_02", "junk_wreck_m04", -94.0, 90.0, 130.0, "junkyard"),
        ("junkyard_scrap", "junk_scrap_s01", -92.0, 79.0, 75.0, "junkyard"),
        # Plaza market & starport dressing
        ("awning_be_01", "awning_b", -18.0, -24.0, 15.0, "plaza_prop"),
        ("awning_be_02", "awning_a", 18.0, -24.0, 345.0, "plaza_prop"),
        ("stall_be_01", "stall_awning", -16.0, -21.0, 90.0, "plaza_prop"),
        ("stall_be_02", "stall_awning", 16.0, -21.0, 270.0, "plaza_prop"),
        ("carpet_be_01", "carpet_large", 0.0, -44.0, 0.0, "plaza_prop"),
        ("fruit_be_01", "fruit_01", -15.8, -20.5, 0.0, "plaza_prop"),
        ("vase_be_01", "ceramic_pot", 14.8, -21.8, 25.0, "plaza_prop"),
        ("tank_be_01", "tankwater_03", 98.0, 46.0, 90.0, "starport_prop"),
        ("cable_be_01", "cableground_02", 112.0, 44.0, 45.0, "starport_prop"),
        ("crate_be_01", "box_stack", 96.0, 50.0, 18.0, "starport_prop"),
        ("speeder_be_01", "landspeeder_02", -12.0, 6.0, 88.0, "plaza_prop"),
        ("speeder_be_02", "landspeeder_03", 14.0, 10.0, 272.0, "plaza_prop"),
        ("moor_be_01", "beastmooring_01", 46.0, 32.0, 90.0, "plaza_prop"),
        ("vap_be_01", "bf_moisturevaporator_01", -72.0, -34.0, 0.0, "vaporator"),
        ("vap_be_02", "bf_moisturevaporator_02", 82.0, -46.0, 180.0, "vaporator"),
        ("torch_be_01", "torch_s01", -6.5, -48.0, 0.0, "lighting"),
        ("torch_be_02", "torch_s01", 6.5, -48.0, 0.0, "lighting"),
    ]
    for nm, akey, dx, dz, yaw, role in be_items:
        place_asset(st, def_prims, be, nm, akey, dx, dz, yaw_deg=yaw, embed_m=0.05, role=role)
    counts["bestine_life"] = add_life_cluster(st, def_prims, be, [
        ("cap_guard_01", "person_townsfolk_c", -4.0, -51.0, 0.0, "guard_idle"),
        ("cap_guard_02", "person_townsfolk_c", 4.0, -51.0, 0.0, "guard_idle"),
        ("merchant_01", "person_townsfolk_b", -14.0, -20.0, 90.0, "vendor_stall_idle"),
        ("merchant_02", "person_farmer", 14.0, -20.0, 270.0, "vendor_stall_idle"),
        ("dock_gonk", "bf_gonk", 102.0, 48.0, 110.0, "droid_patrol"),
        ("dock_treadwell", "bf_treadwell", 104.0, 50.0, 140.0, "droid_repair_idle"),
        ("be_dewback", "dewback", 48.0, 34.0, 260.0, "beast_moored"),
        ("be_bantha", "bantha", -66.0, 28.0, 70.0, "beast_moored"),
    ])

    # 5. Four Outer Settlements (Freetown/Mos Pelgo, Wayfar, Mos Taike, Mos Entha)
    outposts = [
        ("Freetown_MosPelgo", "freetown", (27230.6, 331338.2), [
            ("pelgo_saloon", "pelgo_saloon", 0.0, -14.0, 180.0),
            ("pelgo_tower_w", "pelgo_tower", -62.0, -16.0, 0.0),
            ("pelgo_tower_e", "pelgo_tower", 58.0, 15.0, 0.0),
            ("pelgo_mine", "pelgo_mine", 82.0, -48.0, 225.0),
            ("pelgo_house_01", "pelgo_house", -28.0, -14.0, 180.0),
            ("pelgo_house_02", "pelgo_house", 26.0, -14.0, 180.0),
            ("pelgo_house_03", "pelgo_house", -24.0, 16.0, 0.0),
            ("pelgo_house_04", "pelgo_house", 22.0, 16.0, 0.0),
            ("awning_ft", "awning_a", 0.0, -5.5, 180.0),
            ("speeder_ft", "landspeeder_02", -12.0, 2.0, 90.0),
            ("tank_ft", "tankwater_03", -16.0, -22.0, 0.0),
            ("vap_ft", "gx8", -46.0, 28.0, 45.0),
            ("crates_ft", "box_stack", 14.0, -8.0, 15.0),
        ], [("marshal_proxy", "person_farmer", 0.0, -4.0, 0.0, "patrol_main_street"),
            ("bantha_ft", "bantha", -36.0, 10.0, 80.0, "beast_moored")]),
        ("Wayfar_SaltPost", "wayfar", (78101.3, -77580.4), [
            ("wayfar_water", "wayfar_water", 0.0, -24.0, 180.0),
            ("wayfar_cantina", "wayfar_cantina", -38.0, -15.0, 180.0),
            ("wayfar_office_e", "wayfar_office", 32.0, -13.0, 180.0),
            ("wayfar_store", "anchor_store", -34.0, 17.0, 0.0),
            ("wayfar_windbreak_n", "windbreak", -18.0, -42.0, 0.0),
            ("wayfar_windbreak_w", "windbreak", -64.0, 0.0, 90.0),
            ("wayfar_house_01", "frontier_house", 40.0, 14.0, 0.0),
            ("wayfar_house_02", "frontier_house", -52.0, 16.0, 0.0),
            ("vap_wf_01", "bf_moisturevaporator_01", -12.0, -32.0, 0.0),
            ("vap_wf_02", "bf_moisturevaporator_02", 12.0, -32.0, 180.0),
            ("speeder_wf", "landspeeder_03", 10.0, 2.0, 260.0),
            ("crates_wf", "box_wallstack", -26.0, -12.0, 90.0),
        ], [("trader_wf", "person_townsfolk_b", -4.0, -10.0, 0.0, "vendor_stall_idle"),
            ("gonk_wf", "bf_gonk", 6.0, -18.0, 180.0, "droid_idle")]),
        ("MosTaike_Outpost", "mos_taike", (-121199.6, 90950.4), [
            ("taike_cantina", "taike_cantina", -16.0, -8.0, 90.0),
            ("taike_mayor", "taike_mayor", 14.0, -14.0, 270.0),
            ("taike_garage", "anchor_garage", 18.0, 25.0, 270.0),
            ("taike_wall_n", "taike_wall", 0.0, -42.0, 0.0),
            ("taike_wall_w", "taike_wall", -42.0, 0.0, 90.0),
            ("taike_wall_e", "taike_wall", 42.0, 0.0, 90.0),
            ("taike_house_01", "frontier_house", -22.0, 18.0, 0.0),
            ("taike_house_02", "frontier_house", -4.0, 20.0, 0.0),
            ("taike_crawler_halt", "bf_sandcrawler", 30.0, 74.0, 60.0),
            ("awning_mt", "awning_a", -8.0, -4.0, 90.0),
            ("crates_mt", "box_stack", 24.0, 60.0, 35.0),
        ], [("jawa_mt_01", "jawa", 18.0, 64.0, 180.0, "jawa_haggle"),
            ("mayor_mt", "person_townsfolk_c", 4.0, -12.0, 270.0, "civic_idle")]),
        ("MosEntha_TradingTown", "mos_entha", (-126766.4, 96695.9), [
            ("entha_hub_nw", "entha_hub", -52.0, -52.0, 135.0),
            ("entha_hub_ne", "entha_hub", 52.0, -52.0, 225.0),
            ("entha_casino", "entha_casino", 26.0, 30.0, 270.0),
            ("entha_townhouse", "entha_townhouse", -34.0, -28.0, 90.0),
            ("entha_pen", "entha_pen", -68.0, -68.0, 180.0),
            ("entha_house_01", "frontier_house", 0.0, -22.0, 180.0),
            ("entha_house_02", "hero_espahouse", 24.0, -20.0, 180.0),
            ("awning_me_01", "awning_b", 12.0, 22.0, 0.0),
            ("stall_me_01", "stall_awning", -14.0, 12.0, 90.0),
            ("vap_me_01", "bf_moisturevaporator_01", -82.0, -32.0, 0.0),
            ("speeder_me_01", "landspeeder_02", -8.0, -4.0, 90.0),
        ], [("bantha_me_01", "bantha", -66.0, -66.0, 15.0, "pen_idle"),
            ("bantha_me_02", "bantha", -71.0, -65.0, 120.0, "pen_idle"),
            ("town_me_01", "person_townsfolk_b", 10.0, 18.0, 0.0, "market_walk")]),
    ]
    for grp_nm, sid, (oe, on), items, life_specs in outposts:
        os_s = ts.sample_en(oe, on)
        op = make_site_xform(st, rn, grp_nm, (oe, os_s["h_m"], -on), {
            "siteId": sid,
            "v4OriginEN": [oe, on],
            "terrainSampleSrc": os_s["src"],
            "province": os_s["province"],
        })
        for nm, akey, dx, dz, yaw in items:
            place_asset(st, def_prims, op, nm, akey, dx, dz, yaw_deg=yaw, embed_m=0.05, role="outpost_dressing")
        counts[f"{sid}_life"] = add_life_cluster(st, def_prims, op, life_specs)

    st.GetRootLayer().Save()
    return {
        "file": "homestead_anchorhead_tosche.usda",
        "life_anchors": counts,
        "sites": ["LarsMoistureFarm", "ToscheStation", "AnchorheadDistrict", "BestineDistrict",
                  "Freetown_MosPelgo", "Wayfar_SaltPost", "MosTaike_Outpost", "MosEntha_TradingTown"],
    }


def build_outlands_camps(def_prims: dict[str, str], ts: TerrainSampler) -> dict[str, Any]:
    doc = "Kenobi's Jundland Hermitage (100%-rock mesa bench), Kenobi's Cave, Tusken Camps (Shmi & Needles), Beggar's Canyon Outpost, Jawa Sandcrawler Halt with twin-caterpillar track corridor, Escape Pod debris site, and Krayt Dragon Skeleton."
    st, root = new_district_stage("outlands_camps.usda", "OutlandsCampsDistrict", doc)
    rn = str(root.GetPath())
    counts: dict[str, int] = {}
    rng = random.Random(404)

    # 1. Kenobi's Jundland Hermitage on 100%-rock mesa bench (from kenobi_jundland_audit.json!)
    kh_en = (-115398.3, 30431.1)
    kh_y = 65.92
    kh = make_site_xform(st, rn, "KenobiHermitage_RockBench", (kh_en[0], kh_y, -kh_en[1]), {
        "siteId": "ben_kenobi_home",
        "benchLatLonDeg": [33.9238996, 6.4771271],
        "distFromLarsKm": 125.148,
        "rockShare": 1.0,
        "alternateHeldHypotheses": "nominal_131km=[-123150.7,-11.77,-29905.2], v4_136km=[-127189.3,-5.42,-32852.8]",
        "note": "Stand-in stone dome hut until bespoke twin-vault Amghar mosque mesh (ben_kenobi_home) is generated.",
    })
    kh_items = [
        ("hermitage_hut_standin", "anchor_house", 0.0, 0.0, 215.0, 1.08, "standin_ben_kenobi_home"),
        ("courtyard_wall_n", "windbreak", -3.0, -7.2, 5.0, 0.85, "courtyard_wall"),
        ("courtyard_wall_w", "windbreak", -7.8, -1.5, 92.0, 0.72, "courtyard_wall"),
        ("courtyard_wall_e", "windbreak", 7.4, -2.5, 88.0, 0.65, "courtyard_wall"),
        ("kenobi_vaporator", "gx8", 8.8, 6.4, 140.0, 1.0, "vaporator"),
        ("kenobi_cistern", "tankwater_03", -5.8, -5.2, 20.0, 1.0, "water"),
        ("kenobi_purifier", "waterpurifier_01", -4.7, -4.8, 20.0, 1.0, "water"),
        ("kenobi_pipe", "pipewall_01", -4.1, -3.5, 35.0, 1.0, "water"),
        ("kenobi_tarp", "tarp_m04", 2.0, 6.2, 25.0, 0.85, "shade"),
        ("kenobi_carpet", "carpet_med", 1.8, 5.6, 25.0, 1.0, "prop"),
        ("kenobi_table", "tableoutdoor", 2.2, 5.8, 12.0, 1.0, "prop"),
        ("kenobi_stool", "metal_stool_02", 1.5, 5.8, 90.0, 1.0, "prop"),
        ("kenobi_pot", "ceramic_pot", -2.8, 4.4, 15.0, 1.0, "prop"),
        ("kenobi_jug", "jug_01", 2.2, 5.9, 40.0, 1.0, "prop"),
        ("kenobi_basket", "wicker_basket", -3.3, 4.6, 65.0, 1.0, "prop"),
        ("kenobi_mooring", "beastmooring_01", -9.5, 7.2, 45.0, 1.0, "mooring"),
        ("kenobi_speeder_arrival", "landspeeder_02", 12.5, 11.0, 125.0, 1.0, "vehicle_standin"),
    ]
    for nm, akey, dx, dz, yaw, sc, role in kh_items:
        place_asset(st, def_prims, kh, nm, akey, dx, dz, yaw_deg=yaw, scale=sc, embed_m=0.04, role=role)
    # Surrounding Jundland rock bench boulders
    for i in range(14):
        ang = (2.0 * math.pi * i) / 14.0
        r = rng.uniform(13.5, 24.0)
        place_asset(st, def_prims, kh, f"bench_rock_{i:02d}", ["sandstone_01", "boulder2", "talus1", "talus2"][i % 4],
                    math.cos(ang) * r, math.sin(ang) * r, yaw_deg=rng.uniform(0, 360),
                    scale=rng.uniform(1.1, 2.3), dy_override=-0.35, embed_m=0.0, role="bench_rock")
    place_hook(st, kh, "hook_ben_kenobi_home_hero", 0.0, 0.0, 0.0, 215.0, "hero_missing_mesh", "ben_kenobi_home", "Replace anchor_house stand-in with bespoke Amghar twin-vault stone dome hut (7.7x3.7x8.0 m + 5x2.3x6.0 m wing)")
    place_hook(st, kh, "hook_eopie_kenobi", -10.5, 0.0, 8.2, 60.0, "creature_missing_hero", "eopie", "Kenobi's eopie mount tethered at mooring post")
    place_hook(st, kh, "hook_ben_luke_arrival", 2.0, 0.0, 7.2, 200.0, "npc_missing_hero", "ben_kenobi_anh", "Ben Kenobi, Luke, R2-D2 & C-3PO arrival anchor")

    # 2. Kenobi's Cave (Jundland rock outcrop above Lars farm country)
    kc_en = (-14245.0, -38883.6)
    kc_s = ts.sample_en(*kc_en)
    kc = make_site_xform(st, rn, "KenobiCave_Jundland", (kc_en[0], kc_s["h_m"], -kc_en[1]), {
        "siteId": "ben_kenobi_cave",
        "v4OriginEN": list(kc_en),
        "terrainSampleSrc": kc_s["src"],
    })
    for i in range(10):
        ang = math.radians(-140 + i * 28)
        r = rng.uniform(5.5, 11.0)
        place_asset(st, def_prims, kc, f"cave_rock_{i:02d}", "sandstone_01" if i % 2 == 0 else "boulder2",
                    math.cos(ang) * r, math.sin(ang) * r, yaw_deg=rng.uniform(0, 360),
                    scale=rng.uniform(1.6, 3.0), dy_override=-0.5, embed_m=0.0, role="cave_outcrop")
    for nm, akey, dx, dz, yaw in [
        ("cave_tarp", "tarp_01", 0.0, 3.8, 10.0),
        ("cave_carpet", "carpet_med", 0.0, 2.2, 0.0),
        ("cave_pot", "ceramic_pot", -1.6, 2.8, 30.0),
        ("cave_jug", "jug_01", 1.2, 2.4, 80.0),
        ("cave_basket", "wicker_basket", 1.8, 3.1, 120.0),
        ("cave_mooring", "beastmooring_01", -5.5, 7.5, 20.0),
        ("cave_torch", "torch_s01", 2.4, 3.6, 0.0),
    ]:
        place_asset(st, def_prims, kc, nm, akey, dx, dz, yaw_deg=yaw, embed_m=0.03, role="cave_prop")
    place_hook(st, kc, "hook_cave_portal", 0.0, 0.0, -2.5, 0.0, "hero_missing_mesh", "ben_kenobi_cave", "Rock-cut cave mouth portal + wooden shelf interior")

    # 3. Tusken Camp (Shmi) — 7 huts horseshoe + campfire + bantha pen + rigged raiders (sources/tusken_camps.json)
    def build_tusken_camp(grp_name: str, sid: str, oe: float, on: float, n_huts: int, n_banthas: int, n_raiders: int) -> int:
        s = ts.sample_en(oe, on)
        cp = make_site_xform(st, rn, grp_name, (oe, s["h_m"], -on), {
            "siteId": sid,
            "v4OriginEN": [oe, on],
            "terrainSampleSrc": s["src"],
            "note": "Horseshoe urtya/tent clan camp sheltered by canyon rock walls with central fire, bantha pen & rigged raiders.",
        })
        # Central stone campfire ring
        place_asset(st, def_prims, cp, "central_fire_core", "bbq_01", 0.0, 0.0, yaw_deg=0.0, scale=0.65, dy_override=-0.25, embed_m=0.0, role="campfire")
        for k in range(8):
            a = (2.0 * math.pi * k) / 8.0
            place_asset(st, def_prims, cp, f"fire_stone_{k:02d}", "talus2", math.cos(a) * 1.15, math.sin(a) * 1.15,
                        yaw_deg=rng.uniform(0, 360), scale=0.14, dy_override=-0.04, embed_m=0.0, role="campfire_ring")
        place_asset(st, def_prims, cp, "fire_torch_01", "torch_s01", 1.8, 0.0, yaw_deg=0.0, scale=1.2, embed_m=0.04, role="campfire")
        place_asset(st, def_prims, cp, "fire_torch_02", "torch_s01", -1.8, 0.0, yaw_deg=180.0, scale=1.2, embed_m=0.04, role="campfire")
        # Huts arranged along canyon horseshoe
        for i in range(n_huts):
            ang = math.radians(-155 + (210.0 * i) / max(1, n_huts - 1))
            r = 12.0 + (i % 2) * 3.8
            hx, hz = math.cos(ang) * r, math.sin(ang) * r
            akey = "tusktent" if i % 2 == 0 else "tuskshelter"
            place_asset(st, def_prims, cp, f"hut_{i:02d}", akey, hx, hz, yaw_deg=-math.degrees(ang) - 90.0,
                        embed_m=0.08, role="tusken_hut")
            place_asset(st, def_prims, cp, f"hut_pot_{i:02d}", "ceramic_pot", hx * 0.82, hz * 0.82,
                        yaw_deg=rng.uniform(0, 360), embed_m=0.02, role="tusken_prop")
            place_asset(st, def_prims, cp, f"hut_rug_{i:02d}", "carpet_med", hx * 0.78, hz * 0.78,
                        yaw_deg=-math.degrees(ang), embed_m=0.01, role="tusken_prop")
            if i % 2 == 0:
                place_asset(st, def_prims, cp, f"trophy_pole_{i:02d}", "clothpole_02", hx * 1.15, hz * 1.15,
                            yaw_deg=rng.uniform(0, 360), scale=2.2, embed_m=0.08, role="trophy_pole")
        # Sheltering canyon rock arc behind the camp
        for i in range(14):
            ang = math.radians(-175 + (250.0 * i) / 13.0)
            r = rng.uniform(22.0, 29.0)
            place_asset(st, def_prims, cp, f"shelter_rock_{i:02d}", "boulder2" if i % 2 == 0 else "sandstone_01",
                        math.cos(ang) * r, math.sin(ang) * r, yaw_deg=rng.uniform(0, 360),
                        scale=rng.uniform(2.0, 3.6), dy_override=-0.6, embed_m=0.0, role="canyon_shelter")
        # Bantha pen on open south/east flank
        place_asset(st, def_prims, cp, "bantha_pen_wall_01", "windbreak", 16.0, 14.0, yaw_deg=20.0, scale=1.1, embed_m=0.08, role="bantha_pen")
        place_asset(st, def_prims, cp, "bantha_pen_wall_02", "windbreak", 22.0, 8.0, yaw_deg=110.0, scale=1.1, embed_m=0.08, role="bantha_pen")
        place_asset(st, def_prims, cp, "pen_mooring_01", "beastmooring_01", 12.0, 12.0, yaw_deg=0.0, embed_m=0.04, role="bantha_pen")
        place_asset(st, def_prims, cp, "pen_mooring_02", "beastmooring_02", 18.0, 16.0, yaw_deg=45.0, embed_m=0.04, role="bantha_pen")
        # Life cluster: rigged tusken raiders + tusken females + banthas
        specs: list[tuple[str, str, float, float, float, str]] = []
        for i in range(n_raiders):
            a = (2.0 * math.pi * i) / n_raiders
            specs.append((f"raider_{i:02d}", "tusken_raider", math.cos(a) * 5.2, math.sin(a) * 5.2, -math.degrees(a) - 90.0, "camp_guard_patrol"))
        for i in range(max(1, n_raiders // 2)):
            a = math.radians(40 + i * 55)
            specs.append((f"female_{i:02d}", "tusken_female", math.cos(a) * 7.8, math.sin(a) * 7.8, rng.uniform(0, 360), "camp_tend_idle"))
        for i in range(n_banthas):
            specs.append((f"bantha_{i:02d}", "bantha", 14.0 + (i % 2) * 4.5, 9.0 + (i // 2) * 4.2, rng.uniform(0, 360), "pen_idle"))
        place_hook(st, cp, "hook_massiff_guard", 4.5, 0.0, 12.5, 180.0, "creature_missing_hero", "massiff", "Tusken guard massiff creature")
        return add_life_cluster(st, def_prims, cp, specs)

    counts["tusken_shmi_life"] = build_tusken_camp("TuskenCamp_Shmi", "tusken_camp_shmi", -107110.3, 9038.9, 7, 4, 6)
    counts["tusken_needles_life"] = build_tusken_camp("TuskenOutpost_Needles", "the_needles", -60588.4, -22238.5, 4, 3, 4)

    # 4. Beggar's Canyon Outpost (T-16 turn marker & cliff shelter)
    bc_en = (-46302.7, -39505.9)
    bc_s = ts.sample_en(*bc_en)
    bc = make_site_xform(st, rn, "BeggarsCanyon_Outpost", (bc_en[0], bc_s["h_m"], -bc_en[1]), {
        "siteId": "beggars_canyon",
        "v4OriginEN": list(bc_en),
        "terrainSampleSrc": bc_s["src"],
    })
    for nm, akey, dx, dz, yaw, sc in [
        ("outpost_shelter", "anchor_house", 0.0, 0.0, 125.0, 0.85),
        ("outpost_tarp", "tarp_m04", 5.5, 4.0, 35.0, 0.9),
        ("outpost_beacon_vap", "bf_moisturevaporator_01", -6.5, -5.0, 0.0, 1.0),
        ("outpost_tank", "tankwater_03", -5.2, 2.0, 90.0, 1.0),
        ("outpost_crates", "box_stack", 4.2, -3.5, 22.0, 1.0),
        ("outpost_barrel", "barrel_01", 5.8, -3.8, 0.0, 1.0),
        ("outpost_speeder", "landspeeder_02", 10.5, 7.2, 145.0, 1.0),
        ("outpost_torch_01", "torch_s01", 2.0, 5.5, 0.0, 1.3),
        ("outpost_torch_02", "torch_s01", -2.0, 5.5, 0.0, 1.3),
        ("canyon_spire_w", "sandstone_01", -20.0, -10.0, 15.0, 3.2),
        ("canyon_spire_e", "boulder2", 22.0, -12.0, 210.0, 3.0),
    ]:
        place_asset(st, def_prims, bc, nm, akey, dx, dz, yaw_deg=yaw, scale=sc, embed_m=0.06, role="canyon_outpost")
    place_hook(st, bc, "hook_t16_skyhopper", 14.0, 0.0, -6.0, 210.0, "vehicle_missing_hero", "t16_skyhopper", "Beggar's Canyon needle-run T-16 Skyhopper pad")

    # 5. Jawa Sandcrawler Halt + Wide Twin-Caterpillar Track Corridor + Droid Line-Up
    sc_en = (-122834.6, -5909.2)
    sc_s = ts.sample_en(*sc_en)
    sc_x = make_site_xform(st, rn, "JawaSandcrawlerHalt_ANH", (sc_en[0], sc_s["h_m"], -sc_en[1]), {
        "siteId": "sandcrawler",
        "v4OriginEN": list(sc_en),
        "terrainSampleSrc": sc_s["src"],
        "trackGaugeM": 13.0,
        "treadWidthM": 2.6,
        "note": "40x20x18 m Jawa sandcrawler with 120 m twin-caterpillar track berm corridor & droid salvage line-up.",
    })
    place_asset(st, def_prims, sc_x, "sandcrawler_hero", "bf_sandcrawler", 0.0, 0.0, yaw_deg=15.0, embed_m=0.15, role="hero_vehicle")
    # Twin-caterpillar track berms extending 120 m behind crawler (along -Z rotated by yaw=15 deg)
    tracks = f"{sc_x}/TwinCaterpillarTrackCorridor"
    UsdGeom.Xform.Define(st, tracks)
    c_yaw, s_yaw = math.cos(math.radians(15.0)), math.sin(math.radians(15.0))
    for i in range(12):
        back = -26.0 - i * 10.0
        for side, lat in [("l", -6.5), ("r", 6.5)]:
            lx = lat * c_yaw + back * s_yaw
            lz = -lat * s_yaw + back * c_yaw
            place_asset(st, def_prims, tracks, f"tread_berm_{side}_{i:02d}", "talus2", lx, lz,
                        yaw_deg=15.0 + rng.uniform(-5, 5), scale=0.45, dy_override=-0.26,
                        embed_m=0.0, role="crawler_track_berm_guide")
    # Salvage yard & flanking rocks
    for nm, akey, dx, dz, yaw in [
        ("salvage_pod", "podengine", 14.0, 26.0, 62.0),
        ("salvage_wreck_01", "junk_wreck_m02", -12.0, 28.0, 125.0),
        ("salvage_wreck_02", "junk_wreck_m04", 18.0, 22.0, 35.0),
        ("salvage_scrap_01", "junk_scrap_s01", 8.0, 30.0, 10.0),
        ("salvage_crates", "box_stack", -6.0, 24.0, 25.0),
        ("salvage_milcrate", "mil_crate", 5.0, 23.0, 100.0),
        ("canyon_wall_w", "boulder2", -28.0, -8.0, 40.0),
        ("canyon_wall_e", "sandstone_01", 30.0, 6.0, 210.0),
    ]:
        place_asset(st, def_prims, sc_x, nm, akey, dx, dz, yaw_deg=yaw, embed_m=0.04, role="salvage_prop")
    place_hook(st, sc_x, "hook_r2_capture", 4.0, 0.0, 28.0, 195.0, "droid_promote_glb", "r2d2_r5d4_c3po", "ANH Jawa canyon ambush / droid lineup")
    counts["sandcrawler_life"] = add_life_cluster(st, def_prims, sc_x, [
        ("jawa_leader", "jawa", 0.0, 22.0, 15.0, "jawa_command"),
        ("jawa_02", "jawa", -3.2, 23.5, 25.0, "jawa_haggle"),
        ("jawa_03", "jawa", 3.5, 24.0, 5.0, "jawa_haggle"),
        ("jawa_04", "jawa", 8.0, 25.0, 340.0, "jawa_guard"),
        ("jawa_05", "jawa", -7.5, 26.5, 45.0, "jawa_scavenge"),
        ("gonk_line_01", "bf_gonk", 1.5, 26.5, 195.0, "droid_lineup"),
        ("gonk_line_02", "bf_gonk", 3.2, 27.0, 195.0, "droid_lineup"),
        ("treadwell_line_01", "bf_treadwell", -1.2, 26.8, 195.0, "droid_lineup"),
        ("treadwell_line_02", "bf_treadwell", -2.8, 27.2, 195.0, "droid_lineup"),
        ("scurrier_sc", "bf_scurrier", 11.0, 29.0, 90.0, "critter_dart"),
    ])

    # 6. Escape Pod Debris Site & Krayt Dragon Skeleton (Western Dune Sea)
    ep_en = (-121585.2, -19854.6)
    ep_s = ts.sample_en(*ep_en)
    ep = make_site_xform(st, rn, "EscapePodSite_WesternDuneSea", (ep_en[0], ep_s["h_m"], -ep_en[1]), {
        "siteId": "escape_pod",
        "v4OriginEN": list(ep_en),
        "terrainSampleSrc": ep_s["src"],
        "note": "Debris impact scatter ONLY — deliberately NOT using 95 m wreckhull.usd. Needs bespoke 3 m conical escape pod.",
    })
    for nm, akey, dx, dz, yaw in [
        ("pod_scrap_01", "junk_scrap_s01", 2.0, 1.5, 35.0),
        ("pod_scrap_02", "scrap_s01", -1.8, 2.4, 140.0),
        ("pod_scrap_03", "scrap_s02", 3.4, -2.0, 250.0),
        ("pod_cable", "cableground_01", -1.0, -3.5, 18.0),
        ("pod_impact_talus_01", "talus2", 0.0, -2.2, 0.0),
        ("pod_impact_talus_02", "talus2", 2.2, 0.8, 90.0),
    ]:
        place_asset(st, def_prims, ep, nm, akey, dx, dz, yaw_deg=yaw, scale=0.6 if "talus" in nm else 1.0,
                    embed_m=0.05, role="impact_debris")
    place_hook(st, ep, "hook_escape_pod_hero", 0.0, 0.0, 0.0, 165.0, "hero_missing_mesh", "escape_pod", "Bespoke 3.0 m conical Imperial/Rebel Class-6 escape pod buried in dune furrow")

    kr_en = (-111877.1, -22253.8)
    kr_s = ts.sample_en(*kr_en)
    kr = make_site_xform(st, rn, "KraytSkeletonSite_WesternDuneSea", (kr_en[0], kr_s["h_m"], -kr_en[1]), {
        "siteId": "krayt_skeleton",
        "v4OriginEN": list(kr_en),
        "terrainSampleSrc": kr_s["src"],
        "note": "30 m greater krayt dragon skeleton half-embedded in dunes (C-3PO pick-up mark).",
    })
    place_asset(st, def_prims, kr, "krayt_skeleton_hero", "krayt", 0.0, 0.0, yaw_deg=65.0, dy_override=0.35, embed_m=0.0, role="hero_skeleton")
    for i in range(6):
        a = (2.0 * math.pi * i) / 6.0
        place_asset(st, def_prims, kr, f"krayt_talus_{i:02d}", "talus2", math.cos(a) * 16.0, math.sin(a) * 16.0,
                    yaw_deg=rng.uniform(0, 360), scale=0.8, dy_override=-0.2, embed_m=0.0, role="dune_scatter")
    counts["krayt_life"] = add_life_cluster(st, def_prims, kr, [
        ("krayt_scurrier", "bf_scurrier", 9.0, 6.0, 210.0, "critter_dart"),
    ])

    # 7. Boonta Eve Classic Course Checkpoints (Arch Canyon, Jag Crag, Laguna Caves, Mushroom Mesa)
    for cp_name, sid, oe, on, yaw in [
        ("ArchCanyon_RaceCheckpoint", "arch_canyon", -104668.5, 66140.0, 15.0),
        ("JagCragGorge_RaceCheckpoint", "jag_crag", -95353.3, 59445.0, 55.0),
        ("LagunaCaves_RaceCheckpoint", "laguna_caves", -93187.0, 72884.3, 140.0),
        ("MushroomMesa_RaceCheckpoint", "mushroom_mesa", -85230.3, 69321.9, 105.0),
    ]:
        cs = ts.sample_en(oe, on)
        cx = make_site_xform(st, rn, cp_name, (oe, cs["h_m"], -on), {
            "siteId": sid,
            "v4OriginEN": [oe, on],
            "terrainSampleSrc": cs["src"],
            "note": "Boonta Eve Classic race checkpoint marker, rock framing & spectator/Tusken perch.",
        })
        place_asset(st, def_prims, cx, "gate_pole_l", "clothpole_02", -12.0, 0.0, yaw_deg=yaw, scale=2.4, embed_m=0.06, role="course_marker")
        place_asset(st, def_prims, cx, "gate_pole_r", "clothpole_02", 12.0, 0.0, yaw_deg=yaw, scale=2.4, embed_m=0.06, role="course_marker")
        place_asset(st, def_prims, cx, "gate_banner_l", "banner_vert", -12.0, 0.0, yaw_deg=yaw, scale=2.0, dy_override=4.2, embed_m=0.0, role="course_marker")
        place_asset(st, def_prims, cx, "gate_banner_r", "banner_vert", 12.0, 0.0, yaw_deg=yaw, scale=2.0, dy_override=4.2, embed_m=0.0, role="course_marker")
        place_asset(st, def_prims, cx, "marker_torch_l", "torch_s01", -10.0, 2.0, yaw_deg=yaw, scale=1.5, embed_m=0.04, role="course_marker")
        place_asset(st, def_prims, cx, "marker_torch_r", "torch_s01", 10.0, 2.0, yaw_deg=yaw, scale=1.5, embed_m=0.04, role="course_marker")
        place_asset(st, def_prims, cx, "frame_rock_l", "sandstone_01", -20.0, -4.0, yaw_deg=yaw, scale=2.4, dy_override=-0.5, embed_m=0.0, role="course_rock")
        place_asset(st, def_prims, cx, "frame_rock_r", "boulder2", 20.0, 3.0, yaw_deg=yaw + 90.0, scale=2.2, dy_override=-0.5, embed_m=0.0, role="course_rock")
        if sid == "arch_canyon":
            place_asset(st, def_prims, cx, "sniper_shelter", "tuskshelter", -18.0, 12.0, yaw_deg=180.0, embed_m=0.05, role="course_ambush")
            counts["arch_canyon_life"] = add_life_cluster(st, def_prims, cx, [
                ("tusken_scout_01", "tusken_raider", -16.0, 10.0, 165.0, "canyon_overlook"),
                ("tusken_scout_02", "tusken_raider", -20.5, 9.5, 195.0, "canyon_overlook"),
            ])

    st.GetRootLayer().Save()
    return {
        "file": "outlands_camps.usda",
        "life_anchors": counts,
        "sites": ["KenobiHermitage_RockBench", "KenobiCave_Jundland", "TuskenCamp_Shmi",
                  "TuskenOutpost_Needles", "BeggarsCanyon_Outpost", "JawaSandcrawlerHalt_ANH",
                  "EscapePodSite_WesternDuneSea", "KraytSkeletonSite_WesternDuneSea",
                  "ArchCanyon_RaceCheckpoint", "JagCragGorge_RaceCheckpoint",
                  "LagunaCaves_RaceCheckpoint", "MushroomMesa_RaceCheckpoint"],
    }


def build_regional_roads(ts: TerrainSampler) -> dict[str, Any]:
    """Generate terrain-conforming compacted sand/wheel-rut track splines + BasisCurves USD overlay."""
    places_v4 = {p["id"]: p for p in json.loads((MASTER / "planet/places.json").read_text(encoding="utf-8"))["places"]}

    def node_en(pid: str) -> tuple[float, float]:
        if pid == "ben_kenobi_home_bench":
            return (-115398.3, 30431.1)
        p = places_v4[pid]
        return (float(p["regionX"]), float(p["regionZ"]))

    # Define inter-settlement and iconic route graph
    # (id, from, to, width_m, kind, surface, curvature_bias_m, step_m, extra_meta)
    routes_def = [
        ("canyon_mouth__mos_eisley", "canyon_mouth", "mos_eisley", 6.0, "approach_track", "compacted_sand_ruts", 450.0, 350.0, {"priority": "P0_hero"}),
        ("mos_eisley__anchorhead", "mos_eisley", "anchorhead", 8.0, "trade_road", "compacted_sand_gravel", -1800.0, 1000.0, {"priority": "P0_core"}),
        ("anchorhead__tosche_station", "anchorhead", "tosche_station", 6.0, "power_conduit_road", "hardpan_salt_ruts", 80.0, 200.0, {"priority": "P0_core"}),
        ("anchorhead__lars_homestead", "anchorhead", "lars_homestead", 5.0, "farm_track", "salt_hardpan_ruts", -950.0, 600.0, {"priority": "P0_core"}),
        ("tosche_station__lars_homestead", "tosche_station", "lars_homestead", 4.5, "conduit_service_track", "salt_pan_ruts", 600.0, 600.0, {"priority": "P1_core"}),
        ("lars_homestead__ben_kenobi_cave", "lars_homestead", "ben_kenobi_cave", 3.0, "eopie_trail", "rock_sand_trail", 750.0, 500.0, {"priority": "P1_canon"}),
        ("lars_homestead__beggars_canyon", "lars_homestead", "beggars_canyon", 4.0, "desert_track", "compacted_sand_ruts", -1600.0, 900.0, {"priority": "P1_canon"}),
        ("mos_eisley__bestine", "mos_eisley", "bestine", 8.0, "imperial_caravan_highway", "compacted_gravel_sand", 2800.0, 1200.0, {"priority": "P0_core"}),
        ("mos_eisley__jabba_palace", "mos_eisley", "jabba_palace", 6.0, "canyon_approach_road", "compacted_dirt_canyon", -2200.0, 1200.0, {"priority": "P0_canon"}),
        ("mos_eisley__pit_of_carkoon", "mos_eisley", "pit_of_carkoon", 5.0, "dune_track", "soft_dune_ruts", 1400.0, 1000.0, {"priority": "P1_canon"}),
        ("jabba_palace__pit_of_carkoon", "jabba_palace", "pit_of_carkoon", 5.0, "skiff_patrol_route", "dune_corridor", -900.0, 900.0, {"priority": "P1_canon"}),
        ("bestine__mos_espa", "bestine", "mos_espa", 7.0, "caravan_highway", "compacted_sand_gravel", -3400.0, 1500.0, {"priority": "P0_core"}),
        ("mos_espa__mos_espa_grand_arena", "mos_espa", "mos_espa_grand_arena", 14.0, "grand_boulevard", "packed_plaza_earth", 160.0, 200.0, {"priority": "P0_hero"}),
        ("mos_espa__mos_taike", "mos_espa", "mos_taike", 6.0, "dune_edge_road", "compacted_sand_ruts", 800.0, 800.0, {"priority": "P1_outer"}),
        ("mos_taike__mos_entha", "mos_taike", "mos_entha", 6.0, "oasis_road", "compacted_sand_ruts", -300.0, 500.0, {"priority": "P1_outer"}),
        ("bestine__ben_kenobi_home_bench", "bestine", "ben_kenobi_home_bench", 3.5, "jundland_track", "rocky_canyon_trail", 2200.0, 1500.0, {"priority": "P2_canon"}),
        ("anchorhead__wayfar", "anchorhead", "wayfar", 5.0, "salt_caravan_track", "salt_crust_ruts", -3600.0, 2500.0, {"priority": "P2_outer"}),
        # Iconic Jawa Sandcrawler twin-caterpillar tracks (wide 13 m gauge!)
        ("jawa_escape_pod__krayt", "escape_pod", "krayt_skeleton", 18.0, "sandcrawler_twin_tracks", "twin_caterpillar_treads", 450.0, 400.0, {"trackGaugeM": 13.0, "treadWidthM": 2.6, "priority": "P1_iconic"}),
        ("jawa_krayt__sandcrawler", "krayt_skeleton", "sandcrawler", 18.0, "sandcrawler_twin_tracks", "twin_caterpillar_treads", -750.0, 600.0, {"trackGaugeM": 13.0, "treadWidthM": 2.6, "priority": "P1_iconic"}),
        ("jawa_sandcrawler__lars", "sandcrawler", "lars_homestead", 18.0, "sandcrawler_twin_tracks", "twin_caterpillar_treads", 4200.0, 2500.0, {"trackGaugeM": 13.0, "treadWidthM": 2.6, "priority": "P1_iconic"}),
        # Boonta Eve Classic Podrace Circuit loop (connects Arena + Mushroom Mesa + Laguna Caves + Jag Crag + Arch Canyon)
        ("boonta__arena_to_mushroom", "mos_espa_grand_arena", "mushroom_mesa", 24.0, "podrace_circuit", "scoured_sand_course", 1200.0, 1000.0, {"priority": "P1_iconic"}),
        ("boonta__mushroom_to_laguna", "mushroom_mesa", "laguna_caves", 22.0, "podrace_circuit", "scoured_sand_course", -650.0, 500.0, {"priority": "P1_iconic"}),
        ("boonta__laguna_to_jag", "laguna_caves", "jag_crag", 20.0, "podrace_circuit", "canyon_course", 1100.0, 800.0, {"priority": "P1_iconic"}),
        ("boonta__jag_to_arch", "jag_crag", "arch_canyon", 20.0, "podrace_circuit", "canyon_course", -900.0, 700.0, {"priority": "P1_iconic"}),
        ("boonta__arch_to_arena", "arch_canyon", "mos_espa_grand_arena", 24.0, "podrace_circuit", "scoured_sand_course", 500.0, 600.0, {"priority": "P1_iconic"}),
    ]

    # Build USD BasisCurves preview layer
    usd_path = OUT_DIR / "regional_roads_and_tracks.usda"
    if usd_path.exists():
        usd_path.unlink()
    st = Usd.Stage.CreateNew(str(usd_path))
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    st.SetMetadata("documentation", "Terrain-conforming regional compacted-sand roads, wheel-rut tracks & Jawa sandcrawler twin-tread splines across Tatooine (+X east, +Y up, +Z south).")
    root = UsdGeom.Xform.Define(st, "/RegionalRoadsAndTracks")
    st.SetDefaultPrim(root.GetPrim())

    routes_out: list[dict[str, Any]] = []
    total_km = 0.0
    for rid, a, b, width_m, kind, surf, bias_m, step_m, extra in routes_def:
        e0, n0 = node_en(a)
        e1, n1 = node_en(b)
        de, dn = e1 - e0, n1 - n0
        dist_m = math.hypot(de, dn)
        pe, pn = -dn / dist_m, de / dist_m  # unit perpendicular
        n_seg = max(8, int(round(dist_m / step_m)))
        pts_usd: list[Gf.Vec3f] = []
        pts_en_h: list[list[float]] = []
        widths: list[float] = []
        arc_len = 0.0
        prev_pt = None
        for k in range(n_seg + 1):
            u = k / n_seg
            # Gentle sinusoidal S-bend avoiding laser-straight lines (organic desert track)
            sway = bias_m * math.sin(math.pi * u) + 0.18 * bias_m * math.sin(2.0 * math.pi * u)
            e = e0 + de * u + pe * sway
            n = n0 + dn * u + pn * sway
            s = ts.sample_en(e, n)
            h = float(s["h_m"])
            if prev_pt is not None:
                arc_len += math.hypot(e - prev_pt[0], n - prev_pt[1])
            prev_pt = (e, n)
            pts_en_h.append([round(e, 1), round(n, 1), round(h, 3)])
            pts_usd.append(Gf.Vec3f(round(e, 1), round(h + 0.35, 3), round(-n, 1)))
            widths.append(float(width_m))

        total_km += arc_len / 1000.0
        curve = UsdGeom.BasisCurves.Define(st, f"/RegionalRoadsAndTracks/{sanitize_name(rid)}")
        curve.CreateTypeAttr(UsdGeom.Tokens.linear)
        curve.CreatePointsAttr(Vt.Vec3fArray(pts_usd))
        curve.CreateCurveVertexCountsAttr(Vt.IntArray([len(pts_usd)]))
        curve.CreateWidthsAttr(Vt.FloatArray(widths))
        curve.SetWidthsInterpolation(UsdGeom.Tokens.varying)
        # Subtle ochre/sandstone preview color for viewport visibility
        col = (0.68, 0.50, 0.32) if kind != "sandcrawler_twin_tracks" else (0.45, 0.30, 0.18)
        curve.CreateDisplayColorAttr(Vt.Vec3fArray([Gf.Vec3f(*col)]))
        pr = curve.GetPrim()
        pr.SetCustomDataByKey("tatooine:routeId", rid)
        pr.SetCustomDataByKey("tatooine:from", a)
        pr.SetCustomDataByKey("tatooine:to", b)
        pr.SetCustomDataByKey("tatooine:kind", kind)
        pr.SetCustomDataByKey("tatooine:surface", surf)
        pr.SetCustomDataByKey("tatooine:widthM", float(width_m))
        pr.SetCustomDataByKey("tatooine:lengthKm", round(arc_len / 1000.0, 3))

        routes_out.append({
            "id": rid,
            "from": a,
            "to": b,
            "kind": kind,
            "surface": surf,
            "widthM": width_m,
            "lengthKm": round(arc_len / 1000.0, 3),
            "sampleCount": len(pts_en_h),
            "priority": extra.get("priority", "P1"),
            "trackGaugeM": extra.get("trackGaugeM"),
            "treadWidthM": extra.get("treadWidthM"),
            "pointsENH_chartM": pts_en_h,  # [east_m, north_m, height_m] (USD Z = -north_m)
        })

    st.GetRootLayer().Save()
    payload = {
        "schema": "tatooine.regional-roads-and-tracks.v1",
        "datum": "AEQD 33.6N 8.0E R=5232500 m; pointsENH=[east_m, north_m, height_m]; USD=(east_m, height_m, -north_m)",
        "roadExtractionAudit": {
            "source": "NEWS.md:2228/2347/2413/2429 & notes/orders/plan-board.md:102",
            "scopeOfPartialRoadExtraction": "Mos Eisley INTERNAL direct-House camera projection (NOT inter-settlement roads)",
            "checkpoint661": "661/3158 sealed (2497 unsealed) at stream-v002/road-house-0453-0661-cycle14",
            "checkpoint1701": "1701/3158 sealed (1457 pending) at NEWS.md:2347",
            "latest": "3158/3158 direct-House catalog sealed (414fff1e77ab / 2acda016da5b), BUT road-house-final-readback-cycle14.failure.json HOLD; non-House/independent lineage/live winners HOLD",
            "interSettlementRoadsPriorState": "ZERO authored inter-settlement tracks prior to this deliverable",
        },
        "summary": {
            "routeCount": len(routes_out),
            "totalLengthKm": round(total_km, 2),
            "jawaTwinTrackKm": round(sum(r["lengthKm"] for r in routes_out if r["kind"] == "sandcrawler_twin_tracks"), 2),
        },
        "routes": routes_out,
    }
    json_path = OUT_DIR / "regional_roads_and_tracks.json"
    json_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload["summary"]


def build_coverage_audit_55(ts: TerrainSampler) -> dict[str, Any]:
    lock = json.loads((MASTER / "landmarks/work/mgr-landmarks/geography-v005/lock-v001/lock.json").read_text(encoding="utf-8"))
    places_v4 = {p["id"]: p for p in json.loads((MASTER / "planet/places.json").read_text(encoding="utf-8"))["places"]}
    region_v2_places = set(os.listdir(MASTER / "land/region/v002/places")) if (MASTER / "land/region/v002/places").exists() else set()
    towns_built = {}
    for tn in ["anchorhead", "bestine", "freetown", "mos_entha", "mos_espa", "mos_taike", "tosche_station", "wayfar"]:
        mp = MASTER / f"town/{tn}/v001/meta.json"
        lp = MASTER / f"town/{tn}/v001/layout.json"
        if mp.exists():
            m = json.loads(mp.read_text(encoding="utf-8"))
            l = json.loads(lp.read_text(encoding="utf-8")) if lp.exists() else {}
            towns_built[tn] = {"things": m.get("things"), "rx": l.get("regionX"), "rz": l.get("regionZ")}

    # Map place IDs to our new USD assembly files
    dressed_map = {
        "mos_espa": "mos_espa_district.usda:/MosEspaDistrict/EspaMarketAndWatto",
        "watto_shop": "mos_espa_district.usda:/MosEspaDistrict/EspaMarketAndWatto/WattoJunkshopYard",
        "mos_espa_city_hall": "mos_espa_district.usda:/MosEspaDistrict/EspaMarketAndWatto/CivicMarketQuarter/espa_cityhall",
        "garsas_sanctuary": "mos_espa_district.usda:/MosEspaDistrict/EspaMarketAndWatto/CivicMarketQuarter/garsa_sanctuary",
        "anakin_home": "mos_espa_district.usda:/MosEspaDistrict/SlaveQuarters_AnakinHome",
        "mos_espa_slave_quarters": "mos_espa_district.usda:/MosEspaDistrict/SlaveQuarters_AnakinHome",
        "mos_espa_grand_arena": "mos_espa_district.usda:/MosEspaDistrict/GrandArenaApproach",
        "boonta_eve_course": "mos_espa_district.usda:/MosEspaDistrict/GrandArenaApproach/hook_boonta_start_grid",
        "jabba_palace": "jabba_carkoon_district.usda:/JabbaCarkoonDistrict/JabbaPalaceApproach",
        "pit_of_carkoon": "jabba_carkoon_district.usda:/JabbaCarkoonDistrict/GreatPitOfCarkoon",
        "lars_homestead": "homestead_anchorhead_tosche.usda:/HomesteadAnchorheadToscheDistrict/LarsMoistureFarm",
        "tosche_station": "homestead_anchorhead_tosche.usda:/HomesteadAnchorheadToscheDistrict/ToscheStation",
        "anchorhead": "homestead_anchorhead_tosche.usda:/HomesteadAnchorheadToscheDistrict/AnchorheadDistrict",
        "anchorhead_general_store": "homestead_anchorhead_tosche.usda:/HomesteadAnchorheadToscheDistrict/AnchorheadDistrict/anchor_store",
        "bestine": "homestead_anchorhead_tosche.usda:/HomesteadAnchorheadToscheDistrict/BestineDistrict",
        "freetown": "homestead_anchorhead_tosche.usda:/HomesteadAnchorheadToscheDistrict/Freetown_MosPelgo",
        "wayfar": "homestead_anchorhead_tosche.usda:/HomesteadAnchorheadToscheDistrict/Wayfar_SaltPost",
        "mos_taike": "homestead_anchorhead_tosche.usda:/HomesteadAnchorheadToscheDistrict/MosTaike_Outpost",
        "mos_entha": "homestead_anchorhead_tosche.usda:/HomesteadAnchorheadToscheDistrict/MosEntha_TradingTown",
        "ben_kenobi_home": "outlands_camps.usda:/OutlandsCampsDistrict/KenobiHermitage_RockBench",
        "ben_kenobi_cave": "outlands_camps.usda:/OutlandsCampsDistrict/KenobiCave_Jundland",
        "tusken_camp_shmi": "outlands_camps.usda:/OutlandsCampsDistrict/TuskenCamp_Shmi",
        "the_needles": "outlands_camps.usda:/OutlandsCampsDistrict/TuskenOutpost_Needles",
        "beggars_canyon": "outlands_camps.usda:/OutlandsCampsDistrict/BeggarsCanyon_Outpost",
        "sandcrawler": "outlands_camps.usda:/OutlandsCampsDistrict/JawaSandcrawlerHalt_ANH",
        "escape_pod": "outlands_camps.usda:/OutlandsCampsDistrict/EscapePodSite_WesternDuneSea",
        "krayt_skeleton": "outlands_camps.usda:/OutlandsCampsDistrict/KraytSkeletonSite_WesternDuneSea",
        "arch_canyon": "outlands_camps.usda:/OutlandsCampsDistrict/ArchCanyon_RaceCheckpoint",
        "jag_crag": "outlands_camps.usda:/OutlandsCampsDistrict/JagCragGorge_RaceCheckpoint",
        "laguna_caves": "outlands_camps.usda:/OutlandsCampsDistrict/LagunaCaves_RaceCheckpoint",
        "mushroom_mesa": "outlands_camps.usda:/OutlandsCampsDistrict/MushroomMesa_RaceCheckpoint",
    }
    missing_meshes_map = {
        "ben_kenobi_home": ["ben_kenobi_home (Amghar twin-vault dome hut)"],
        "ben_kenobi_cave": ["ben_kenobi_cave (rock-cut portal)", "eopie"],
        "escape_pod": ["escape_pod (3 m conical pod)"],
        "jabba_palace": ["jabba_cliff_bastion_plinth (hero sculpted rock spur)"],
        "pit_of_carkoon": ["carkoon_rib_beak (organic funnel collar)"],
        "lars_homestead": ["lars_shmi_graves", "landspeeder_x34 (promote GLB)", "landspeeder_v35", "r2d2/c3po/r5d4 (promote GLB)"],
        "tosche_station": ["tosche_power_pylon (14 m industrial mast)", "t16_skyhopper"],
        "watto_shop": ["watto", "pit_droid", "r2d2 (promote GLB)"],
        "mos_espa_grand_arena": ["arena_banner_gantry", "podracer_anakin", "podracer_sebulba"],
        "anakin_home": ["podracer_anakin (cockpit/harness)", "c3po (promote GLB)"],
        "tusken_camp_shmi": ["massiff", "bantha_skull_trophy"],
        "beggars_canyon": ["t16_skyhopper"],
    }
    road_linked = {
        "mos_eisley", "canyon_mouth", "anchorhead", "tosche_station", "lars_homestead",
        "ben_kenobi_cave", "beggars_canyon", "bestine", "jabba_palace", "pit_of_carkoon",
        "mos_espa", "mos_espa_grand_arena", "mos_taike", "mos_entha", "ben_kenobi_home",
        "wayfar", "escape_pod", "krayt_skeleton", "sandcrawler",
        "arch_canyon", "jag_crag", "laguna_caves", "mushroom_mesa", "boonta_eve_course",
    }

    rows = []
    stats = {"total": 0, "dressed_by_agy": 0, "has_town_usd": 0, "has_region_1m": 0, "has_v4_coords": 0,
             "road_linked": 0, "biome_region": 0, "placement_unresolved": 0, "stale_town_coords": 0}
    for pid, row in sorted(lock["catalogueByT66Id"].items()):
        stats["total"] += 1
        v4 = places_v4.get(pid)
        tb = towns_built.get(pid)
        stale_offset = False
        if tb and v4 and tb["rx"] is not None:
            if abs(tb["rx"] - v4["regionX"]) > 50 or abs(tb["rz"] - v4["regionZ"]) > 50:
                stale_offset = True
                stats["stale_town_coords"] += 1
        elif tb and tb["rx"] is None:
            stale_offset = True
            stats["stale_town_coords"] += 1
        in_agy = pid in dressed_map
        is_biome = row["terrainScope"] == "global_context_held"
        is_unres = row["terrainScope"] == "placement_unresolved"
        if in_agy:
            stats["dressed_by_agy"] += 1
        if tb:
            stats["has_town_usd"] += 1
        if pid in region_v2_places:
            stats["has_region_1m"] += 1
        if v4:
            stats["has_v4_coords"] += 1
        if pid in road_linked:
            stats["road_linked"] += 1
        if is_biome:
            stats["biome_region"] += 1
        if is_unres:
            stats["placement_unresolved"] += 1

        terrain_info = None
        if v4:
            terrain_info = ts.sample_en(float(v4["regionX"]), float(v4["regionZ"]))

        rows.append({
            "id": pid,
            "name": row["name"],
            "terrainScope": row["terrainScope"],
            "authority": row["authority"],
            "hasV4Coords": v4 is not None,
            "v4LatLonDeg": row.get("v4ComparisonLatLonDeg"),
            "v4RegionEN": [v4["regionX"], v4["regionZ"]] if v4 else None,
            "v4TerrainSample": terrain_info,
            "hasRegionV2_1m": pid in region_v2_places,
            "existingTownAsset": tb,
            "staleTownCoordsVsV4": stale_offset,
            "agyDistrictPrim": dressed_map.get(pid),
            "roadLinked": pid in road_linked,
            "missingHeroMeshes": missing_meshes_map.get(pid, []),
            "ownedByOtherSession": (
                "agy-town-npcs-aaa-v001" if pid in ("mos_eisley", "peli_motto_hangar")
                else ("land/mouth + placement/mouth-v3.usd (hero mouth)" if pid == "canyon_mouth"
                else ("agy-global-biomes-v001" if is_biome else None))
            ),
        })

    audit = {
        "schema": "tatooine.map-55-coverage-audit.v1",
        "sources": [
            "landmarks/work/mgr-landmarks/geography-v005/lock-v001/lock.json (55 rows)",
            "planet/places.json v4 (35 rows)",
            "town/*/v001/{meta,layout}.json (8 built settlements)",
            "land/region/v002/places/ (13 1m terrain windows)",
            "work/agy-landmarks-scene-v001/{landmark_grounding_patch,kenobi_jundland_audit}.json",
        ],
        "summary": stats,
        "riggedStatus": {
            "skel1_rigged": ["tusken_raider", "bf_gamorrean_guard", "bf_gonk", "bf_treadwell", "bf_scurrier"],
            "skel0_static_needs_rig": ["bantha", "dewback (separate anim in dewback-walk-v001)", "jawa", "tusken_female", "person_farmer", "person_townsfolk_a (robe shader bug in f481_fixes.usda)", "person_townsfolk_b", "person_townsfolk_c"],
        },
        "places": rows,
    }
    (OUT_DIR / "coverage_audit_55.json").write_text(json.dumps(audit, indent=2), encoding="utf-8")

    # Also write concise Meshy/Blender queue
    queue = {
        "schema": "tatooine.missing-hero-meshes-queue.v1",
        "promoteExistingGlbFirst": [
            {"id": "r2d2", "source": "site-models: models/galaxy/surface/r2d2.glb", "sites": ["watto_shop", "lars_homestead", "jabba_palace", "ben_kenobi_home"]},
            {"id": "c3po", "source": "site-models: models/galaxy/surface/c3po.glb", "sites": ["anakin_home", "lars_homestead", "jabba_palace", "ben_kenobi_home"]},
            {"id": "r5d4", "source": "site-models: models/galaxy/surface/r5.glb", "sites": ["lars_homestead", "sandcrawler"]},
            {"id": "landspeeder_x34", "source": "site-models / R2: models/galaxy/surface/landspeeder.ultra.glb", "sites": ["lars_homestead", "tosche_station", "ben_kenobi_home"]},
        ],
        "meshyOrBlenderGenerate": [
            {"priority": "P0", "id": "ben_kenobi_home", "spec": "Amghar mosque twin-vault whitewashed stone dome hut (7.7x3.7x8.0 m main + 5x2.3x6.0 m wing, rounded buttress)"},
            {"priority": "P0", "id": "jabba_cliff_bastion_plinth", "spec": "Sculpted stratified sandstone rock spur plinth ~110x28x110 m matching palace skirt & canyon approach terrace"},
            {"priority": "P0", "id": "carkoon_rib_beak", "spec": "Concentric organic sand-funnel rib collar bridging 11.8 m sarlacc to 22 m Carkoon depression rim"},
            {"priority": "P0", "id": "escape_pod", "spec": "Scorched Class-6 conical escape pod (3.0 m dia, hatch open, burnt entry streaks)"},
            {"priority": "P1", "id": "tosche_power_pylon", "spec": "14 m industrial Tatooine power-converter condenser mast & conduit hatch (4x around Tosche)"},
            {"priority": "P1", "id": "podracer_anakin", "spec": "Radon-Ulzer 620C cockpit + twin engine yoke/energy-binder harness"},
            {"priority": "P1", "id": "podracer_sebulba", "spec": "Split-X giant podracer + cockpit for Boonta Eve start grid"},
            {"priority": "P1", "id": "arena_banner_gantry", "spec": "23 m wide ceremonial Mos Espa Grand Arena podrace arch & banners"},
            {"priority": "P1", "id": "lars_shmi_graves", "spec": "3 weathered rounded adobe/stone grave markers facing twin suns"},
            {"priority": "P1", "id": "t16_skyhopper", "spec": "10.4 m triangular-wing Incom T-16 Skyhopper (Tosche & Beggar's Canyon)"},
            {"priority": "P2", "id": "ben_kenobi_cave", "spec": "Jundland rock-cut sandstone cave portal + ledge"},
            {"priority": "P2", "id": "eopie", "spec": "Rigged quadruped desert pack mount (Kenobi, Lars, Mos Espa)"},
            {"priority": "P2", "id": "ronto", "spec": "Rigged tall long-necked desert beast of burden"},
            {"priority": "P2", "id": "massiff", "spec": "Rigged armored reptilian Tusken guard hound"},
            {"priority": "P2", "id": "watto", "spec": "Rigged Toydarian hovering junkshop owner"},
            {"priority": "P2", "id": "pit_droid", "spec": "Rigged DUM-series foldable pit droid (Watto + Arena pits)"},
            {"priority": "P2", "id": "landspeeder_v35", "spec": "Lars family V-35 Courier utility speeder (3 elevated repulsors)"},
        ],
    }
    (OUT_DIR / "missing_hero_meshes.json").write_text(json.dumps(queue, indent=2), encoding="utf-8")
    return stats


def verify_all_usda(files: list[str]) -> dict[str, Any]:
    """Open every authored .usda with Usd.Stage.Open (LoadNone) and verify every reference path exists and resolves."""
    results: dict[str, Any] = {}
    for fn in files:
        fp = OUT_DIR / fn
        st = Usd.Stage.Open(str(fp), Usd.Stage.LoadNone)
        if not st:
            raise RuntimeError(f"Usd.Stage.Open failed: {fp}")
        dp = st.GetDefaultPrim()
        total_prims = 0
        ref_count = 0
        missing_refs: list[str] = []
        for pr in st.Traverse():
            total_prims += 1
            if pr.HasAuthoredReferences():
                # Read authored reference list from root layer prim spec
                spec = st.GetRootLayer().GetPrimAtPath(pr.GetPath())
                if spec and spec.hasReferences:
                    for ref in spec.referenceList.GetAddedOrExplicitItems():
                        ref_count += 1
                        ap = ref.assetPath
                        resolved = (OUT_DIR / ap).resolve()
                        if not resolved.exists():
                            missing_refs.append(f"{pr.GetPath()} -> {ap}")
        results[fn] = {
            "defaultPrim": str(dp.GetPath()) if dp else None,
            "upAxis": str(UsdGeom.GetStageUpAxis(st)),
            "metersPerUnit": UsdGeom.GetStageMetersPerUnit(st),
            "primCount": total_prims,
            "authoredRefCount": ref_count,
            "missingRefs": missing_refs,
            "bytes": fp.stat().st_size,
            "sha256": sha256_file(fp),
        }
        if missing_refs:
            raise RuntimeError(f"Broken references in {fn}: {missing_refs[:5]}")
    return results


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    def_prims = resolve_default_prims()
    ts = TerrainSampler()

    r_espa = build_mos_espa(def_prims, ts)
    r_jp = build_jabba_carkoon(def_prims, ts)
    r_hm = build_homestead_anchorhead_tosche(def_prims, ts)
    r_out = build_outlands_camps(def_prims, ts)
    r_roads = build_regional_roads(ts)
    r_audit = build_coverage_audit_55(ts)

    usd_files = [
        "mos_espa_district.usda",
        "jabba_carkoon_district.usda",
        "homestead_anchorhead_tosche.usda",
        "outlands_camps.usda",
        "regional_roads_and_tracks.usda",
    ]
    verified_usd = verify_all_usda(usd_files)

    json_files = [
        "regional_roads_and_tracks.json",
        "coverage_audit_55.json",
        "missing_hero_meshes.json",
    ]
    verified_json = {
        fn: {"bytes": (OUT_DIR / fn).stat().st_size, "sha256": sha256_file(OUT_DIR / fn)}
        for fn in json_files
    }

    peak_mb = round(get_peak_rss_mb(), 2)
    receipt = {
        "schema": "tatooine.agy-map-districts-receipt.v1",
        "peakRssMiB": peak_mb,
        "ramBudgetMiB": 819.2,
        "withinRamBudget": peak_mb <= 819.2,
        "catalogAssetsVerified": len(def_prims),
        "districts": [r_espa, r_jp, r_hm, r_out],
        "roadsSummary": r_roads,
        "auditSummary": r_audit,
        "usdDeliverables": verified_usd,
        "jsonDeliverables": verified_json,
    }
    (OUT_DIR / "receipt.json").write_text(json.dumps(receipt, indent=2), encoding="utf-8")
    print(json.dumps(receipt, indent=2))


if __name__ == "__main__":
    main()
