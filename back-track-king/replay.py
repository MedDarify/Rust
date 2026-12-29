# replay.py <log> [show turns e.g. 10,20]   replays a game with the rules and explains the income
import re,sys,collections
L=open(sys.argv[1]).read(); show=set(map(int,sys.argv[2].split(','))) if len(sys.argv)>2 and sys.argv[2]!='sum' else set()
me=int(re.search(r'  (\d) mdarify \(me',L).group(1))
dim,reg,kind,towns=re.search(r'MAP (.*)',L).group(1).split('|'); W,H=map(int,dim.split()); reg=list(map(int,reg.split(','))); kind=list(map(int,kind))
T=[(int(a),[int(x) for x in b.split(',') if x]) for a,b in (t.split(':') for t in towns.split(';'))]
own=[-1]*(W*H); town={t[0] for t in T}; un=collections.Counter(); ink=set(); score=[0,0]
def near(c):
    if c>=W: yield c-W
    if c%W<W-1: yield c+1
    if c<W*(H-1): yield c+W
    if c%W: yield c-1
def path(a,b):
    d={b:0}; q=[b]
    for c in q:
        for n in near(c):
            if n not in d and (n in town or own[n]>=0): d[n]=d[c]+1; q.append(n)
    if a not in d: return None
    p=[]; c=a
    while c!=b: c=next(n for n in near(c) if d.get(n)==d[c]-1); p.append(c)
    return p[:-1]
acts=[[],[]]
for b in re.split(r'^frame ',L,flags=re.M)[1:]:
    a=re.search(r'agent (\d)',b)
    if a: o=re.search(r'stdout: (.*)',b); acts[int(a.group(1))].append(o.group(1) if o else '')
spent=[0,0]; when={}; quiet=len(sys.argv)>2 and sys.argv[2]=='sum'; show=set() if quiet else show; phase=collections.defaultdict(lambda:collections.Counter()); goodhits=collections.Counter()
safe={reg[c] for c in town}
for t,(x,y) in enumerate(zip(*acts),1):
    new={}
    note=[]
    for p,s in ((0,x),(1,y)):
        paint=3
        for m in re.findall(r'PLACE_TRACKS (\d+) (\d+)',s):
            c=int(m[1])*W+int(m[0]); k=kind[c]+1
            if own[c]>=0 or reg[c] in ink or c in town or k>paint: continue
            paint-=k; spent[p]+=k; new[c]=2 if c in new else p
        h=re.search(r'DISRUPT (\d+)',s)
        if h: un[int(h.group(1))]+=1; note.append(f"{'me' if p==me else 'foe'} hits {h.group(1)}({un[int(h.group(1))]})")
    for c,p in new.items(): own[c]=p; when[c]=t
    for r in [r for r in un if un[r]>=4 and r not in ink]:
        ink.add(r); lost=[sum(own[c]==p and reg[c]==r for c in range(W*H)) for p in (me,1-me)]; note.append(f"INK {r} lost me {lost[0]} foe {lost[1]}")
        for c in range(W*H):
            if reg[c]==r: own[c]=-1
    inc=[0,0]; conn=[]; act=set(); share=[]
    for i,(c,w) in enumerate(T):
        for j in w:
            p=path(c,T[j][0])
            if p: k=collections.Counter(own[q] for q in p if q not in town); act|={q for q in p if q not in town}; inc[0]+=k[0]; inc[1]+=k[1]; conn.append(f"{i}>{j}:{k[me]}/{k[1-me]}/{k[2]}")
    score=[score[0]+inc[0],score[1]+inc[1]]
    tr=[sum(o==p for o in own) for p in (me,1-me)]
    q=phase[(t-1)//8]; q['turns']+=1; q['conn']+=len(conn)
    for n,p in (('me',me),('foe',1-me)):
        q[n+' board']+=sum(o==p for o in own); q[n+' active']+=sum(own[c]==p for c in act); q[n+' safe']+=sum(own[c]==p and reg[c] in safe for c in range(W*H)); q[n+' income']+=inc[p]; q[n+' new']+=sum(v==p for v in new.values()); q[n+' paint']+=sum(kind[c]+1 for c,v in new.items() if v==p)
    q['neutral']+=sum(v==2 for v in new.values())
    if not quiet: print(f"{t:3} score {score[me]}:{score[1-me]} income {inc[me]}:{inc[1-me]} on board {tr[0]}:{tr[1]} | {'; '.join(note)} | {' '.join(conn)}")
    if t in show:
        for r in range(H): print('   ',''.join(('T' if c in town else 'o' if own[c]==me else 'x' if own[c]==1-me else '=' if own[c]==2 else '#' if reg[c] in ink else '.~^'[kind[c]]) for c in range(r*W,r*W+W)))

if quiet:
    print(f"final {score[me]}:{score[1-me]}")
    for k,q in sorted(phase.items()):
        n=q['turns']; print(f"  turns {k*8+1:2}+ connections {q['conn']/n:4.1f} | "+' | '.join(f"{w} {q['me '+w]/n:.1f}:{q['foe '+w]/n:.1f}" for w in ('board','active','safe','income','new','paint'))+f" | neutral {q['neutral']/n:.1f}")
