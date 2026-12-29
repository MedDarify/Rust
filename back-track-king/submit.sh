#!/bin/zsh
# submit.sh <file.rs>
API=https://www.codingame.com/api/v1/puzzles/summer-challenge-2026-back-track-king
jq -n --rawfile code $1 '{language:"Rust", code:$code}' | curl -s -X POST -H "Authorization: Bearer $(cat ~/.config/codingame/token)" -H 'Content-Type: application/json' --data-binary @- "$API/submissions"
