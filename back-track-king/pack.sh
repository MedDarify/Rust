#!/bin/zsh
# pack.sh <net.pt> <name>: bin/<name>.rs (for CodinGame) and bin/<name> (the same program for this computer)
set -e; cd ${0:h}
train/.venv/bin/python train/export.py $1 bin/$2.txt text; python3 pack.py bin/$2.txt bin/$2.rs
python3 - $2 <<'P'
import sys, re
# the program for this computer keeps its own vector instructions
s = open(f'bin/{sys.argv[1]}.rs').read(); n = open('src/nn.rs').read()
m = re.search(r'#\[cfg\(target_arch = "aarch64"\)\]\nmod v8 \{.*?\n\}\n', n, re.S).group()
open(f'bin/{sys.argv[1]}-local.rs', 'w').write(s + m)
P
rustc --edition 2021 -C opt-level=3 -o bin/$2 bin/$2-local.rs
