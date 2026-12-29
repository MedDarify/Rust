"""same.py <net.pt> <log> <stderr of nnbot>: the Rust bot must play and value like Python (games of nnbot SAY=1, one thread)"""
import re, sys; from env import *; from net import *
net = Net(); net.load_state_dict(torch.load(sys.argv[1], map_location='cpu'))
said = [(int(a), float(b), sorted(map(int, re.findall(r'\d+', c))), int(re.search(r'\d+', d).group()) if 'Some' in d else -1) for a, b, c, d in re.findall(r'turn (\d+) value (\S+) \[(.*?)\] (.*)', open(sys.argv[3]).read())]
lines = open(sys.argv[2]).read().splitlines(); at = 0; bad = 0; worst = 0; n = 0
import tempfile, os
for g, l in enumerate(lines):
    f = tempfile.NamedTemporaryFile('w', delete=False); f.write(l); f.close()
    e = Env(1, 1, 1, f.name); os.unlink(f.name)
    while e.done[0] == 0: e.step()          # goes to the start of the game
    e.done[0] = 0; seat = g % 2
    while e.done[0] == 0:
        e.look()
        with torch.no_grad(): a, _, _, v = decide(net, batch_of(e, 'cpu'), best=True)
        t, val, cells, hit = said[at]; at += 1; n += 1
        mine = sorted(c for c in a[seat, :3].tolist() if c >= 0)
        worst = max(worst, abs(v[seat].item() - val)); bad += mine != cells or a[seat, 3].item() != hit
        e.step()
print(n, 'turns,', bad, 'different moves, biggest difference in value', round(worst, 4))
