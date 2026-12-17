"""Fetch a Sketchfab model's own files (the glTF archive, at its author's map sizes).

    SKETCHFAB_API_TOKEN=... python -I sketchfab.py <uid> <out dir>

Writes <out dir>/source/ (the archive unpacked, never run, only read) and
<out dir>/source.json: name, author, licence, link, as Sketchfab states them.
Only CC0 and CC BY models are taken; anything else stops here.
"""

import json
import os
import sys
import urllib.request
import zipfile

API = "https://api.sketchfab.com/v3"
ALLOWED = {"CC0 Public Domain", "CC Attribution", "Creative Commons Zero", "CC Attribution 4.0"}


def get(url, token=None):
    req = urllib.request.Request(url, headers={"Authorization": f"Token {token}"} if token else {})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read())


def main():
    uid, out = sys.argv[1], sys.argv[2]
    token = os.environ.get("SKETCHFAB_API_TOKEN")
    if not token:
        raise SystemExit("SKETCHFAB_API_TOKEN is not set")
    meta = get(f"{API}/models/{uid}")
    lic = (meta.get("license") or {}).get("label", "")
    if lic not in ALLOWED:
        raise SystemExit(f"{uid}: licence {lic!r} is not CC0 or CC BY")
    os.makedirs(out, exist_ok=True)
    src = os.path.join(out, "source")
    if not os.path.isdir(src):
        dl = get(f"{API}/models/{uid}/download", token)
        url = dl["gltf"]["url"]
        zpath = os.path.join(out, "source.zip")
        urllib.request.urlretrieve(url, zpath)
        with zipfile.ZipFile(zpath) as z:
            for n in z.namelist():
                if n.startswith("/") or ".." in n.split("/"):
                    raise SystemExit(f"refusing a path outside the folder: {n}")
            z.extractall(src)
        os.remove(zpath)
    credit = {
        "name": meta.get("name"),
        "source": meta.get("viewerUrl"),
        "author": (meta.get("user") or {}).get("displayName"),
        "author_link": (meta.get("user") or {}).get("profileUrl"),
        "licence": lic,
        "licence_link": (meta.get("license") or {}).get("url"),
        "from": "sketchfab",
        "uid": uid,
    }
    with open(os.path.join(out, "source.json"), "w") as f:
        json.dump(credit, f, indent=1)
    print(json.dumps(credit))


main()
