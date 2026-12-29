# hits.py <log>...   how good the disruption of both players is
import re,sys,collections
tot=collections.defaultdict(collections.Counter)
for f in sys.argv[1:]:
    L=open(f).read(); me=int(re.search(r'  (\d) mdarify \(me',L).group(1))
    dim,reg,kind,towns=re.search(r'MAP (.*)',L).group(1).split('|'); W,H=map(int,dim.split()); reg=list(map(int,reg.split(','))); kind=list(map(int,kind))
    T=[(int(a),[int(x) for x in b.split(',') if x]) for a,b in (t.split(':') for t in towns.split(';'))]
    own=[-1]*(W*H); town={t[0] for t in T}; un=collections.Counter(); ink=set(); by=collections.defaultdict(lambda:[0,0])
    def near(c):
        if c>=W: yield c-W
        if c%W<W-1: yield c+1
        if c<W*(H-1): yield c+W
        if c%W: yield c-1
    def income():
        inc=[0,0,0]; act=set(); rs=collections.Counter()
        for a,w in T:
            for j in w:
                b=T[j][0]; d={b:0}; q=[b]
                for c in q:
                    for n in near(c):
                        if n not in d and (n in town or own[n]>=0): d[n]=d[c]+1; q.append(n)
                if a in d:
                    c=a; s=set()
                    while c!=b:
                        c=next(n for n in near(c) if d.get(n)==d[c]-1)
                        if c not in town: inc[own[c]]+=1; act.add(c); s.add(reg[c])
                    for r in s: rs[r]+=1
        return inc,act,rs
    acts=[[],[]]
    for b in re.split(r'^frame ',L,flags=re.M)[1:]:
        a=re.search(r'agent (\d)',b)
        if a: o=re.search(r'stdout: (.*)',b); acts[int(a.group(1))].append(o.group(1) if o else '')
    first={}
    for t,(x,y) in enumerate(zip(*acts),1):
        new={}
        inc,act,rs=income()
        for p,s in ((0,x),(1,y)):
            paint=3; who='me' if p==me else 'foe'
            for m in re.findall(r'PLACE_TRACKS (\d+) (\d+)',s):
                c=int(m[1])*W+int(m[0]); k=kind[c]+1
                if own[c]>=0 or reg[c] in ink or c in town or k>paint: continue
                paint-=k; new[c]=2 if c in new else p
            h=re.search(r'DISRUPT (\d+)',s)
            if h:
                r=int(h.group(1)); un[r]+=1; by[r][p]+=1; tot[who]['hits']+=1
                tot[who]['hits on a running route']+=r in rs
                mine=sum(own[c]==p for c in range(W*H) if reg[c]==r); theirs=sum(own[c]==1-p for c in range(W*H) if reg[c]==r)
                tot[who]['their tracks there']+=theirs; tot[who]['own tracks there']+=mine
                tot[who]['hits on empty region']+=(mine+theirs==0)
                if t<=12: tot[who]['hits by turn 12']+=1; tot[who]['early on empty']+=(mine+theirs==0)
        for c,p in new.items(): own[c]=p
        dead=[r for r in un if un[r]>=4 and r not in ink]
        if dead:
            before=income()[0]
            for r in dead:
                ink.add(r)
                for c in range(W*H):
                    if reg[c]==r: own[c]=-1
            after=income()[0]
            for r in dead:
                for p in (0,1):
                    if by[r][p]>=3: w='me' if p==me else 'foe'; tot[w]['kills alone']+=1; tot[w]['income won by kills']+=((before[1-p]-after[1-p])-(before[p]-after[p]))/len(dead)
                    elif by[r][p]: w='me' if p==me else 'foe'; tot[w]['kills shared']+=1
    for r in by:
        if r not in ink:
            for p in (0,1): tot['me' if p==me else 'foe']['hits wasted at the end']+=by[r][p]
for k in tot['me']|tot['foe']: print(f"{k:28} me {tot['me'][k]:7.1f}   boss {tot['foe'][k]:7.1f}")
