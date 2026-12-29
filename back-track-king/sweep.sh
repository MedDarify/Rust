#!/bin/zsh
# sweep.sh <bot> <opponent> <games> <seed> <base settings> <setting>...
A=$1; O=$2; N=$3; S=$4; B=$5; shift 5
for v in "$@"; do printf "%-34s" "$v"; THREADS=10 ./target/release/arena "env V=$B,$v $A" "$O" $N $S; done
