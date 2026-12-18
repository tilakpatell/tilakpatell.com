import sys, os, urllib.request, concurrent.futures as cf
out=sys.argv[1]; z=int(sys.argv[2])
def get(xy):
    x,y=xy; p=f"{out}/{z}_{x}_{y}.png"
    if os.path.exists(p): return
    for i in range(4):
        try:
            urllib.request.urlretrieve(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",p); return
        except Exception as e: err=e
    print("fail",xy,err)
n=2**z
with cf.ThreadPoolExecutor(16) as ex: list(ex.map(get,[(x,y) for x in range(n) for y in range(n)]))
