#!/bin/zsh
# cg.sh <file.rs> <opponent> [out]   one test game on CodinGame, prints the score and the slowest turns
API=https://www.codingame.com/api/v1/puzzles/summer-challenge-2026-back-track-king
cg() { curl -s -H "Authorization: Bearer $(cat ~/.config/codingame/token)" "$@"; }
O=${3:-/tmp/btk.json}
jq -n --rawfile code $1 --arg o "$2" '{language:"Rust", code:$code, opponents:[($o|tonumber? // $o)]}' | cg -X POST "$API/test-games?wait=30" -H 'Content-Type: application/json' --data-binary @- > $O
jq -r 'if .log then .log else . end' $O
