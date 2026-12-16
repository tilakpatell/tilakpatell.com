# line3.py FILE PRREF BASEREF KEYPREFIX : word-level 3-way merge of the one line starting with KEYPREFIX
import sys,subprocess,re,tempfile,os
f,pr,base,key=sys.argv[1:5]
show=lambda r: subprocess.run(['git','show',f'{r}:{f}'],capture_output=True,text=True).stdout.splitlines(True)
line=lambda L: [l for l in L if l.startswith(key)]
cur=open(f).read().splitlines(True)
O=[i for i,l in enumerate(cur) if l.startswith(key)]; B=line(show(base)); T=line(show(pr))
assert len(O)==1 and len(B)==1 and len(T)==1,(len(O),len(B),len(T))
tok=lambda s: '\n'.join(re.findall(r'\S+|\s+',s))+'\n'
d=tempfile.mkdtemp(); p=lambda n,s: (open(os.path.join(d,n),'w').write(tok(s)), os.path.join(d,n))[1]
o,b,t=p('o',cur[O[0]]),p('b',B[0]),p('t',T[0])
r=subprocess.run(['git','merge-file','-p',o,b,t],capture_output=True,text=True)
if r.returncode!=0: print('CONFLICT'); sys.exit(1)
cur[O[0]]=''.join(r.stdout.split('\n')[:-1]) if r.stdout.endswith('\n') else r.stdout.replace('\n','')
cur[O[0]]=r.stdout.replace('\n','') + ('\n' if not cur[O[0]].endswith('\n') else '')
open(f,'w').write(''.join(cur)); print('merged')
