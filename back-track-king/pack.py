#!/usr/bin/env python3
"""pack.py <weights.txt> <out.rs>: engine + network + player + weights in one file for CodinGame"""
import re, sys
def src(p):
    s = open(p).read()
    s = re.sub(r'(?m)^\s*//.*\n', '', s); s = re.sub(r'(?m)\s+// .*$', '', s)
    s = re.sub(r'#\[cfg\(target_arch = "aarch64"\)\]\nmod v8 \{.*?\n\}\n', '', s, flags=re.S)
    return re.sub(r'(?m)^[ ]+', '', s)
size, text = open(sys.argv[1]).read().split('\n')
code = '''#![allow(dead_code, unused)]
''' + src('src/engine.rs') + src('src/nn.rs') + src('src/player.rs') + src('src/letters.rs') + f'const SIZES: &str = "{size}";\nconst LETTERS: &str = "{text}";\n'
open(sys.argv[2], 'w').write(code); print(len(code), 'characters')
