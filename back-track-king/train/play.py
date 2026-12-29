"""The network improves by playing against itself and its older versions (PPO).
play.py <name> <start.pt> <minutes> [setting=value ...]   writes train/runs/<name>/"""
import copy, glob, json, os, random, sys, time
import torch, torch.nn.functional as F
from env import *; from net import *

def versus(a, b, games=512, seed=999, best=True, dev='mps'):
    """Share of games won by a (each map with one seat order, half of the games on each seat)"""
    env = Env(games, seed, 8); score = torch.zeros(games); open_ = torch.ones(games, dtype=torch.bool); half = games // 2
    mine = torch.zeros(2 * games, dtype=torch.bool, device=dev); mine[0:2 * half:2] = True; mine[2 * half + 1::2] = True
    ia, ib = mine.nonzero()[:, 0], (~mine).nonzero()[:, 0]
    with torch.no_grad():
        while open_.any():
            env.look(); x = batch_of(env, dev); act = torch.zeros(2 * games, 4, dtype=torch.long, device=dev)
            for net, i in ((a, ia), (b, ib)): act[i] = decide(net, [v[i] for v in x], best=best)[0]
            env.step(act.view(games, 2, 4).to(torch.int16).cpu().numpy())
            end = torch.from_numpy(env.done > 0) & open_
            res = torch.from_numpy(env.result.copy()); res[half:] *= -1
            score[end] = (res[end].sign() + 1) / 2; open_ &= ~end
    return score.mean().item()

if __name__ == '__main__':
    name, start, minutes = sys.argv[1], sys.argv[2], float(sys.argv[3])
    S = dict(games=1024, turns=16, epochs=2, parts=8, lr=2.5e-4, clip=0.2, ent=0.003, gamma=0.997, lam=0.95, shape=1 / 400, pool=0.25, warm=8, avg=0.98, check=20, seed=1, vlr=1e-3, kl=0.03)
    for a in sys.argv[4:]: k, v = a.split('='); S[k] = type(S[k])(float(v))
    dev = 'mps'; run = os.path.join(HERE, 'runs', name); os.makedirs(run, exist_ok=True)
    log = open(run + '/log.txt', 'a')
    def say(*a): s = ' '.join(str(x) for x in a); print(s, flush=True); log.write(s + '\n'); log.flush()
    say('settings', json.dumps(S))
    n, T = S['games'], S['turns']
    net = Net().to(dev); net.load_state_dict(torch.load(start, map_location=dev))
    base = copy.deepcopy(net).eval(); avg = copy.deepcopy(net).eval()
    pool = [copy.deepcopy(net).eval()]
    for f in sorted(glob.glob(os.environ['OLD']))[-10:] if 'OLD' in os.environ else []:     # older versions to play against from the start
        q = copy.deepcopy(net).eval(); q.load_state_dict(torch.load(f, map_location=dev)); pool.append(q)
    heads = [p for k, p in net.named_parameters() if k.startswith('value')]; rest = [p for k, p in net.named_parameters() if not k.startswith('value')]
    opt = torch.optim.Adam([{'params': rest, 'lr': S['lr']}, {'params': heads, 'lr': S['vlr']}], eps=1e-5)
    env = Env(n, S['seed'] * 1000 + int(time.time()) % 1000, 10)
    old = int(n * S['pool'])                           # the last games are against older versions
    mine = torch.ones(2 * n, dtype=torch.bool, device=dev)
    for g in range(n - old, n): mine[2 * g + g % 2] = False
    ime, ifoe = mine.nonzero()[:, 0], (~mine).nonzero()[:, 0]; M = len(ime)
    sign = torch.ones(2 * n, device=dev); sign[1::2] = -1
    t0 = time.time(); it = 0; won = games = turns = 0
    env.look(); x = batch_of(env, dev)
    while time.time() - t0 < minutes * 60:
        it += 1; foe = random.choice(pool); keep = []
        ts = time.time()
        with torch.no_grad():
            for t in range(T):
                mx = [v[ime] for v in x]
                a, lp, _, v = decide(net, mx)
                act = torch.zeros(2 * n, 4, dtype=torch.long, device=dev); act[ime] = a
                if len(ifoe): act[ifoe] = decide(foe, [q[ifoe] for q in x])[0]
                env.step(act.view(n, 2, 4).to(torch.int16).cpu().numpy())
                two = lambda a: torch.from_numpy(a.copy()).to(dev).repeat_interleave(2)
                done = two(env.done)[ime]
                r = (two(env.gap) * S['shape'] + torch.sign(two(env.result)) * two(env.done)) * sign
                k = env.done > 0; games += int(k.sum()); turns += int(env.turns[k].sum())
                if old: e = np.arange(n) >= n - old; res = np.sign(env.result) * np.where(np.arange(n) % 2 == 0, -1, 1); won += float(((res + 1) / 2)[k & e].sum()); S['_n'] = S.get('_n', 0) + int((k & e).sum())
                keep.append((mx, a, lp, v, r[ime], done))
                env.look(); x = batch_of(env, dev)
            last = decide(net, [v[ime] for v in x])[3]
            adv = []; g = torch.zeros(M, device=dev); nv = last
            for mx, a, lp, v, r, d in reversed(keep):
                g = r + S['gamma'] * nv * (1 - d) - v + S['gamma'] * S['lam'] * (1 - d) * g; adv.append(g); nv = v
            adv = torch.cat(adv[::-1])
        X = [torch.cat([k[0][j] for k in keep]) for j in range(5)]; A = torch.cat([k[1] for k in keep]); LP = torch.cat([k[2] for k in keep]); V = torch.cat([k[3] for k in keep]); keep = None
        R = adv + V; adv = (adv - adv.mean()) / (adv.std() + 1e-6)
        tr = time.time(); info = []; stop = False
        left = 1 - (time.time() - t0) / (minutes * 60)
        opt.param_groups[0]['lr'] = S['lr'] * max(left, 0.1)
        for ep in range(S['epochs']):
            order = torch.randperm(len(A), device=dev)
            for part in order.chunk(S['parts']):
                _, lp, ent, v = decide(net, [q[part] for q in X], A[part])
                ratio = (lp - LP[part]).clamp(-10, 10).exp(); ad = adv[part]
                pi = -torch.min(ratio * ad, ratio.clamp(1 - S['clip'], 1 + S['clip']) * ad).mean()
                vl = (v - R[part]).pow(2).mean()
                loss = (0 if it <= S['warm'] else 1) * (pi - S['ent'] * ent.mean()) + 0.5 * vl
                opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(net.parameters(), 0.5)
                if it <= S['warm']:
                    for p in rest: p.grad = None
                opt.step()
                info.append(torch.stack([vl, ent.mean(), ((ratio - 1) - (lp - LP[part])).mean(), ((ratio - 1).abs() > S['clip']).float().mean()]).detach())
            if torch.stack(info[-S['parts']:])[:, 2].mean() > S['kl']: break
        with torch.no_grad():
            for p, q in zip(avg.parameters(), net.parameters()): p.lerp_(q, 1 - S['avg'] if it > S['warm'] else 1)
        if it % 5 == 0:
            m = torch.stack(info).mean(0).tolist(); ev = 1 - m[0] / R.var().item()
            say(f"{it} {(time.time()-t0)/60:.1f}min play {tr-ts:.1f}s learn {time.time()-tr:.1f}s value explained {ev:.2f} entropy {m[1]:.2f} kl {m[2]:.4f} clipped {m[3]:.2f} turns {turns/max(games,1):.0f} against old {won/max(S.get('_n',0),1):.3f} ({len(pool)})")
            won = games = turns = 0; S['_n'] = 0
        if it % S['check'] == 0:
            torch.save(avg.state_dict(), f'{run}/{it:05d}.pt'); torch.save(net.state_dict(), run + '/last.pt')
            say(f'   CHECK {it}: against the start {versus(avg, base):.3f}   against the previous {versus(avg, pool[-1], seed=it):.3f}')
            pool.append(copy.deepcopy(avg)); pool = pool[:1] + pool[-12:] if len(pool) > 13 else pool
    torch.save(avg.state_dict(), run + '/final.pt'); torch.save(net.state_dict(), run + '/last.pt'); say('finished')
