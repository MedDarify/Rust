"""export.py <net.pt> <out.bin>  the weights as f32, in the order src/nn.rs reads them.
export.py <net.pt> <out.txt> text  the same in 7 bits each, two weights in one letter, for the CodinGame file."""
import sys, torch, numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from net import *
def ordered(net):
    out = []
    def add(*ms):
        for m in ms:
            for x in (m if isinstance(m, nn.ModuleList) else [m]): out.extend([x.weight, x.bias])
    add(net.stem, net.a, net.b, net.far_a, net.far_b, net.all, net.context, net.film, net.bias, net.ready, net.placed, net.place_a, net.place_b, net.hit_a, net.hit_b, net.none, net.value_a, net.value_b)
    return [t.detach().cpu().float().numpy() for t in out]
if __name__ == '__main__':
    net = Net(); net.load_state_dict(torch.load(sys.argv[1], map_location='cpu')); w = ordered(net)
    if len(sys.argv) > 3:
        # each group (one output of a layer) has its own size
        letters, sizes = [], []
        for t in w:
            for row in t.reshape(t.shape[0], -1) if t.ndim > 1 else [t]:
                top = max(abs(row).max(), 1e-6); best = min((((np.clip(np.round(row / (top * f) * 63), -63, 63) * top * f / 63 - row) ** 2).sum(), top * f) for f in (1, .95, .9, .85, .8, .7, .6))[1]
                sizes.append(best); letters.extend((np.clip(np.round(row / best * 63), -63, 63) + 64).astype(int))
        if len(letters) % 2: letters.append(64)
        text = ''.join(chr(0x4E00 + a * 128 + b) for a, b in zip(letters[::2], letters[1::2]))
        size = ''.join(chr(0x4E00 + int(round((np.log2(s) + 20) * 400))) for s in sizes)
        assert max(map(ord, text + size)) < 0xA000
        open(sys.argv[2], 'w').write(size + '\n' + text); print(len(size), len(text), 'letters')
    else: np.concatenate([t.ravel() for t in w]).astype('<f4').tofile(sys.argv[2]); print(sum(t.size for t in w), 'weights')
