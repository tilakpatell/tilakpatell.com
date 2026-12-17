"""Fetch the game's own Mos Eisley pieces (Battlefront II 2017, level tatooine_01) for the landmarks.

    python -I game_pieces.py
    node game_unpack.cjs M/town/work/game M/town/work/game/plain

The site's bucket keeps the level's meshes by content hash (src/data/galaxyAssets.json). They are
meshopt-compressed with KTX2 textures, which Houdini cannot read: game_unpack.cjs decodes them to
plain GLBs with no textures (our scanned plaster replaces the game's maps). Where the game puts each
piece relative to the others came from the level's cell files (town/work/game/instances.json): the
cantina's exterior, dome and interior share one origin.
"""
import json
import os
import urllib.request

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', '..'))
OUT = r'C:/Users/tilak/tatooine-master/town/work/game'
NAMES = ['cantina_01_interior_01_mesh', 'cantina_interiorfloor_01_mesh', 'cantina_01_exterior_01_mesh', 'cantina_01_dome_01_mesh',
         'cantina_dometrim_01_mesh', 'cantina_doortrim_01_mesh', 'moseisley_tower_01a_mesh', 'moseisley_tower_02a_mesh',
         'moseisley_tower_03a_mesh', 'moseisley_tower_05_mesh', 'moseisley_tower_06a_mesh', 'moseisley_tower_top_01_mesh',
         'moseisley_tower_top_02_mesh', 'moseisley_tower_top_03_mesh',
         # docking bays: the Falcon's (dockingbay_01, 62 m, floor 8.6 m down) and the round pit (35 m, 13 m deep)
         'dockingbay_01_mesh', 'dockingbay_01_floor_mesh', 'dockingbay_01_interior_a_mesh', 'dockingbay_01_floor_landingpad_mesh',
         'dockingbay_gate_01_mesh', 'moseisley_dockingbay_01a_mesh',
         # houses that stand where a plan house of their size and roof stands
         'moseisley_house_02a_mesh', 'moseisley_house_02b_mesh', 'moseisley_house_02c_mesh', 'moseisley_house_02d_mesh',
         'moseisley_house_02f_mesh', 'moseisley_house_02h_mesh', 'moseisley_house_02i_mesh', 'moseisley_house_02j_mesh',
         'moseisley_dome_01a_mesh', 'moseisley_dome_02a_mesh', 'moseisley_dome_03a_mesh', 'house_01a_mesh', 'moseisley_house_03a_mesh',
         'moseisley_house_04_mesh', 'junkyardhouse_01_mesh']


def main():
    assets = os.path.join(REPO, 'src', 'data', 'galaxyAssets.json')
    if not os.path.exists(assets):
        assets = r'C:/Users/tilak/src/tilakpatell.com/src/data/galaxyAssets.json'
    G = json.load(open(assets, encoding='utf8'))
    os.makedirs(OUT, exist_ok=True)
    for n in NAMES:
        k = f'models/galaxy/bf2017/levels/tatooine/meshes/{n}.lod0.glb'
        e = G.get(k)
        if not e:
            print('missing', k)
            continue
        dst = os.path.join(OUT, n + '.glb')
        if not os.path.exists(dst):
            req = urllib.request.Request(f"https://assets.tilakpatell.com/{e['hash']}/{k}", headers={'User-Agent': 'tat-town/1.0'})
            open(dst, 'wb').write(urllib.request.urlopen(req, timeout=60).read())
        print(n, os.path.getsize(dst))


if __name__ == '__main__':
    main()
