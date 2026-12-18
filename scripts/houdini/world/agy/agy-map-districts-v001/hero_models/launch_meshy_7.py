"""Launch all 7 Nano Banana 2 -> Meshy Image-to-3D PBR tasks in parallel, then serialize Blender USD conversion."""
from __future__ import annotations

import json
import sys
import threading
import time
import urllib.error
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import meshy_aaa_generate as mg  # type: ignore

BRAIN = Path(r"C:\Users\tilak\.gemini\antigravity\brain\c83c8ab3-e165-4320-aef6-f4233a303113")
SRC_DIR = mg.SRC_DIR
SRC_DIR.mkdir(parents=True, exist_ok=True)

JOBS = [
    ("ben_kenobi_home", BRAIN / "kenobi_hermitage_studio_model_1797619495678.jpg", "span", 13.0, 100000),
    ("carkoon_rib_beak", BRAIN / "sarlacc_mouth_centerpiece_studio_1797619494689.jpg", "span", 22.0, 100000),
    ("t16_skyhopper", BRAIN / "t16_skyhopper_miniature_3quarter_1797619497683.jpg", "span", 10.4, 90000),
    ("escape_pod", BRAIN / "escape_pod_studio_3_4_front_v2_1797619507836.jpg", "height", 3.4, 80000),
    ("tosche_power_pylon", BRAIN / "tosche_pylon_tower_studio_1797619513025.jpg", "height", 14.0, 85000),
    ("lars_shmi_graves", BRAIN / "tatooine_lars_gravesite_markers_prop_1797619516342.jpg", "span", 6.2, 60000),
    ("arena_banner_gantry", BRAIN / "mos_espa_podrace_archway_miniature_1797619517338.jpg", "span", 27.6, 100000),
]

BLENDER_LOCK = threading.Lock()


def run_one(job: tuple[str, Path, str, float, int]) -> dict:
    name, img_path, fit_mode, fit_m, poly = job
    key = mg.load_meshy_key("MESHY_API_KEY")
    payload = {
        "image_url": mg.image_to_data_uri(img_path),
        "ai_model": "latest",
        "enable_pbr": True,
        "should_remesh": True,
        "should_texture": True,
        "target_polycount": poly,
        "topology": "triangle",
    }
    task_id = None
    for attempt in range(4):
        try:
            resp = mg.api_request("POST", f"{mg.API_BASE}/image-to-3d", key, payload=payload, timeout=60)
            task_id = resp.get("result")
            if task_id:
                break
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="ignore")[:240]
            print(f"[{name}] HTTP {e.code} attempt {attempt+1}: {body}", flush=True)
            if e.code == 429:
                time.sleep(10 * (attempt + 1))
                continue
            if e.code in (400, 401, 402, 403):
                # Fallback check if alt key only on 402
                if e.code == 402:
                    return {"name": name, "status": "NO_CREDITS", "detail": body}
                return {"name": name, "status": f"HTTP_{e.code}", "detail": body}
        except Exception as e:
            print(f"[{name}] POST err attempt {attempt+1}: {e}", flush=True)
            time.sleep(5)
    if not task_id:
        return {"name": name, "status": "SUBMIT_FAILED"}

    print(f"[{name}] SUBMITTED task_id={task_id}", flush=True)
    status_url = f"{mg.API_BASE}/image-to-3d/{task_id}"
    deadline = time.time() + 480
    last_prog = -1
    while time.time() < deadline:
        try:
            st = mg.api_request("GET", status_url, key, timeout=30)
        except Exception as e:
            print(f"[{name}] poll err: {e}", flush=True)
            time.sleep(8)
            continue
        status = st.get("status")
        prog = st.get("progress", 0)
        if prog != last_prog or status != "IN_PROGRESS":
            print(f"[{name}] {status} {prog}%", flush=True)
            last_prog = prog
        if status == "SUCCEEDED":
            glb_url = (st.get("model_urls") or {}).get("glb")
            if not glb_url:
                return {"name": name, "status": "NO_GLB_URL", "task_id": task_id}
            glb_path = SRC_DIR / f"{name}_{task_id[:8]}.glb"
            nb = mg.download_stream(glb_url, glb_path)
            print(f"[{name}] DOWNLOADED {nb} bytes -> {glb_path.name}", flush=True)
            # Save Meshy thumbnail & PBR texture URLs metadata (no secrets)
            meta = {"task_id": task_id, "glb": str(glb_path), "glb_bytes": nb,
                    "texture_urls": st.get("texture_urls"), "polycount_target": poly}
            (SRC_DIR / f"{name}_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
            with BLENDER_LOCK:
                print(f"[{name}] Converting to grounded Y-up USD via Blender 5.2...", flush=True)
                res = mg.convert_glb_to_usd(glb_path, name, fit_mode, fit_m, render_preview=False)
            out = {"name": name, "status": "OK", "task_id": task_id, "glb": str(glb_path), "glb_bytes": nb, **res}
            (SRC_DIR / f"{name}_receipt.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
            print(f"[{name}] DONE -> {out['usd']}", flush=True)
            return out
        if status in ("FAILED", "CANCELED", "EXPIRED"):
            return {"name": name, "status": status, "task_id": task_id, "error": st.get("task_error")}
        time.sleep(8)
    return {"name": name, "status": "TIMEOUT", "task_id": task_id}


def main() -> None:
    results = []
    with ThreadPoolExecutor(max_workers=7) as ex:
        futs = [ex.submit(run_one, j) for j in JOBS]
        for fut in as_completed(futs):
            r = fut.result()
            results.append(r)
            print("SUMMARY_ITEM:", json.dumps(r), flush=True)
    (SRC_DIR / "meshy_7_receipt.json").write_text(json.dumps(results, indent=2), encoding="utf-8")
    ok = sum(1 for r in results if r.get("status") == "OK")
    print(f"ALL_DONE: {ok}/{len(JOBS)} SUCCEEDED", flush=True)


if __name__ == "__main__":
    main()
