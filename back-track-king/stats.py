# stats.py <log>...   key numbers of games: score, tracks, paint spent, ownership, hits per region
import re,sys,collections
for f in sys.argv[1:]:
    L=open(f).read()
    m=re.search(r'  (\d) mdarify \(me',L); me=int(m.group(1))
    foe=re.search(r'  %d (.+?) \('%(1-me),L).group(1)
    sc=re.search(r'scores: 0=(-?\d+) 1=(-?\d+)',L).groups()
    md=dict(re.findall(r'(\w+)=([\d.]+)',L[L.rindex('metadata'):]))
    g=lambda k:(md.get(f'{k}_{me}','?')[:5]+':'+md.get(f'{k}_{1-me}','?')[:5])
    use=[[],[]]; hits=[[],[]]
    for b in re.split(r'^frame ',L,flags=re.M)[1:]:
        a=re.search(r'agent (\d)',b)
        if not a: continue
        p=int(a.group(1)); use[p].append(re.findall(r'PLACE_TRACKS (\d+ \d+)',b)); h=re.search(r'DISRUPT (\d+)',b); hits[p].append(h and h.group(1))
    n=len(use[me]); same=sum(len(set(x)&set(y)) for x,y in zip(*use))
    early=[sum(map(len,use[p][:20])) for p in (me,1-me)]
    print(f"{foe:16} {sc[me]:>5}:{sc[1-me]:<5} turns {n:3} tracks {g('tracksPlaced')} mount {g('tracksPlacedOnMountains')} river {g('tracksPlacedOnRiver')} own {g('averageTrackOwnershipPercentagePerActiveConnection')} inked {g('enemyTracksInkedOut')} ownInked {g('ownTracksInkedOut')} zones {g('zonesInked')} first20 {early[0]}:{early[1]} same {same}")
