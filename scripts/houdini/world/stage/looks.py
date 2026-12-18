"""The check before a frame is rendered: every visible thing has a real look.

    hython looks.py RENDER_DIR/render.usda

A frame fails before husk starts when any rendered prim has no bound material, a texture
path does not resolve to a file, or a material's base colour is a plain grey constant
(clay: the owner, 17 December, "Where's the color"). A Karma .rat cache older than its
texture is removed, since Karma would go on reading the old picture (NEWS, 11:09 and 16:39).
With the master folder, models are held to their true size too (scale_check.py).

Tested by test_looks.py (the clay rule).
"""
import os
import sys

GREY_SAT = 0.05      # a constant base colour this close to grey is clay


def saturation(rgb):
    hi, lo = max(rgb), min(rgb)
    return (hi - lo) / hi if hi > 1e-6 else 0.0


def check(stage_path, log=print, master=None, clay_warn=False):
    """(faults, stale .rat files removed)."""
    from pxr import Usd, UsdGeom, UsdShade
    st = Usd.Stage.Open(stage_path)
    faults, mats, whites = [], {}, []
    for p in st.Traverse():
        if not (p.IsA(UsdGeom.Gprim)):
            continue
        im = UsdGeom.Imageable(p)
        if im.ComputeVisibility() == 'invisible' or im.ComputePurpose() in ('proxy', 'guide'):
            continue
        m, _ = UsdShade.MaterialBindingAPI(p).ComputeBoundMaterial()
        if not m:
            faults.append(f'no material: {p.GetPath()}')
            continue
        mats.setdefault(str(m.GetPath()), m)
    for path, m in mats.items():
        sh = None
        for ctx in ('mtlx', 'karma', ''):
            sh = m.ComputeSurfaceSource(ctx)[0]
            if sh:
                break
        if not sh:
            faults.append(f'no surface shader: {path}')
            continue
        bc = sh.GetInput('base_color') or sh.GetInput('diffuseColor')
        if bc and not bc.HasConnectedSource():
            v = bc.Get()
            op = sh.GetInput('opacity') or sh.GetInput('transmission')
            clear = 'glass' in path.lower() or (bool(op) and not op.HasConnectedSource() and op.Get() is not None
                                                 and (float(op.Get()) < 0.99 if sh.GetInput('opacity') else float(op.Get()) > 0.01))
            if v is not None and saturation(tuple(v)) < GREY_SAT and not clear:
                if max(v) > 0.9:
                    # plain white: not clay, but no real material either; listed, the frame goes on
                    whites.append(path)
                elif clay_warn:
                    # a run posted as it is (v003): listed in the frame's looks.json and the summary, never hidden
                    whites.append(f'CLAY {path}')
                    log(f'clay, let through for this run: {path}')
                else:
                    faults.append(f'clay (plain grey base colour {tuple(round(float(c), 3) for c in v)}): {path}')
    removed = []
    for p in st.Traverse():
        if p.GetTypeName() != 'Shader':
            continue
        for i in UsdShade.Shader(p).GetInputs():
            if i.GetBaseName() != 'file':
                continue
            v = i.Get()
            if v is None or not v.path:
                continue
            rp = v.resolvedPath
            if not rp or not os.path.exists(rp):
                faults.append(f'texture does not resolve: {v.path} ({p.GetPath()})')
                continue
            rat = rp + '.rat'
            if os.path.exists(rat) and os.path.getmtime(rat) < os.path.getmtime(rp):
                try:
                    os.remove(rat)
                    removed.append(rat)
                except OSError as e:
                    faults.append(f'stale .rat that could not be removed: {rat} ({e})')
    for r in removed:
        log(f'removed a stale .rat, older than its texture: {r}')
    if whites:
        log(f'plain white base colour, no texture ({len(whites)}; not failed): ' + ', '.join(whites[:6]))
    if master:
        import scale_check
        sf, unmatched = scale_check.models(st, master)
        faults += sf
        if unmatched:
            log(f'scale: no row in planet/sizes.json for {", ".join(unmatched)} (not failed)')
    check.warnings = whites            # plain white and, in a clay_warn run, clay: listed, not failed
    return sorted(set(faults)), removed


def camera_fault(stage_path, cam_path, master, place, flat=True):
    """A camera under the ground it is meant to stand on, or turned upside down, makes a frame that
    looks at the land's underside (17 Dec: a walk frame upside down with a flat orange floor, from the
    land-1 cameras on land 2). None when it stands over the drawn ground and its up points up."""
    import numpy as np
    from pxr import Sdf, Usd, UsdGeom
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import assemble
    import carry
    st = Usd.Stage.OpenMasked(stage_path, Usd.StagePopulationMask([Sdf.Path(cam_path)]))
    cam = st.GetPrimAtPath(cam_path)
    if not cam:
        return f'camera: no {cam_path} in the stage'
    m = UsdGeom.Xformable(cam).ComputeLocalToWorldTransform(0)
    eye = m.ExtractTranslation()
    up = m.GetRow3(1)
    if up[1] <= 0:
        return f'camera: {cam_path} is upside down (its up is {tuple(round(v, 2) for v in up)})'
    if not flat:
        return None          # bent onto the sphere: the eye's height is checked by the horizon test
    g = carry.Ground(master, place, assemble.patch_dir(place))
    h = float(g(np.array([eye[0]]), np.array([-eye[2]]))[0])
    if h == h and eye[1] < h + 0.05:
        return f'camera: {cam_path} stands {h - eye[1]:.2f} m under the ground at its place (eye {eye[1]:.2f} m, ground {h:.2f} m)'
    return None


if __name__ == '__main__':
    f, _ = check(sys.argv[1])
    print('\n'.join(f) or 'every visible thing has a real look')
    sys.exit(1 if f else 0)
