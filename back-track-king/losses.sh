#!/bin/zsh
# losses.sh <W|L> <count>   downloads games of the current submission and compares key numbers
mkdir -p bin/lost; rm -f bin/lost/*.json
for g in $(awk -F'\t' -v k=$1 '$1==k{print $2}' bin/battles.tsv | head -$2); do curl -s -H "Authorization: Bearer $(cat ~/.config/codingame/token)" "https://www.codingame.com/api/v1/games/$g" > bin/lost/$g.json; done
python3 - <<'P'
import json,glob,re
for f in sorted(glob.glob('bin/lost/*.json')):
    t=open(f).read(); L=json.loads(t).get('log','') if t.startswith('{') else t
    if 'metadata' not in L: print(f, t[:200]); continue
    me=int(re.search(r'  (\d) mdarify',L).group(1))
    foe=re.search(r'  %d (.+?) \('%(1-me),L).group(1)
    sc=re.search(r'scores: 0=(-?\d+) 1=(-?\d+)',L).groups()
    m=dict(re.findall(r'(\w+)=([\d.]+)',L[L.rindex('metadata'):]))
    g=lambda k:(m.get(f'{k}_{me}','?')[:5]+':'+m.get(f'{k}_{1-me}','?')[:5])
    n=len(re.findall(r'^frame',L,re.M))
    use=[0,0]
    for b in re.split(r'^frame ',L,flags=re.M)[1:41]:
        a=re.search(r'agent (\d)',b)
        if a: use[int(a.group(1))]+=len(re.findall('PLACE_TRACKS',b))
    print(f"{foe:18} {sc[me]:>5}:{sc[1-me]:<5} turns {n//2:3} tracks {g('tracksPlaced')} own% {g('averageTrackOwnershipPercentagePerActiveConnection')} enemyInked {g('enemyTracksInkedOut')} zones {g('zonesInked')} first20 {use[me]}:{use[1-me]}", 'TIMEOUT' if 'timeout' in L.lower() else '')
P
