"""The network: one look at the board (the trunk), then four small decisions: three cells and one region."""
import os, re
import torch, torch.nn as nn, torch.nn.functional as F
from env import PLANES, SCALARS, HERE
SCALE = [float(x) for x in re.search(r'SCALE.*= \[(.*?)\]', open(os.path.join(HERE, '../src/engine.rs')).read()).group(1).split(',')]
assert len(SCALE) == PLANES

class Net(nn.Module):
    def __init__(s, c=32, blocks=5):
        super().__init__()
        s.c, s.blocks = c, blocks
        s.register_buffer('scale', 1 / torch.tensor(SCALE).view(1, -1, 1, 1), persistent=False)
        conv = lambda a, b, d=1: nn.Conv2d(a, b, 3, padding=d, dilation=d)
        s.stem = conv(PLANES, c)
        s.a = nn.ModuleList(conv(c, c) for _ in range(blocks)); s.b = nn.ModuleList(conv(c, c) for _ in range(blocks))
        s.far_a = nn.ModuleList(conv(c, 8, d) for d in (4, 8)); s.far_b = nn.ModuleList(nn.Conv2d(8, c, 1) for _ in range(2))
        s.all = nn.ModuleList(nn.Linear(c, c) for _ in range(2))
        s.context = nn.Linear(c + SCALARS + 4, c)     # scalars + which decision + paint left
        s.film = nn.Linear(c + SCALARS, c)
        s.bias = nn.Linear(c, c)
        s.ready = conv(c, c); s.placed = nn.Conv2d(1, c, 5, padding=2)
        s.place_a = nn.Conv2d(c, 16, 1); s.place_b = nn.Conv2d(16, 1, 1)
        s.hit_a = nn.Conv2d(c, 16, 1); s.hit_b = nn.Conv2d(16, 1, 1)
        s.none = nn.Linear(c, 2)
        s.value_a = nn.Linear(2 * c + SCALARS, 64); s.value_b = nn.Linear(64, 1)
        for m in [*s.b, *s.far_b, *s.all, s.film, s.bias, s.place_b, s.hit_b, s.none, s.value_b]:
            nn.init.zeros_(m.bias); m.weight.data.mul_(0.1)

    def trunk(s, planes, scalars):
        """planes u8 [B, PLANES, 600]"""
        x = planes.view(-1, PLANES, 20, 30).float()
        on = x[:, :1].expand(-1, s.c, -1, -1).contiguous(); size = x[:, 0].sum((1, 2))[:, None]
        mean = lambda x: x.float().sum((2, 3)) / size
        x = F.relu(F.conv2d(x, s.stem.weight * s.scale, s.stem.bias, padding=1)) * on
        far = 0
        for i in range(s.blocks):
            y = s.b[i](F.relu(s.a[i](x)))
            if i in (1, 3): y = y + s.far_b[far](F.relu(s.far_a[far](x))) + s.all[far](mean(x))[:, :, None, None]; far += 1
            x = F.relu(x + y) * on
        m = mean(x)
        y = F.relu(x + s.ready(x)) * on     # shared by the four decisions
        return x, y * (1 + s.film(torch.cat([m, scalars], 1)))[:, :, None, None], on, m

    def value(s, x, y, on, mean, scalars):
        return s.value_b(F.relu(s.value_a(torch.cat([mean, x.amax((2, 3)), scalars], 1)))).squeeze(1)

    def head(s, x, y, on, mean, scalars, slot, left, placed):
        """slot 0, 1, 2 = a cell, 3 = a region. left = paint left [B], placed f32 [B, 600]. Gives the map [B, 600] and 'nothing' [B]."""
        w = torch.zeros(len(x), 4, device=x.device); w[:, 0] = left / 3
        if slot: w[:, slot] = 1
        ctx = F.relu(s.context(torch.cat([mean, scalars, w], 1)))
        y = y + s.bias(ctx)[:, :, None, None]
        if slot: y = y + s.placed(placed.view(-1, 1, 20, 30))
        y = F.relu(y)
        a, b = (s.hit_a, s.hit_b) if slot == 3 else (s.place_a, s.place_b)
        return b(F.relu(a(y))).flatten(1), s.none(ctx)[:, slot // 3]

def region_mean(m, region):
    """m [B, 600], region i64 [B, 600] (63 = outside) -> [B, 64]"""
    z = torch.zeros(len(m), 64, device=m.device, dtype=m.dtype)
    return z.scatter_add(1, region, m) / z.scatter_add(1, region, torch.ones_like(m)).clamp(min=1)

BAD = -1e9
def decide(net, batch, actions=None, best=False, teacher=None):
    """Plays the four decisions. With actions: their log probability. Gives actions i64 [B, 4], logp, entropy, value.
    With teacher (cells in any order, -1 = none): the cross entropy with it instead of logp."""
    planes, scalars, paint, region, hits = batch
    x, y, on, mean = net.trunk(planes, scalars)
    value = net.value(x, y, on, mean, scalars).float()
    B = len(planes); left = torch.full((B,), 3., device=x.device); placed = torch.zeros(B, 600, device=x.device)
    logp = torch.zeros(B, device=x.device); ent = torch.zeros(B, device=x.device); out = []
    going = torch.ones(B, dtype=torch.bool, device=x.device)
    paint = paint.float()
    if teacher is not None: loss, right = [], []
    for k in range(4):
        m, none = net.head(x, y, on, mean, scalars, k, left, placed)
        m, none = m.float(), none.float()
        if k < 3: ok = (paint > 0) & (paint <= left[:, None]) & (placed == 0) & going[:, None]
        else: m = region_mean(m, region); ok = hits > 0
        logits = torch.cat([m.masked_fill(~ok, BAD), none[:, None]], 1); last = logits.shape[1] - 1
        lp = F.log_softmax(logits, 1)
        if teacher is not None:
            if k < 3:
                want = torch.zeros(B, 601, device=x.device)
                t = teacher[:, :3]; want.scatter_add_(1, torch.where(t < 0, 600, t), (t >= 0).float())
                want[:, :600] *= (placed == 0) & ok
                n = want.sum(1, keepdim=True); want[:, 600] = (n[:, 0] == 0).float(); want = want / n.clamp(min=1)
                loss.append(-(want * lp).sum(1) * going - (n[:, 0].clamp(min=1).log()) * going)
                right.append((want.gather(1, lp.argmax(1, keepdim=True))[:, 0] > 0)[going].float().mean())
                a = torch.multinomial(want, 1)[:, 0]
            else:
                a = torch.where(teacher[:, 3] < 0, last, teacher[:, 3])
                loss.append(-lp.gather(1, a[:, None])[:, 0]); right.append((lp.argmax(1) == a).float().mean())
        elif actions is not None: a = torch.where(actions[:, k] < 0, last, actions[:, k])
        elif best: a = lp.argmax(1)
        else: a = (lp + -torch.log(-torch.log(torch.rand_like(lp).clamp(1e-20, 1 - 1e-7)))).argmax(1)
        logp = logp + lp.gather(1, a[:, None])[:, 0]
        ent = ent - (lp.exp() * lp.clamp(min=-50)).sum(1)
        out.append(torch.where(a == last, -1, a))
        if k < 3:
            real = a != last; i = torch.where(real, a, 0)[:, None]
            placed = placed.scatter_add(1, i, real.float()[:, None])
            left = left - paint.gather(1, i)[:, 0] * real
            going = going & real
    if teacher is not None: return torch.stack(loss), torch.stack(right), value
    return torch.stack(out, 1), logp, ent, value

def batch_of(env, dev):
    """The two views of every game, as tensors: [2n, ...]"""
    t = lambda a: torch.from_numpy(a).to(dev)
    two = lambda a: t(a).repeat_interleave(2, 0)
    return t(env.planes).flatten(0, 1), t(env.scalars).flatten(0, 1), two(env.paint), two(env.region).long(), two(env.hits)
