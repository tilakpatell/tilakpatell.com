import re,sys,difflib
p,br=sys.argv[1],sys.argv[2]; t=open(p).read()
pat=re.compile(r'<<<<<<< HEAD\n(.*?)=======\n(.*?)>>>>>>> '+re.escape(br)+r'\n',re.S)
reps=[]
def fix(m):
    h,th=m.group(1),m.group(2)
    a=re.findall(r'\S+|\s+',h); b=re.findall(r'\S+|\s+',th)
    out=[]
    for op,i1,i2,j1,j2 in difflib.SequenceMatcher(None,a,b,autojunk=False).get_opcodes():
        if op=='equal': out+=a[i1:i2]
        elif op=='delete': out+=a[i1:i2]
        elif op=='insert': out+=b[j1:j2]
        else:
            reps.append((''.join(a[i1:i2]),''.join(b[j1:j2]))); out+=a[i1:i2]
    return ''.join(out)
t,n=pat.subn(fix,t); open(p,'w').write(t)
print('hunks',n,'replacements kept as HEAD:',len(reps))
for x,y in reps: print('  HEAD:',repr(x[:120]),'\n  THEIRS:',repr(y[:120]))
