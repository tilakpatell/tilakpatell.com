"""Download Poly Haven cliff scans (CC0) at 8K into M/walls/scans/<id>/ with credit.json."""
import hashlib, json, os, sys, urllib.request

M = "C:/Users/tilak/tatooine-master"
UA = {"User-Agent": "asset-list/1.0"}
SIZES = {  # real size from the Poly Haven page, metres (long, high)
    "coastal_cliff_01": (92, 10),
    "coastal_cliff_02": (41, 10),
    "coastal_cliff_04": (87, 11),
}


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()


def fetch(url, dst, md5=None):
    if os.path.exists(dst) and md5 and hashlib.md5(open(dst, "rb").read()).hexdigest() == md5:
        return
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    data = get(url)
    if md5 and hashlib.md5(data).hexdigest() != md5:
        raise SystemExit("md5 mismatch " + url)
    open(dst + ".part", "wb").write(data)
    os.replace(dst + ".part", dst)
    print("got", dst, len(data) // 1_000_000, "MB", flush=True)


def main(ids):
    for i in ids:
        files = json.loads(get("https://api.polyhaven.com/files/" + i))
        info = json.loads(get("https://api.polyhaven.com/info/" + i))
        d = f"{M}/walls/scans/{i}"
        g = files["gltf"]["8k"]["gltf"]
        fetch(g["url"], f"{d}/{i}_8k.gltf", g["md5"])
        for rel, f in g["include"].items():
            fetch(f["url"], f"{d}/{rel}", f["md5"])
        for key, fname in (("Rough", "rough"), ("AO", "ao")):
            f = files[key]["8k"]["jpg"]
            fetch(f["url"], f"{d}/textures/{i}_{fname}_8k.jpg", f["md5"])
        long_, high = SIZES[i]
        json.dump({
            "page": f"https://polyhaven.com/a/{i}",
            "author": ", ".join(info.get("authors", {}).keys()),
            "licence": "CC0",
            "real_size_m": {"long": long_, "high": high},
            "dimensions_from_api_mm": info.get("dimensions"),
            "files": "gltf 8k + rough/ao 8k jpg",
        }, open(f"{d}/credit.json", "w"), indent=1)


if __name__ == "__main__":
    main(sys.argv[1:] or list(SIZES))
