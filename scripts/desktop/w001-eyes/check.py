"""Check authored networks, sparse UV scope and exposed gaze without a World load."""
import importlib.util
import json
from pathlib import Path

import numpy as np
from pxr import Sdf, Usd, UsdGeom, UsdShade


build_path=Path(__file__).with_name('build.py')
spec=importlib.util.spec_from_file_location('build_eye_overlay',build_path)
build=importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)


def local_composition(master,overlay,actor,variant):
    layer=Sdf.Layer.CreateAnonymous('isolated_two_actor_test.usda')
    layer.subLayerPaths=[str(overlay)]
    weak=Sdf.Layer.CreateAnonymous('standalone_source_references.usda')
    seed=Usd.Stage.Open(weak,Usd.Stage.LoadNone)
    name='person_townsfolk_'+variant
    src=master/'models'/name/'v001'/(name+'.usd')
    seed.DefinePrim(actor,'Xform').GetReferences().AddReference(str(src),Sdf.Path('/World'))
    layer.subLayerPaths.append(weak.identifier)
    return Usd.Stage.Open(layer,Usd.Stage.LoadNone),weak


def check_actor(master,overlay,info,variant):
    points,faces,original,subsets=build.probe.source(master,variant)
    stage,weak=local_composition(master,overlay,info['actor'],variant)
    mesh=stage.GetPrimAtPath(info['mesh'])
    subset=stage.GetPrimAtPath(info['subset'])
    mat=UsdShade.MaterialBindingAPI(subset).ComputeBoundMaterial()[0]
    if str(mat.GetPath())!=info['material']:
        raise ValueError('eye binding')
    for context,shader_name,color,tex_name,channel,uv_name,uv_slot in (
        ('','Preview','diffuseColor','PreviewColor','st','PreviewUV','varname'),
        ('mtlx','MaterialX','base_color','MaterialXColor','texcoord','MaterialXUV','geomprop')):
        surf=mat.ComputeSurfaceSource(context)[0]
        tex=UsdShade.Shader(surf.GetInput(color).GetConnectedSource()[0].GetPrim())
        uv=UsdShade.Shader(tex.GetInput(channel).GetConnectedSource()[0].GetPrim())
        if (surf.GetPrim().GetName(),tex.GetPrim().GetName(),uv.GetPrim().GetName())!=(shader_name,tex_name,uv_name):
            raise ValueError('bad shader route')
        if uv.GetInput(uv_slot).Get()!=build.PRIMVAR:
            raise ValueError('wrong UV reader')
        file=tex.GetInput('file').Get()
        if Path(file.resolvedPath)!=overlay.parent/info['texture']:
            raise ValueError('map resolution failure')
        if build.digest(Path(file.resolvedPath))!=info['textureEvidence']['sha256']:
            raise ValueError('map hash mismatch')

    pa=UsdGeom.PrimvarsAPI(mesh)
    old=np.asarray(pa.GetPrimvar('st').ComputeFlattened(),dtype='float64').reshape(-1,3,2)
    if not np.array_equal(old,original):
        raise ValueError('existing UV changed')
    uv=pa.GetPrimvar(build.PRIMVAR)
    uv_indices=np.asarray(uv.GetIndices()).reshape(-1,3)
    changed=np.flatnonzero(np.any(uv_indices,axis=1))
    eyes=subsets['mat_eyes_outer']
    if not np.array_equal(changed,np.sort(eyes)) or uv.GetInterpolation()!='faceVarying':
        raise ValueError('UV scope')
    labels=np.full(len(faces),'(unassigned)',dtype='U40')
    for key,idx in subsets.items():
        labels[idx]=key
    gaze=np.asarray(info['geometry']['gaze'])
    eyeinfo=info['geometry']['eyes']
    e0,e1=[np.asarray(eye['centerMetres']) for eye in eyeinfo]
    axis_x=(e1-e0)/np.linalg.norm(e1-e0)
    axis_y=np.cross(gaze,axis_x)
    aligned=points@np.stack((axis_x,axis_y,gaze)).T
    outer_gaze=[]
    for center in (e0,e1):
        x,y,z0=center@np.stack((axis_x,axis_y,gaze)).T
        fs,zs=build.probe.hits(aligned,faces,x,y)
        relevant=[(str(labels[k]),float((z-z0)*1000)) for k,z in sorted(zip(fs,zs),key=lambda row:-row[1]) if z>z0-.02]
        if not relevant or relevant[0][0]!='mat_eyes_outer':
            raise ValueError(f'blocked gaze axis: {relevant}')
        outer_gaze.append(relevant)
    return {'centerGazeIntersectionsRelativeMm':outer_gaze,'changedFaces':len(changed),
            'originalStPreserved':True,'bothGraphsResolve':True}


def require_canonical_layer(layer,expected):
    if layer.ExportToString()!=expected:
        raise ValueError('overlay contains unexpected authored opinions')


def negative_controls(layer,expected,first_actor):
    for scenario in ('sublayer','reference','extra-input'):
        mutant=Sdf.Layer.CreateAnonymous('negative.usda')
        if not mutant.ImportFromString(layer.ExportToString()):
            raise ValueError('failed to create negative overlay')
        if scenario=='sublayer':
            mutant.subLayerPaths.append('unexpected.usda')
        elif scenario=='reference':
            mutant.GetPrimAtPath(first_actor['actor']).referenceList.prependedItems=[Sdf.Reference('unexpected.usda')]
        else:
            shader=mutant.GetPrimAtPath(first_actor['material']+'/Preview')
            Sdf.AttributeSpec(shader,'inputs:unexpectedColor',Sdf.ValueTypeNames.Color3f)
        try:
            require_canonical_layer(mutant,expected)
        except ValueError:
            continue
        raise ValueError(f'negative control unexpectedly passed: {scenario}')


def main():
    master,out=build.arguments()
    proof=json.loads((out/'proof.json').read_text(encoding='utf-8'))
    overlay=out/'eye-materials.usda'
    if build.digest(overlay)!=proof['overlaySHA256']:
        raise ValueError('overlay digest mismatch')
    layer=Sdf.Layer.FindOrOpen(str(overlay))
    if not layer:
        raise ValueError('cannot open overlay')
    stage=Usd.Stage.CreateInMemory()
    canonical=build.author(stage,master)
    expected=stage.GetRootLayer().ExportToString()
    require_canonical_layer(layer,expected)
    if set(proof['actors'])!=set(canonical):
        raise ValueError('unexpected proof actor IDs')
    for variant,expected_actor in canonical.items():
        info=proof['actors'][variant]
        if any(info.get(key)!=value for key,value in expected_actor.items()):
            raise ValueError('unexpected actor source or geometry proof')
    negative_controls(layer,expected,canonical['a'])
    results={variant:check_actor(master,overlay,info,variant) for variant,info in proof['actors'].items()}
    print(json.dumps({'actors':results,'negativeControls':['sublayer','reference','extra-input']}))


if __name__=='__main__':
    main()
