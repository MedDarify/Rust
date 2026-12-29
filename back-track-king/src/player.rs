
fn main() {
    let net = Net::new(&weights());
    let mut text = std::io::BufReader::new(std::io::stdin());
    let mut line = || { let mut s = String::new(); std::io::BufRead::read_line(&mut text, &mut s).ok(); if s.is_empty() { std::process::exit(0); } s };
    let me: usize = line().trim().parse().unwrap();
    let (w, h): (usize, usize) = (line().trim().parse().unwrap(), line().trim().parse().unwrap());
    let (mut region, mut kind) = (vec![], vec![]);
    for _ in 0..w * h { let s = line(); let mut v = s.split_whitespace(); region.push(v.next().unwrap().parse().unwrap()); kind.push(v.next().unwrap().parse().unwrap()); }
    let t: usize = line().trim().parse().unwrap();
    let towns: Vec<(usize, Vec<usize>)> = (0..t).map(|_| {
        let s = line(); let v: Vec<&str> = s.split_whitespace().collect();
        (v[2].parse::<usize>().unwrap() * w + v[1].parse::<usize>().unwrap(), v[3].split(',').filter_map(|x| x.parse().ok()).collect())
    }).collect();
    let b = Board::new(w, h, &region, &kind, &towns);
    let mut s = State::new();
    loop {
        let score = [line(), line()].map(|x| x.trim().parse::<i32>().unwrap());
        let clock = std::time::Instant::now();
        let before = s.clone();
        s.score = if me == 0 { score } else { [score[1], score[0]] };
        for &c in &b.cells {
            let l = line(); let mut v = l.split_whitespace();
            let o: i32 = v.next().unwrap().parse().unwrap();
            s.owner[c] = (o + 1) as u8;
            let r = b.region[c] as usize;
            s.unstable[r] = v.next().unwrap().parse().unwrap();
            if v.next().unwrap() == "1" { s.inked |= 1 << r; }
        }
        if s.turn > 0 {
            // What the other player did: new tracks that are not mine (a neutral cell was wanted by both), a hit that is not mine
            let foe = 1 - me;
            s.last[foe] = [0; 3];
            let new = b.cells.iter().filter(|&&c| before.owner[c] != s.owner[c] && s.owner[c] != 0 && s.owner[c] != me as u8 + 1);
            for (k, &c) in new.take(3).enumerate() { s.last[foe][k] = c; }
            s.last_hit[foe] = 63;
            for r in 0..b.regions { let mine = (s.last_hit[me] == r) as u8; if s.unstable[r] > before.unstable[r] + mine { s.last_hit[foe] = r; } }
            let f = s.flow(&b); s.income = [f.by[1], f.by[2]];
        }
        let m = choose(&net, &b, &s, me, clock);
        let mut out = String::new();
        for c in m.cells { if c != 0 { out += &format!("PLACE_TRACKS {} {};", c % W - 1, c / W - 1); } }
        if let Some(r) = m.hit { out += &format!("DISRUPT {r};"); }
        println!("{}", if out.is_empty() { "WAIT" } else { out.trim_end_matches(';') });
        s.last[me] = m.cells; s.last_hit[me] = m.hit.map_or(63, |r| r as usize);
        s.turn += 1;
    }
}

/// A choice and how much the network likes it (chances are kept as logarithms)
#[derive(Clone)]
struct Plan { m: Move, left: u8, placed: Vec<usize>, chance: f32, stopped: bool }

/// Logarithm of the chance of each legal choice, best first. Choice 0 (or 64 for regions) = nothing.
fn choices(b: &Board, s: &State, net: &Net, t: &Trunk, slot: usize, p: &Plan) -> Vec<(usize, f32)> {
    let (v, none) = net.head(b, t, slot, p.left, &p.placed);
    let mut o: Vec<(usize, f32)> = if slot == 3 { (0..b.regions).filter(|&r| s.hittable(b, r)).map(|r| (r, v[r])).collect() }
        else { b.cells.iter().filter(|&&c| s.free(b, c) && b.kind[c] <= p.left && !p.placed.contains(&c)).map(|&c| (c, v[c])).collect() };
    o.push((if slot == 3 { 64 } else { 0 }, none));
    let top = o.iter().map(|x| x.1).fold(f32::MIN, f32::max);
    let all = o.iter().map(|x| (x.1 - top).exp()).sum::<f32>().ln() + top;
    for x in &mut o { x.1 -= all; }
    o.sort_by(|x, y| y.1.total_cmp(&x.1));
    o
}
/// The `wide` most likely turns
fn plans(b: &Board, s: &State, net: &Net, t: &Trunk, wide: usize) -> Vec<Plan> {
    let mut open = vec![Plan { m: Move::default(), left: 3, placed: vec![], chance: 0., stopped: false }];
    for k in 0..4 {
        let mut next: Vec<Plan> = vec![];
        for p in &open {
            if k < 3 && (p.stopped || p.left == 0) { next.push(p.clone()); continue; }
            for &(c, v) in choices(b, s, net, t, k, p).iter().take(wide) {
                let mut q = p.clone(); q.chance += v;
                if k == 3 { q.m.hit = (c < 64).then_some(c as u8); } else if c == 0 { q.stopped = true; } else { q.m.cells[k] = c; q.placed.push(c); q.placed.sort(); q.left -= b.kind[c]; }
                // the same cells in another order are the same plan
                if let Some(o) = next.iter_mut().find(|o| o.placed == q.placed && o.m.hit == q.m.hit && (k == 3 || (o.stopped || o.left == 0) == (q.stopped || q.left == 0))) { o.chance = (o.chance.exp() + q.chance.exp()).ln(); } else { next.push(q); }
            }
        }
        next.sort_by(|x, y| y.chance.total_cmp(&x.chance)); next.truncate(wide);
        open = next;
    }
    open
}
fn setting(name: &str, v: f32) -> f32 { std::env::var(name).ok().and_then(|x| x.parse().ok()).unwrap_or(v) }

/// Worth of the end of a turn for `me`: this turn's income and what the network expects after it
fn worth(net: &Net, b: &Board, s: &State, me: usize, a: &[Move; 2]) -> f32 {
    let mut n = s.clone();
    let on = n.play(b, a);
    let sign = if me == 0 { 1. } else { -1. };
    let gain = sign * (n.income[0] - n.income[1]) as f32 / 400.;
    gain + if on { 0.997 * net.trunk(b, &Look::new(b, &n), me).value } else { sign * ((n.score[0] - n.score[1]) as f32).clamp(-1., 1.) }
}

fn choose(net: &Net, b: &Board, s: &State, me: usize, clock: std::time::Instant) -> Move {
    let look = Look::new(b, s);
    let t = net.trunk(b, &look, me);
    let limit = setting("MS", 40.) / 1000. * if s.turn == 0 { 10. } else { 1. };
    let wide = setting("WIDE", 8.) as usize;
    let mine = plans(b, s, net, &t, wide);
    let mut best = mine[0].m;
    let mut tried = 0;
    if wide > 1 {
        let foe = plans(b, s, net, &net.trunk(b, &look, 1 - me), 3);
        let trust = setting("TRUST", 0.02);
        let mut table = vec![0f32; mine.len()];
        let mut sum = 0f32;
        let mut slow = 0f32;
        'all: for f in foe.iter().take(setting("FOES", 4.) as usize) {
            let w = f.chance.exp();
            let mut row = vec![];
            for p in &mine {
                let now = clock.elapsed().as_secs_f32();
                if now + slow * 1.3 > limit { if sum > 0. { break 'all; } else { break; } }
                let mut a = [p.m; 2]; a[1 - me] = f.m;
                row.push(worth(net, b, s, me, &a)); tried += 1;
                slow = slow.max(clock.elapsed().as_secs_f32() - now);
            }
            if sum == 0. { table.truncate(row.len()); }
            for (t, r) in table.iter_mut().zip(&row) { *t += w * r; }
            sum += w;
        }
        if sum > 0. && !table.is_empty() {
            let k = (0..table.len()).max_by(|&x, &y| (table[x] / sum + trust * mine[x].chance).total_cmp(&(table[y] / sum + trust * mine[y].chance))).unwrap();
            best = mine[k].m;
        }
    }
    if std::env::var("SAY").is_ok() { eprintln!("turn {} value {:.4} {:?} {:?} tried {tried} {:.1} ms", s.turn, t.value, best.cells.iter().filter(|&&c| c != 0).map(|&c| Board::dot(c)).collect::<Vec<_>>(), best.hit, clock.elapsed().as_secs_f32() * 1000.); }
    best
}
