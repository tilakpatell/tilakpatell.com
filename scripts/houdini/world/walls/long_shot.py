"""Long walls: the 150 m look at one wall in the mouth, morning light, a person at its foot.
Writes a recipe with the shot `longwall` and a layer (wall, person, camera) that the stage
tools' render.py (our copy, --extra) puts on top of the scene.

    python -I long_shot.py <id> [--east 5322 --north 1610 --front-az 160 --dist 150 --sink 0.3]
"""
import argparse
import json
import math
import os
import sys

M = 'C:/Users/tilak/tatooine-master'
TOOLS = M + '/walls/work/stage-tools'
sys.path.insert(0, TOOLS)
import cameras  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('ids', nargs='+')
    ap.add_argument('--east', type=float, default=5322)
    ap.add_argument('--north', type=float, default=1610)
    ap.add_argument('--front-az', type=float, default=160)
    ap.add_argument('--dist', type=float, default=150)
    ap.add_argument('--eye', type=float, default=2.0)
    ap.add_argument('--look-up', type=float, default=4.5)
    ap.add_argument('--focal', type=float, default=50)
    ap.add_argument('--sink', type=float, default=0.3)
    ap.add_argument('--person-x', type=float, default=6.0)
    ap.add_argument('--lod', default='mid')
    ap.add_argument('--out', default=M + '/walls/work/long/shot')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    hs = cameras.Heights.load(M + '/land/mouth/heights.json')
    az = math.radians(a.front_az)
    f = (math.sin(az), math.cos(az))                 # (east, north) the wall looks along
    ax = (f[1], -f[0])                               # along the wall, its local +x
    yaw = math.degrees(math.atan2(f[0], -f[1]))      # local +z onto USD (east, -north)
    # the foot: lowest ground under the foot line, less the sink
    ys = [hs(a.east + t * ax[0], a.north + t * ax[1]) for t in range(-46, 47, 2)]
    foot = min(ys) - a.sink
    walls = []
    x = 0.0
    for i, wid in enumerate(a.ids):
        walls.append(f'''        def Xform "{wid}" (
            prepend references = @../../../kit/{wid}/piece.usd@
            variants = {{ string lod = "{a.lod}" }}
        )
        {{
            double3 xformOp:translate = ({a.east + x * ax[0]:.4f}, {foot:.4f}, {-(a.north + x * ax[1]):.4f})
            float xformOp:rotateY = {yaw:.4f}
            uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateY"]
        }}''')
    pe = a.east + a.person_x * ax[0] + 2.0 * f[0]
    pn = a.north + a.person_x * ax[1] + 2.0 * f[1]
    py = hs(pe, pn)
    shot = dict(what=f'{a.dist:.0f} m in front of a long wall ({", ".join(a.ids)}) on the wash floor, a person at its foot',
                eye=[round(a.east + a.dist * f[0], 2), round(a.north + a.dist * f[1], 2), a.eye],
                look=[a.east, a.north, round(foot - hs(a.east, a.north) + a.look_up, 2)], focal=a.focal)
    eye, target = cameras.place(shot, hs)
    cam = cameras.camera_usda('longwall', shot, eye, target, 3840, 2160)
    layer = f'''#usda 1.0
(
    defaultPrim = "World"
    metersPerUnit = 1
    upAxis = "Y"
)

def Xform "World"
{{
    def Scope "Walls"
    {{
{chr(10).join(walls)}
    }}
    def Scope "LongWallPerson"
    {{
        def Xform "person" (
            prepend references = @../../../../life/scale/person.usd@
        )
        {{
            double3 xformOp:translate = ({pe:.4f}, {py:.4f}, {-pn:.4f})
            float xformOp:rotateY = {yaw:.4f}
            uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateY"]
        }}
    }}
    def Scope "Cameras"
    {{
{cam}
    }}
}}
'''
    path = os.path.join(a.out, 'longwall.usda')
    open(path, 'w', newline='\n').write(layer)
    recipe = json.load(open(M + '/walls/work/recipes/tatooine/stage.json'))
    recipe['shots']['longwall'] = shot
    json.dump(recipe, open(os.path.join(a.out, 'stage.json'), 'w'), indent=1)
    print(json.dumps(dict(layer=path, foot=foot, person=[pe, pn, py], shot=shot, yaw=yaw)))


if __name__ == '__main__':
    main()
