# hunk3.py FILE THEIRSREF : resolve conflict hunks line by line (aligned by a line's first 40 chars) with a word-level 3-way merge against merge-base; lines only one side has are kept
import re,sys,subprocess,tempfile,os
f,tr=sys.argv[1],sys.argv[2]
base=subprocess.run(['git','merge-base','HEAD',tr],capture_output=True,text=True).stdout.strip()
B=subprocess.run(['git','show',f'{base}:{f}'],capture_output=True,text=True).stdout.splitlines()
t=open(f).read(); tok=lambda s:'\n'.join(re.findall(r'\S+|\s+',s))+'\n'; d=tempfile.mkdtemp(); bad=[]
def w(n,s): p=os.path.join(d,n); open(p,'w').write(tok(s)); return p
K=lambda s:s[:40]
def fix(m):
    H=m.group(1).splitlines(); T=m.group(2).splitlines(); hk={K(x):x for x in H}; out=[]; seen=set()
    for th in T:
        k=K(th); seen.add(k)
        if k not in hk: out.append(th); continue
        h=hk[k]
        if h==th: out.append(h); continue
        bl=[x for x in B if K(x)==k]
        if not bl: bad.append('no base: '+k); out.append(h); continue
        r=subprocess.run(['git','merge-file','-p',w('o',h),w('b',bl[0]),w('t',th)],capture_output=True,text=True)
        if r.returncode: bad.append('conflict: '+k); out.append(h)
        else: out.append(r.stdout.replace('\n',''))
    for h in H:
        if K(h) not in seen: out.append(h)
    return '\n'.join(out)+'\n'
t=re.sub(r'<<<<<<< [^\n]*\n(.*?)=======\n(.*?)>>>>>>> [^\n]*\n',fix,t,flags=re.S)
open(f,'w').write(t); print('problems:',bad)
