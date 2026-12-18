"""Automated Meshy Image-to-3D -> Blender 5.2 grounded Y-up PBR USD pipeline.

Reads MESHY_API_KEY (never prints or logs it!) from:
  C:\\Users\\tilak\\src\\tilakpatell.com\\.env.local

Usage:
  python meshy_aaa_generate.py --check
  python meshy_aaa_generate.py --image path\\to\\plate.png --name ben_kenobi_home --fit-width 11.5 --polycount 80000
  python meshy_aaa_generate.py --image path\\to\\plate.png --name escape_pod --fit-height 3.4 --polycount 60000
"""
from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ENV_PATH = Path(r"C:\Users\tilak\src\tilakpatell.com\.env.local")
BLENDER_EXE = Path(r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe")
HERO_DIR = Path(r"C:\Users\tilak\tatooine-master\work\agy-map-districts-v001\hero_models")
SRC_DIR = HERO_DIR / "_src_meshy"
API_BASE = "https://api.meshy.ai/openapi/v1"


def load_meshy_key(key_name: str = "MESHY_API_KEY") -> str:
    if os.environ.get(key_name):
        return os.environ[key_name].strip()
    if ENV_PATH.exists():
        for line in ENV_PATH.read_text(encoding="utf-8", errors="ignore").splitlines():
            s = line.strip()
            if s and not s.startswith("#") and "=" in s:
                k, v = s.split("=", 1)
                if k.strip() == key_name:
                    val = v.strip().strip('"').strip("'")
                    if val:
                        return val
    raise RuntimeError(f"Key '{key_name}' not found in environment or {ENV_PATH}")


def api_request(method: str, url: str, key: str, payload: dict | None = None, timeout: int = 45) -> dict:
    headers = {
        "Authorization": f"Bearer {key}",
        "User-Agent": "tatooine-agy-meshy-pipeline/1.0",
    }
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def image_to_data_uri(img_path: Path) -> str:
    mime, _ = mimetypes.guess_type(str(img_path))
    if not mime:
        mime = "image/png"
    b64 = base64.b64encode(img_path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def download_stream(url: str, dest: Path, timeout: int = 120) -> int:
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "tatooine-agy-meshy-pipeline/1.0"})
    total = 0
    with urllib.request.urlopen(req, timeout=timeout) as resp, dest.open("wb") as fp:
        while True:
            chunk = resp.read(1 << 20)
            if not chunk:
                break
            fp.write(chunk)
            total += len(chunk)
    return total


def convert_glb_to_usd(glb_path: Path, name: str, fit_mode: str, fit_m: float, render_preview: bool = True) -> dict:
    # Isolate export inside SRC_DIR/_pkg_<name>/ so textures NEVER collide across models!
    pkg_dir = SRC_DIR / f"_pkg_{name}"
    if pkg_dir.exists():
        import shutil
        shutil.rmtree(pkg_dir)
    pkg_dir.mkdir(parents=True, exist_ok=True)
    tmp_usd = pkg_dir / f"{name}.usd"
    out_usd = HERO_DIR / f"{name}.usd"
    out_tex_dir = HERO_DIR / "textures" / name
    helper = SRC_DIR / f"_convert_{name}.py"
    preview_png = HERO_DIR / "_preview_panels" / f"{name}_meshy.png"
    preview_png.parent.mkdir(parents=True, exist_ok=True)
    script = f"""
import bpy, json, math
from mathutils import Vector
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath={str(glb_path)!r})
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
baked = []
for o in list(bpy.context.scene.objects):
    if o.type == 'MESH' and 'icosphere' not in o.name.lower():
        eo = o.evaluated_get(dg)
        me = bpy.data.meshes.new_from_object(eo, preserve_all_data_layers=True, depsgraph=dg)
        no = bpy.data.objects.new(o.name + '_m', me)
        no.matrix_world = o.matrix_world.copy()
        bpy.context.scene.collection.objects.link(no)
        baked.append(no)
for o in list(bpy.context.scene.objects):
    if o not in baked:
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.object.select_all(action='DESELECT')
for o in baked:
    o.select_set(True)
bpy.context.view_layer.objects.active = baked[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

mn = Vector((1e9, 1e9, 1e9)); mx = Vector((-1e9, -1e9, -1e9))
for o in baked:
    for v in o.data.vertices:
        mn.x = min(mn.x, v.co.x); mn.y = min(mn.y, v.co.y); mn.z = min(mn.z, v.co.z)
        mx.x = max(mx.x, v.co.x); mx.y = max(mx.y, v.co.y); mx.z = max(mx.z, v.co.z)
sz = mx - mn
cur = sz.z if {fit_mode!r} == 'height' else (max(sz.x, sz.y) if {fit_mode!r} == 'span' else sz.x)
sc = {fit_m!r} / max(cur, 1e-4)
cx, cy = 0.5 * (mn.x + mx.x), 0.5 * (mn.y + mx.y)
for o in baked:
    for v in o.data.vertices:
        v.co = Vector(((v.co.x - cx) * sc, (v.co.y - cy) * sc, (v.co.z - mn.z) * sc))
    o.data.update()

# Ensure colorspace settings before USD export
for mat in bpy.data.materials:
    if not mat.use_nodes or not mat.node_tree: continue
    for n in mat.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image:
            is_col = any('base color' in lk.to_socket.name.lower() or 'emission' in lk.to_socket.name.lower()
                         for out in n.outputs for lk in out.links)
            n.image.colorspace_settings.name = 'sRGB' if is_col else 'Non-Color'

root = bpy.data.objects.new({name!r}, None)
bpy.context.scene.collection.objects.link(root)
for o in baked:
    o.parent = root
bpy.ops.wm.usd_export(
    filepath={str(tmp_usd)!r},
    export_materials=True,
    export_uvmaps=True,
    export_normals=True,
    export_textures_mode='NEW',
    overwrite_textures=True,
    convert_orientation=True,
    export_global_up_selection='Y',
    export_global_forward_selection='NEGATIVE_Z',
    root_prim_path='/{name}',
)
verts = sum(len(o.data.vertices) for o in baked)
faces = sum(len(o.data.polygons) for o in baked)
print('MESHY_USD_OK', json.dumps({{'verts': verts, 'faces': faces, 'bytes': Path({str(tmp_usd)!r}).stat().st_size}}))

if {render_preview!r}:
    scn = bpy.context.scene
    scn.render.engine = 'CYCLES'
    scn.cycles.device = 'CPU'
    scn.cycles.samples = 24
    scn.cycles.use_denoising = False
    scn.render.resolution_x = 640
    scn.render.resolution_y = 480
    scn.render.threads_mode = 'FIXED'
    scn.render.threads = 2
    scn.view_settings.view_transform = 'AgX'
    scn.view_settings.exposure = -0.35
    w = bpy.data.worlds.new('W'); scn.world = w; w.use_nodes = True
    bg = w.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (0.58, 0.64, 0.72, 1.0)
    bg.inputs['Strength'].default_value = 0.9
    rad = max((sz * sc).length * 0.5, 0.5)
    ctr = Vector((0.0, 0.0, 0.5 * sz.z * sc))
    bpy.ops.mesh.primitive_circle_add(vertices=48, radius=rad * 5.0, fill_type='NGON', location=(0, 0, -0.005))
    sun_d = bpy.data.lights.new('Sun', type='SUN'); sun_d.energy = 4.5; sun_d.color = (1.0, 0.94, 0.82)
    sun = bpy.data.objects.new('Sun', sun_d); scn.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(52), math.radians(10), math.radians(46))
    cam_d = bpy.data.cameras.new('Cam'); cam_d.lens = 45.0; cam_d.clip_end = max(1000.0, rad * 20.0)
    cam = bpy.data.objects.new('Cam', cam_d); scn.collection.objects.link(cam)
    cam.location = ctr + Vector((rad * 2.1, -rad * 2.4, rad * 1.1))
    cam.rotation_euler = (ctr - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scn.camera = cam
    scn.render.filepath = {str(preview_png)!r}
    bpy.ops.render.render(write_still=True)
    print('MESHY_PREVIEW_OK', {str(preview_png)!r})
"""
    helper.write_text(script, encoding="utf-8")
    env = os.environ.copy()
    env.update({"OPENBLAS_NUM_THREADS": "1", "OMP_NUM_THREADS": "1", "MKL_NUM_THREADS": "1"})
    proc = subprocess.run(
        [str(BLENDER_EXE), "--background", "--factory-startup", "--python-exit-code", "1", "--threads", "2", "--python", str(helper)],
        env=env, capture_output=True, text=True, timeout=300,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Blender convert failed ({proc.returncode}): {proc.stderr[-600:]}")
    for line in proc.stdout.splitlines():
        if line.startswith(("MESHY_USD_OK", "MESHY_PREVIEW_OK")):
            print(line)

    # Copy isolated textures into hero_models/textures/<name>/ and rewrite USD paths atomically!
    import shutil
    if out_tex_dir.exists():
        shutil.rmtree(out_tex_dir)
    pkg_tex = pkg_dir / "textures"
    if pkg_tex.exists():
        shutil.copytree(pkg_tex, out_tex_dir)
    shutil.copy2(tmp_usd, out_usd)
    shutil.rmtree(pkg_dir, ignore_errors=True)

    # Enforce exact connection-aware UsdUVTexture sourceColorSpace + isolated ./textures/<name>/ path via pxr
    os.environ["PXR_WORK_THREAD_LIMIT"] = "1"
    from pxr import Sdf, Usd, UsdShade
    st = Usd.Stage.Open(str(out_usd))
    roles: dict[str, set[str]] = {}
    for pr in st.Traverse():
        if pr.IsA(UsdShade.Shader):
            sh = UsdShade.Shader(pr)
            if sh.GetIdAttr().Get() == "UsdPreviewSurface":
                for inp in sh.GetInputs():
                    if inp.HasConnectedSource():
                        for s in inp.GetConnectedSources()[0]:
                            roles.setdefault(str(s.source.GetPath()), set()).add(inp.GetBaseName())
    dirty = False
    for pr in st.Traverse():
        if pr.IsA(UsdShade.Shader) and UsdShade.Shader(pr).GetIdAttr().Get() == "UsdUVTexture":
            sh = UsdShade.Shader(pr)
            f_in = sh.GetInput("file")
            if f_in and f_in.Get():
                fname = Path(f_in.Get().path).name
                new_ap = Sdf.AssetPath(f"./textures/{name}/{fname}")
                if f_in.Get().path != new_ap.path:
                    f_in.Set(new_ap)
                    dirty = True
            rset = roles.get(str(pr.GetPath()), set())
            want = "sRGB" if (rset & {"diffuseColor", "emissiveColor"}) else "raw"
            attr = pr.GetAttribute("inputs:sourceColorSpace")
            if not attr or attr.Get() != want:
                pr.CreateAttribute("inputs:sourceColorSpace", Sdf.ValueTypeNames.Token).Set(want)
                dirty = True
    if dirty:
        st.GetRootLayer().Save()
    return {"usd": str(out_usd), "textures_dir": str(out_tex_dir), "preview": str(preview_png) if render_preview else None}


def run_meshy_job(args: argparse.Namespace) -> None:
    key = load_meshy_key(args.key_name)
    img_path = Path(args.image)
    if not img_path.exists():
        raise FileNotFoundError(f"Input image not found: {img_path}")
    SRC_DIR.mkdir(parents=True, exist_ok=True)
    payload = {
        "image_url": image_to_data_uri(img_path),
        "ai_model": args.ai_model,
        "enable_pbr": True,
        "should_remesh": True,
        "should_texture": True,
        "target_polycount": args.polycount,
        "topology": "triangle",
    }
    print(f"Submitting Meshy task for {args.name} (polycount={args.polycount}, model={args.ai_model})...")
    resp = api_request("POST", f"{API_BASE}/image-to-3d", key, payload=payload)
    task_id = resp.get("result")
    if not task_id:
        raise RuntimeError(f"No task_id returned: {resp}")
    print(f"Task created: {task_id}")
    status_url = f"{API_BASE}/image-to-3d/{task_id}"
    deadline = time.time() + args.timeout_s
    while time.time() < deadline:
        st = api_request("GET", status_url, key)
        status = st.get("status")
        prog = st.get("progress", 0)
        print(f"  [{args.name}] status={status} progress={prog}%")
        if status == "SUCCEEDED":
            glb_url = (st.get("model_urls") or {}).get("glb")
            if not glb_url:
                raise RuntimeError("Task succeeded but model_urls.glb missing")
            glb_path = SRC_DIR / f"{args.name}_{task_id[:8]}.glb"
            nb = download_stream(glb_url, glb_path)
            print(f"Downloaded GLB: {glb_path} ({nb} bytes)")
            res = convert_glb_to_usd(glb_path, args.name, args.fit_mode, args.fit_m, render_preview=not args.no_preview)
            receipt = {"name": args.name, "task_id": task_id, "glb": str(glb_path), "glb_bytes": nb, **res}
            (SRC_DIR / f"{args.name}_receipt.json").write_text(json.dumps(receipt, indent=2), encoding="utf-8")
            print("MESHY_PIPELINE_DONE:", json.dumps(receipt))
            return
        if status in ("FAILED", "CANCELED", "EXPIRED"):
            raise RuntimeError(f"Meshy task failed: {st.get('task_error') or status}")
        time.sleep(8.0)
    raise TimeoutError(f"Meshy task {task_id} timed out after {args.timeout_s}s")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="Verify MESHY_API_KEY + Blender + endpoint readiness without spending credits")
    ap.add_argument("--key-name", default="MESHY_API_KEY")
    ap.add_argument("--image", help="Path to Nano Banana 2 studio plate image")
    ap.add_argument("--name", help="Output USD stem inside hero_models/")
    ap.add_argument("--fit-mode", choices=["height", "span", "width"], default="span")
    ap.add_argument("--fit-m", type=float, default=10.0)
    ap.add_argument("--polycount", type=int, default=80000)
    ap.add_argument("--ai-model", default="latest")
    ap.add_argument("--timeout-s", type=int, default=420)
    ap.add_argument("--no-preview", action="store_true")
    ap.add_argument("--convert-only", help="Skip Meshy API; convert an existing local GLB through the same USD+PBR pipeline")
    args = ap.parse_args()

    if args.check:
        key = load_meshy_key(args.key_name)
        bal = api_request("GET", f"{API_BASE}/balance", key) if False else None
        try:
            # Meshy v1 balance endpoint check (read-only)
            bal = api_request("GET", f"{API_BASE}/image-to-3d?page_size=1", key)
            ok = True
        except urllib.error.HTTPError as e:
            ok = e.code in (200, 404)
            bal = {"http": e.code}
        print(json.dumps({
            "keyLoaded": True,
            "keyName": args.key_name,
            "keyLen": len(key),
            "blenderExists": BLENDER_EXE.exists(),
            "apiReachable": ok,
            "probeSummary": f"items={len(bal)}" if isinstance(bal, list) else str(bal)[:80],
        }))
        return

    if args.convert_only:
        res = convert_glb_to_usd(Path(args.convert_only), args.name, args.fit_mode, args.fit_m, render_preview=not args.no_preview)
        print("CONVERT_ONLY_DONE:", json.dumps(res))
        return

    if not args.image or not args.name:
        ap.error("--image and --name required unless --check or --convert-only")
    run_meshy_job(args)


if __name__ == "__main__":
    main()
