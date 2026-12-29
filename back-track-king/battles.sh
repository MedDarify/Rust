#!/bin/zsh
# battles.sh   results of the current submission by opponent
API=https://www.codingame.com/api/v1/puzzles/summer-challenge-2026-back-track-king
cg() { curl -s -H "Authorization: Bearer $(cat ~/.config/codingame/token)" "$@"; }
cg "$API/progress" | jq -c '{submission_id,percentage,score,rank,league,league_rank,league_total,boss:.league_boss.score}'
cg "$API/battles?limit=100" > bin/battles.json
jq -r '.battles[] | select(.done) | .my_position as $p | [(if $p==0 then "W" else "L" end), .game_id, (.players[]|select(.me|not)|.nickname)] | @tsv' bin/battles.json > bin/battles.tsv
awk -F'\t' '{n[$3]++; if($1=="W")w[$3]++; else l[$3]=l[$3]" "$2} END{for(k in n) printf "%-22s %d/%d  lost:%s\n",k,w[k],n[k],l[k]}' bin/battles.tsv | sort -t/ -k2 -rn | head -25
