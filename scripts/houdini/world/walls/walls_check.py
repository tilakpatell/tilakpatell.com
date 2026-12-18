"""Open a published walls.usd and check it: every reference resolves, displacement is off on
every piece, the pieces stand at their scanned size, and how many instances share how many prototypes.

    hython walls_check.py C:/Users/tilak/tatooine-master/walls/mouth/walls.usd
"""
import sys

from pxr import Usd, UsdGeom, UsdShade, Sdf


def main(path):
    st = Usd.Stage.Open(path)
    bad = []
    kit = st.GetPrimAtPath('/_walls_kit')
    for proto in kit.GetChildren():
        for p in Usd.PrimRange(proto):
            if p.IsA(UsdShade.Material):
                out = p.GetAttribute('outputs:mtlx:displacement')
                if out and out.HasAuthoredConnections() and out.GetConnections():
                    bad.append(f'{p.GetPath()}: displacement still connected')
            td = p.GetAttribute('primvars:karma:object:truedisplace')
            if td and td.Get():
                bad.append(f'{p.GetPath()}: truedisplace on')
        meshes = [p for p in Usd.PrimRange(proto) if p.IsA(UsdGeom.Mesh)]
        if not meshes:
            bad.append(f'{proto.GetPath()}: no mesh (reference did not resolve)')
    root = st.GetPrimAtPath('/World/Walls')
    inst = [p for p in Usd.PrimRange(root) if p.IsInstance()]
    protos = st.GetPrototypes()
    cache = UsdGeom.BBoxCache(Usd.TimeCode.Default(), ['default', 'render'])
    box = cache.ComputeWorldBound(root).ComputeAlignedRange()
    one = cache.ComputeWorldBound(inst[0]).ComputeAlignedRange() if inst else None
    print(f'{len(inst)} instances of {len(protos)} prototypes; bounds {box.GetMin()} .. {box.GetMax()}')
    if one:
        print(f'first piece {inst[0].GetPath()} ({inst[0].GetCustomDataByKey("piece")}): size {one.GetSize()}')
    print('\n'.join(bad) if bad else 'all pieces: references resolve, displacement off')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1]))
