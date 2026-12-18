"""Build the original W001 A/C eye map and two-actor USD candidate."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import sys

import numpy as np
from PIL import Image
from pxr import Sdf, Usd, UsdGeom, UsdShade, Vt


probe_file = Path(__file__).with_name('source_geometry.py')
probe_spec = importlib.util.spec_from_file_location('eye_topology', probe_file)
probe = importlib.util.module_from_spec(probe_spec)
probe_spec.loader.exec_module(probe)
T = Sdf.ValueTypeNames
PRIMVAR = 'w001EyeUV'
SIZE = 1024
SPAN_MM = 28.5
IRIS_MM = 5.7
PUPIL_MM = 1.6
ACTORS = {'a':'/World/MosEisley/prop_01_person_townsfolk_a',
          'c':'/World/MosEisley/prop_03_person_townsfolk_c'}


def arguments():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--master',type=Path,required=True)
    parser.add_argument('--version',required=True,help='New eyes-vNNN bundle under the master render root')
    args=parser.parse_args()
    if not re.fullmatch(r'eyes-v\d{3}',args.version):
        parser.error('version must match eyes-vNNN')
    master=args.master.resolve(strict=True)
    out=master/'renders/2026-12-18-assets-W001'/args.version
    if out.resolve()!=out:
        parser.error('output path may not cross a link')
    return master,out


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def smooth(lo, hi, values):
    t = np.clip((values-lo)/(hi-lo),0,1)
    return t*t*(3-2*t)


def albedo(variant, path):
    axis = (np.arange(SIZE, dtype='float32')+.5-SIZE/2)*(SPAN_MM/SIZE)
    x,y = axis[None,:], -axis[:,None]
    r = np.hypot(x,y)
    angle = np.arctan2(y,x)
    mottling = (np.sin(4.3*x+9.2*y)+np.cos(6.1*x-3.5*y)+np.sin(8.2*x+1.6*y))/3
    sclera = np.array([199,190,181],dtype='float32') + (
        -11*smooth(5.8,13,r) + 1.3*mottling)[...,None]
    inner_r = smooth(PUPIL_MM, IRIS_MM, r)
    fibre = (np.sin(54*angle+3.2*r+1.7*np.sin(17*angle)) +
             np.sin(93*angle+4*r)+np.sin(127*angle-3.1*r))/3
    collar = .5+.5*np.sin(6.3*r+1.8*np.sin(22*angle))
    limbus = smooth(4.85,IRIS_MM,r)
    iris_base = [91,65,47] if variant=='a' else [68,61,46]
    iris = np.array(iris_base,dtype='float32') + (
        12*fibre + 7*collar + 8*(1-inner_r) - 32*limbus)[...,None]
    iris_to_sclera = smooth(IRIS_MM-.11,IRIS_MM+.11,r)[...,None]
    eye = (1-iris_to_sclera)*iris + iris_to_sclera*sclera
    pupil_to_iris = smooth(PUPIL_MM-.06,PUPIL_MM+.06,r)[...,None]
    eye = pupil_to_iris*eye + (1-pupil_to_iris)*np.array([12,10,9],dtype='float32')
    pixels = np.rint(np.clip(eye,0,255)).astype('uint8')
    Image.fromarray(pixels).save(path, optimize=False)
    with Image.open(path) as check:
        check.load()
        if check.size != (SIZE,SIZE) or check.mode != 'RGB' or not np.array_equal(np.asarray(check),pixels):
            raise ValueError('eye texture decode mismatch')
    return {'dimensions':[SIZE,SIZE], 'mode':'RGB8 sRGB', 'sha256':digest(path),
            'profileRGB':{str(mm):pixels[SIZE//2,SIZE//2+round(mm*SIZE/SPAN_MM)].tolist()
                          for mm in (0,1.3,1.9,3.6,5.5,5.9,8.0,12.4)},
            'irisChannelStd':pixels[(r>2.0)&(r<4.6)].std(axis=0).tolist()}


def eye_uv(points, faces, original_uv, eye):
    if not np.array_equal(original_uv[eye], np.broadcast_to([0,1], (len(eye),3,2))):
        raise ValueError('original eye UVs no longer degenerate')
    groups = []
    for member in probe.islands(points[faces[eye]]):
        eye_faces = eye[member]
        triangles = points[faces[eye_faces]]
        ocular = np.unique(triangles.reshape(-1,3).round(7),axis=0)
        if len(eye_faces)!=448 or len(ocular)!=226:
            raise ValueError('unexpected eye geometry')
        edges: dict[tuple, int] = {}
        for face in np.round(triangles,7):
            a,b,c = map(tuple,face)
            for edge in [(a,b),(b,c),(c,a)]:
                key = tuple(sorted(edge))
                edges[key] = edges.get(key,0)+1
        if set(edges.values()) != {2}:
            raise ValueError('open or nonmanifold eye')
        origin = ocular.mean(axis=0)
        q = ocular-origin
        center = origin+np.linalg.lstsq(np.c_[2*q,np.ones(len(q))],(q*q).sum(axis=1),rcond=None)[0][:3]
        groups.append((center,eye_faces,triangles,ocular))
    if len(groups)!=2:
        raise ValueError('expected two eye surfaces')
    left,right=sorted(groups,key=lambda row:row[0][0])
    eye_line = right[0]-left[0]
    axis_x = eye_line/np.linalg.norm(eye_line)
    gaze = np.cross(axis_x,np.array([0,1,0]))
    gaze/=np.linalg.norm(gaze)
    axis_y = np.cross(gaze,axis_x)
    values = [(.5,.5)]
    index = np.zeros((len(faces),3),dtype='int32')
    records=[]
    for center,ids,triangles,ocular in (left,right):
        relative = triangles-center
        px,py,pz = relative@axis_x,relative@axis_y,relative@gaze
        radial=np.hypot(px,py)
        rear = pz<0
        # Reflect no iris into the rear pole. A rear corner samples the sclera edge.
        factor=np.where(rear,np.maximum(1,.010/np.maximum(radial,1.e-8)),1.)
        projected=np.stack((px*factor,py*factor),axis=-1)*(1000/SPAN_MM)+.5
        if np.min(projected)<0 or np.max(projected)>1:
            raise ValueError('ocular projection exceeds texture')
        index[ids]=np.arange(len(values),len(values)+projected.size//2).reshape(-1,3)
        values.extend(map(tuple, projected.reshape(-1,2)))
        rads=1000*np.linalg.norm(ocular-center,axis=1)
        records.append({'centerMetres':center.tolist(),'radiusMm':rads.mean(),
                        'radiusStdDevMm':rads.std(),'corners':len(ids)*3,
                        'faces':len(ids),'points':len(ocular),'watertight':True,
                        'uvMin':projected.min(axis=(0,1)).tolist(),
                        'uvMax':projected.max(axis=(0,1)).tolist()})
    if np.count_nonzero(index)!=len(eye)*3 or len(values)!=1+len(eye)*3:
        raise ValueError('unexpected changed corner count')
    return values,index.reshape(-1),{'gaze':gaze.tolist(),
            'eyeSeparationMm':float(np.linalg.norm(eye_line)*1000), 'eyes':records}


def node(stage,path,node_id):
    out=UsdShade.Shader.Define(stage,path)
    out.CreateIdAttr(node_id)
    return out


def put(shader, name, type_name, value):
    attr=shader.CreateInput(name,type_name)
    attr.Set(value)
    return attr


def connect(shader,name,type_name,output):
    if not shader.CreateInput(name,type_name).ConnectToSource(output):
        raise ValueError('USD shade connection failed')


def material(stage,actor,asset):
    path=actor+'/W001EyesMaterial'
    mat=UsdShade.Material.Define(stage,path)
    uv=node(stage,path+'/PreviewUV','UsdPrimvarReader_float2')
    put(uv,'varname',T.String,PRIMVAR)
    tex=node(stage,path+'/PreviewColor','UsdUVTexture')
    put(tex,'file',T.Asset,Sdf.AssetPath(asset))
    put(tex,'sourceColorSpace',T.Token,'sRGB')
    put(tex,'wrapS',T.Token,'clamp')
    put(tex,'wrapT',T.Token,'clamp')
    connect(tex,'st',T.Float2,uv.CreateOutput('result',T.Float2))
    surf=node(stage,path+'/Preview','UsdPreviewSurface')
    connect(surf,'diffuseColor',T.Color3f,tex.CreateOutput('rgb',T.Float3))
    for key,val in {'ior':1.38,'roughness':.27,'opacity':1.,'metallic':0.,
                    'clearcoat':.14,'clearcoatRoughness':.20}.items():
        put(surf,key,T.Float,val)
    mat.CreateSurfaceOutput().ConnectToSource(surf.CreateOutput('surface',T.Token))

    mx_uv=node(stage,path+'/MaterialXUV','ND_geompropvalue_vector2')
    put(mx_uv,'geomprop',T.String,PRIMVAR)
    mx_tex=node(stage,path+'/MaterialXColor','ND_image_color3')
    put(mx_tex,'file',T.Asset,Sdf.AssetPath(asset)).GetAttr().SetColorSpace('srgb_texture')
    put(mx_tex,'uaddressmode',T.String,'clamp')
    put(mx_tex,'vaddressmode',T.String,'clamp')
    connect(mx_tex,'texcoord',T.Float2,mx_uv.CreateOutput('out',T.Float2))
    mx=node(stage,path+'/MaterialX','ND_standard_surface_surfaceshader')
    connect(mx,'base_color',T.Color3f,mx_tex.CreateOutput('out',T.Color3f))
    for key,val in {'base':1.,'specular':1.,'specular_IOR':1.38,
                    'specular_roughness':.27,'metalness':0.,'coat':.14,
                    'coat_roughness':.20,'coat_IOR':1.38,'transmission':0.}.items():
        put(mx,key,T.Float,val)
    mat.CreateSurfaceOutput('mtlx').ConnectToSource(mx.CreateOutput('out',T.Token))
    return mat


def author(stage,master):
    actors={}
    for variant,actor in ACTORS.items():
        tex='eye-'+variant+'-srgb.png'
        p,f,uv,ss=probe.source(master,variant)
        num='abc'.index(variant)+1
        head=f'heads_genmale_0{num}_head'
        mesh_path=f'{actor}/{head}/{head}_mesh'
        eye=ss['mat_eyes_outer']
        values,indices,geometry=eye_uv(p,f,uv,eye)
        mesh=stage.OverridePrim(mesh_path)
        pa=UsdGeom.PrimvarsAPI(mesh).CreatePrimvar(PRIMVAR,T.TexCoord2fArray,UsdGeom.Tokens.faceVarying)
        pa.Set(Vt.Vec2fArray.FromNumpy(np.asarray(values,dtype='float32')))
        pa.SetIndices(Vt.IntArray.FromNumpy(indices))
        mat=material(stage,actor,'./'+tex)
        subset_path=mesh_path+'/mat_eyes_outer'
        subset=stage.OverridePrim(subset_path)
        if not UsdShade.MaterialBindingAPI.Apply(subset).Bind(mat):
            raise ValueError('cannot author eye material binding')
        actors[variant]={'actor':actor,'mesh':mesh_path,'subset':subset_path,
                         'material':str(mat.GetPath()),'sourceSHA256':probe.SHA[num-1],
                         'texture':tex,'geometry':geometry}
    layer=stage.GetRootLayer()
    for host in ('/World','/World/MosEisley',*ACTORS.values()):
        layer.GetPrimAtPath(host).specifier=Sdf.SpecifierOver
    return actors


def main():
    master,out=arguments()
    out.mkdir(exist_ok=False,parents=True)
    stage=Usd.Stage.CreateNew(str(out/'eye-materials.usda'))
    actors=author(stage,master)
    for variant,info in actors.items():
        info['textureEvidence']=albedo(variant,out/info['texture'])
    proof={'scope':'Only two direct Mos Eisley eye subsets and dedicated primvars',
           'spanMm':SPAN_MM,'irisDiameterMm':2*IRIS_MM,'daylightPupilDiameterMm':2*PUPIL_MM,
           'albedoProvenance':'Original radial RGB albedo, no textures reused, no baked catchlights.',
           'actors':actors}
    layer=stage.GetRootLayer()
    if not layer.Save():
        raise ValueError('USD overlay save failed')
    proof['overlaySHA256']=digest(out/'eye-materials.usda')
    (out/'proof.json').write_text(json.dumps(proof,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(proof,sort_keys=True))


if __name__=='__main__':
    if sys.flags.optimize:
        raise RuntimeError('optimization disabled')
    main()
