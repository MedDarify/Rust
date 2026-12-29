#!/bin/zsh
# versus.sh <file.rs> <games> <opponent>...   plays test games on CodinGame, one at a time, keeps the logs in bin/versus-<name>
F=$1; N=$2; shift 2; D=bin/versus-$(basename $F .rs); mkdir -p $D
for o in "$@"; do for i in $(seq $N); do ./cg.sh $F $o $D/last.json > $D/$o-$(date +%s).txt; sleep 2; done; done
python3 stats.py $D/*-*.txt
