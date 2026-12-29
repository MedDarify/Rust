"""Teaches the network to play like the recorded games.  copy_bot.py <log> <out.pt> <steps> [start.pt]"""
import sys, time, torch, torch.nn.functional as F
from env import *; from net import *
log, out, steps = sys.argv[1], sys.argv[2], int(sys.argv[3])
dev = 'mps'; n = 512
env = Env(n, 7, 8, log); print('turns recorded', env.records(), flush=True)
net = Net().to(dev); print('weights', sum(p.numel() for p in net.parameters()), flush=True)
if len(sys.argv) > 4: net.load_state_dict(torch.load(sys.argv[4], map_location=dev))
top = 2e-3; opt = torch.optim.AdamW(net.parameters(), top, weight_decay=1e-4)
t0 = time.time(); see = []
for i in range(steps):
    for g in opt.param_groups: g['lr'] = top * min(1, (i + 1) / 200) * (1 - i / steps) + 1e-5
    env.look(); b = batch_of(env, dev); teacher = torch.from_numpy(env.teacher).to(dev).flatten(0, 1).long()
    env.step()
    loss, right, _ = decide(net, b, teacher=teacher)
    l = loss.sum(0).mean(); opt.zero_grad(); l.backward(); torch.nn.utils.clip_grad_norm_(net.parameters(), 1.0); opt.step()
    see.append(torch.cat([loss.mean(1), right]).detach())
    if (i + 1) % 200 == 0:
        m = torch.stack(see).mean(0).tolist(); see = []
        print(f'{i+1} {time.time()-t0:.0f}s  loss ' + ' '.join(f'{v:.3f}' for v in m[:4]) + '  right ' + ' '.join(f'{v:.3f}' for v in m[4:]), flush=True)
        torch.save(net.state_dict(), out)
