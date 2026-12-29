use std::io::{self, BufRead, Write};
use std::time::Instant;

const MAX: usize = 32 * 22; // the map with a border of one cell
const TURNS: i32 = 100;
const BLOCKED: i32 = 1 << 28;
const NONE: i8 = -1;

// A number that can be changed from outside while tuning on my computer: V="NAME=1.5,OTHER=2"
fn tune(name: &str, value: f64) -> f64 {
    None::<String>.and_then(|v| v.split(',').find_map(|p| p.split_once('=').filter(|p| p.0 == name).and_then(|p| p.1.parse().ok()))).unwrap_or(value)
}
macro_rules! params { ($($n:ident = $v:expr),* $(,)?) => {
    #[allow(non_snake_case)] #[derive(Clone)] struct Params { $($n: f64),* }
    impl Params { fn new() -> Params { Params { $($n: tune(stringify!($n), $v)),* } } }
} }
params! {
    FIRST_MS = 300.0, TURN_MS = 36.0,
    FRAGILE = 3.0, PLAN_HORIZON = 20.0, FOE_DEPTH = 3.0, CONTESTED = 12.0, SAFE = 1.0,
    LEAD_BONUS = 0.5, JITTER = 0.03, FOE_MIX = 0.6, FOE_POTENTIAL = 0.15, DISRUPT_HORIZON = 20.0,
    IDLE = 0.7, REGION_RISK = 0.1, INSTABILITY_RISK = 0.25,
    DEPTH = 20.0, MY_PLANS = 12.0, FOE_PLANS = 8.0, HITS = 6.0, LOOK = 6.0, TAIL = 2.0, SIM_MS = 21.0, HIT_MS = 10.0, FADE = 0.78, NOISE = 1.0, HIT_NOISE = 1.0, POT = 0.15, PRIOR = 0.0, ROUND = 4.0, MAX_SIMS = 6000.0, AROUND = 0.0, EXTRA = 10.0, COSTLY = -10.0, STEEP = 1.3, STATS = 0.0,
}

struct Style { ground: [i32; 3], own: i32, foe: i32, safe: bool }
const fn style(a: i32, b: i32, c: i32, own: i32, foe: i32, safe: bool) -> Style { Style { ground: [a, b, c], own, foe, safe } }
const STYLES: [Style; 10] = [
    style(10, 20, 30, 1, 1, false), style(10, 14, 18, 8, 8, false), style(10, 20, 30, 1, 9, false), style(10, 16, 24, 4, 14, false), style(10, 26, 34, 3, 3, false),
    style(10, 20, 30, 1, 1, true), style(10, 14, 18, 8, 8, true), style(10, 20, 30, 1, 9, true), style(10, 16, 24, 4, 14, true), style(10, 26, 34, 3, 3, true),
];

#[derive(Clone)]
struct Board { owner: [i8; MAX], inked: [bool; MAX] }
impl Board {
    fn mirrored(&self) -> Board {
        let mut b = self.clone();
        for o in b.owner.iter_mut() { if *o == 0 || *o == 1 { *o = 1 - *o; } }
        b
    }
    fn place(&mut self, cells: &[u16], who: i8) { for &c in cells { let o = &mut self.owner[c as usize]; if *o < 0 { *o = who; } } }
}

#[derive(Clone, Default)]
struct Plan { cells: Vec<u16>, regions: Vec<u16>, paint: i32, turns: i32, value: f64, rate: f64 }

struct Town { cell: usize, wants: Vec<usize> }

struct Game {
    p: Params, me: i32, w: usize, h: usize, region: Vec<usize>, kind: Vec<u8>, town: Vec<bool>, cells: Vec<usize>, dir: [isize; 4],
    region_cells: Vec<Vec<usize>>, has_town: Vec<bool>, safe_mask: u64, worth: [i32; 4], keys: Vec<u64>, memory: Vec<std::cell::Cell<(u64, i32)>>, flows: std::cell::RefCell<Vec<(u64, Flow)>>, bit: Vec<u64>, unstable: Vec<i32>, towns: Vec<Town>, asked: Vec<Vec<usize>>,
    turn: i32, lead: i32, start: Instant, board: Board, contested: Vec<bool>,
}

struct Input<R> { from: R, buf: String }
impl<R: BufRead> Input<R> {
    fn line(&mut self) -> Option<&str> { self.buf.clear(); if self.from.read_line(&mut self.buf).ok()? == 0 { None } else { Some(self.buf.trim()) } }
    fn num(&mut self) -> Option<i32> { self.line()?.parse().ok() }
}

fn discounted(turns: i32, horizon: f64) -> f64 { if turns <= 0 { 0.0 } else { horizon * (1.0 - (-turns as f64 / horizon).exp()) } }

/// A position inside a simulation.
#[derive(Clone)]
struct Sim { hash: u64, owner: [i8; MAX], inked: u64, unstable: [u8; 64], idle: [i32; 64] }
/// Income of a position, and for every region the balance of the connections that go through it.
#[derive(Clone)]
struct Flow { income: i32, through: [i16; 64] }
/// A plan prepared for simulations: cells in building order.
struct Quick { cells: Vec<u16>, regions: u64, rate: f64 }
struct Rng(u32);
impl Rng { fn unit(&mut self) -> f64 { self.0 ^= self.0 << 13; self.0 ^= self.0 >> 17; self.0 ^= self.0 << 5; (self.0 >> 8) as f64 / (1 << 24) as f64 } }

const WALL: i16 = 30000;
impl Game {
    /// Calls `each` with the balance and the regions of every connection that works.
    #[inline(always)]
    fn connections(&self, owner: &[i8; MAX], mut each: impl FnMut(i32, u64)) {
        let mut open = [WALL; MAX];
        for i in 0..MAX { if owner[i] >= 0 { open[i] = -1; } }
        for t in &self.towns { open[t.cell] = -1; }
        let mut queue = [0u16; MAX];
        // SAFETY: cells are always inside the bordered map, and the border is never walkable.
        unsafe {
            // Which towns are joined at all: one flood over all tracks, so hopeless searches are skipped.
            let mut group = [0u8; MAX];
            let mut seen = open;
            for (i, t) in self.towns.iter().enumerate() {
                if seen[t.cell] != -1 { continue; }
                let (mut head, mut tail) = (0, 1);
                queue[0] = t.cell as u16; seen[t.cell] = 0; group[t.cell] = i as u8 + 1;
                while head < tail {
                    let c = *queue.get_unchecked(head) as usize; head += 1;
                    for k in 0..4 {
                        let n = (c as isize + self.dir[k]) as usize;
                        if *seen.get_unchecked(n) == -1 { *seen.get_unchecked_mut(n) = 0; *queue.get_unchecked_mut(tail) = n as u16; tail += 1; if *self.town.get_unchecked(n) { group[n] = i as u8 + 1; } }
                    }
                }
            }
            for (t, askers) in self.asked.iter().enumerate() {
                let mine = group[self.towns[t].cell];
                let mut missing = askers.iter().filter(|&&a| group[a] == mine).count();
                if missing == 0 { continue; }
                let mut dist = open;
                let (mut head, mut tail) = (0, 1);
                let goal = self.towns[t].cell;
                queue[0] = goal as u16;
                dist[goal] = 0;
                while head < tail && missing > 0 {
                    let c = *queue.get_unchecked(head) as usize; head += 1;
                    let d = *dist.get_unchecked(c) + 1;
                    for k in 0..4 {
                        let n = (c as isize + self.dir[k]) as usize;
                        let x = dist.get_unchecked_mut(n);
                        if *x == -1 { *x = d; *queue.get_unchecked_mut(tail) = n as u16; tail += 1; if *self.town.get_unchecked(n) && askers.contains(&n) { missing -= 1; } }
                    }
                }
                for &a in askers {
                    let (mut c, mut sum, mut mask) = (a, 0, 0u64);
                    let mut d = dist[c];
                    if d < 0 { continue; }
                    while d > 0 {
                        d -= 1;
                        let mut k = 0;
                        while k < 3 && *dist.get_unchecked((c as isize + self.dir[k]) as usize) != d { k += 1; }
                        c = (c as isize + self.dir[k]) as usize;
                        sum += *self.worth.get_unchecked((*owner.get_unchecked(c) + 1) as usize & 3);
                        mask |= *self.bit.get_unchecked(c);
                    }
                    each(sum, mask);
                }
            }
        }
    }
    #[inline] fn key(&self, c: usize, owner: i8) -> u64 { if owner < 0 { 0 } else { self.keys[c * 3 + owner as usize] } }
    /// Income with a memory of the boards that were seen before.
    fn income_known(&self, owner: &[i8; MAX], hash: u64) -> i32 {
        let slot = &self.memory[(hash >> 47) as usize];
        let (h, v) = slot.get();
        if h == hash { return v; }
        let v = self.income_of(owner);
        slot.set((hash, v));
        v
    }
    fn income_of(&self, owner: &[i8; MAX]) -> i32 { let mut total = 0; self.connections(owner, |s, _| total += s); total }
    fn flow_known(&self, s: &Sim) -> Flow {
        let mut table = self.flows.borrow_mut();
        let slot = &mut table[(s.hash >> 51) as usize];
        if slot.0 != s.hash { *slot = (s.hash, self.flow(&s.owner)); }
        slot.1.clone()
    }
    fn flow(&self, owner: &[i8; MAX]) -> Flow {
        let mut f = Flow { income: 0, through: [0; 64] };
        self.connections(owner, |sum, mut mask| {
            f.income += sum;
            while mask != 0 { let r = mask.trailing_zeros() as usize; mask &= mask - 1; f.through[r] += sum as i16; }
        });
        f
    }

    fn quick(&self, plans: &[Plan]) -> Vec<Quick> {
        plans.iter().filter(|p| p.rate > 0.0).map(|p| {
            let mut cells = p.cells.clone();
            cells.sort_by_key(|&c| { let r = self.region[c as usize]; -(self.p.COSTLY as i32) * self.kind[c as usize] as i32 + if self.has_town[r] { 0 } else { 1 + self.unstable[r] } });
            Quick { cells, regions: p.regions.iter().fold(0, |m, &r| m | 1 << r), rate: p.rate }
        }).collect()
    }

    fn sim(&self) -> Sim {
        let mut s = Sim { hash: 0, owner: self.board.owner, inked: 0, unstable: [0; 64], idle: [0; 64] };
        for r in 0..self.region_cells.len() {
            s.unstable[r] = self.unstable[r] as u8;
            if self.board.inked[self.region_cells[r][0]] { s.inked |= 1 << r; }
            for &c in &self.region_cells[r] { s.hash ^= self.key(c, s.owner[c]); }
            for &c in &self.region_cells[r] { match s.owner[c] { 0 => s.idle[r] += self.kind[c] as i32 + 1, 1 => s.idle[r] -= self.kind[c] as i32 + 1, _ => {} } }
        }
        s
    }

    /// The next plan of a player in a simulation: best real gain per paint of the first few that still work.
    fn pick(&self, s: &Sim, plans: &[Quick], order: &[u16], who: i8, now: i32, rng: &mut Rng) -> Option<usize> {
        let mut best = (0.0, None);
        let mut seen = 0;
        for &i in order {
            let i = i as usize; let p = &plans[i];
            if p.regions & s.inked != 0 { continue; }
            let mut after = s.owner;
            let mut paint = 0;
            let mut hash = s.hash;
            for &c in &p.cells { let c = c as usize; if after[c] < 0 { after[c] = who; hash ^= self.key(c, who); paint += self.kind[c] as i32 + 1; } }
            if paint == 0 { continue; }
            let gain = (self.income_known(&after, hash) - now) * if who == 0 { 1 } else { -1 };
            let rate = gain as f64 / paint as f64 * (1.0 + self.p.NOISE * rng.unit());
            if rate > best.0 { best = (rate, Some(i)); }
            seen += 1;
            if seen >= self.p.LOOK as usize { break; }
        }
        best.1
    }

    fn target(&self, s: &Sim, f: &Flow, who: i32, other: Option<&Quick>, rng: &mut Rng) -> Option<usize> {
        let sign = if who == 0 { -1 } else { 1 };
        let mut best = (0.0, None);
        for r in 0..self.region_cells.len() {
            if (s.inked | self.safe_mask) >> r & 1 == 1 { continue; }
            let v = (sign * f.through[r] as i32) as f64 + self.p.IDLE * (sign * s.idle[r]) as f64;
            let v = v + other.map_or(0.0, |p| if p.regions >> r & 1 == 1 { self.p.POT * p.rate } else { 0.0 });
            let v = v / (4 - s.unstable[r].min(3)) as f64;
            if v <= 0.0 { continue; }
            let v = v * (1.0 + self.p.HIT_NOISE * rng.unit());
            if v > best.0 { best = (v, Some(r)); }
        }
        best.1
    }

    /// Plays the next turns quickly for both players and returns the difference of points.
    fn simulate(&self, start: &Sim, flow: &Flow, plans: [&[Quick]; 2], order: [&[u16]; 2], first: [Option<usize>; 2], hit: Option<usize>, turns: i32, seed: u32) -> f64 {
        let mut rng = Rng(seed.wrapping_mul(2654435769) | 1);
        let mut s = start.clone();
        let mut f = flow.clone();
        let mut plan = first;
        let mut hit = hit;
        let mut score = 0.0;
        let mut weight = 1.0;
        for _ in 0..turns {
            let mut fresh: [u16; 8] = [0; 8];
            let mut n = 0;
            let mut changed = false;
            for who in 0..2 {
                let mut paint = 3;
                let begin = n;
                for _ in 0..2 {
                    if plan[who].map_or(false, |i| plans[who][i].regions & s.inked != 0) { plan[who] = None; }
                    if plan[who].is_none() { plan[who] = self.pick(&s, plans[who], order[who], who as i8, f.income, &mut rng); }
                    let Some(i) = plan[who] else { break };
                    let mut open = false;
                    for &c in &plans[who][i].cells {
                        let c16 = c; let c = c as usize;
                        if s.owner[c] >= 0 && !fresh[..begin].contains(&c16) { continue; }
                        if fresh[begin..n].contains(&c16) { continue; }
                        let cost = self.kind[c] as i32 + 1;
                        if cost > paint { open = true; if paint == 0 { break; } continue; }
                        paint -= cost;
                        let r = self.region[c];
                        let old = s.owner[c];
                        if old >= 0 { s.owner[c] = 2; s.idle[r] -= cost; } else { s.owner[c] = who as i8; s.idle[r] += if who == 0 { cost } else { -cost }; }
                        s.hash ^= self.key(c, old) ^ self.key(c, s.owner[c]);
                        fresh[n] = c16; n += 1;
                    }
                    if !open { plan[who] = None; changed = true; }
                    if open || paint == 0 { break; }
                }
            }
            if changed { f = self.flow_known(&s); }
            if hit.map_or(true, |r| s.inked >> r & 1 == 1) { hit = self.target(&s, &f, 0, plan[1].map(|i| &plans[1][i]), &mut rng); }
            let foe = self.target(&s, &f, 1, plan[0].map(|i| &plans[0][i]), &mut rng);
            let before = s.inked;
            for r in [hit, foe].into_iter().flatten() {
                s.unstable[r] += 1;
                if s.unstable[r] >= 4 && s.inked >> r & 1 == 0 { s.inked |= 1 << r; }
            }
            if s.inked != before {
                let mut new = s.inked & !before;
                let mut lost = false;
                while new != 0 {
                    let r = new.trailing_zeros() as usize; new &= new - 1;
                    for &c in &self.region_cells[r] { lost |= s.owner[c] >= 0; s.hash ^= self.key(c, s.owner[c]); s.owner[c] = NONE; }
                    s.idle[r] = 0;
                }
                hit = None;
                if lost { f = self.flow_known(&s); }
            }
            score += weight * f.income as f64;
            weight *= self.p.FADE;
        }
        score + self.p.TAIL.min((TURNS - self.turn + 1 - turns) as f64) * weight * f.income as f64
    }

    /// Chooses my plan and the region to hit with simulations.
    fn think(&self, mine: &[Plan], foe: &[Plan]) -> (Option<usize>, Option<usize>) {
        let start = self.sim();
        let flow = self.flow(&start.owner);
        let (mut a, mut b) = (self.quick(mine), self.quick(foe));
        let (na, nb) = (a.len(), b.len());
        // Ways around the regions that will probably be lost.
        if self.p.AROUND > 0.0 {
            let sum = |r: usize| -(flow.through[r] as f64) - self.p.IDLE * start.idle[r] as f64;
            let mut weak: Vec<(f64, usize)> = (0..self.region_cells.len()).filter(|&r| self.can_hit(r)).map(|r| (sum(r).abs() / (4 - self.unstable[r].min(3)) as f64, r)).filter(|v| v.0 > 0.0).collect();
            weak.sort_by(|x, y| y.0.total_cmp(&x.0));
            let left = TURNS - self.turn + 1;
            for &(_, r) in weak.iter().take(self.p.AROUND as usize) {
                if self.ms() > self.p.SIM_MS * 0.5 { break; }
                let board = self.without(&self.board, r);
                for (list, board) in [(&mut a, board.clone()), (&mut b, board.mirrored())] {
                    let mut found = self.quick(&self.plans(&board, left, None));
                    found.truncate(self.p.EXTRA as usize);
                    for q in found { if !list.iter().any(|p| p.cells == q.cells) { list.push(q); } }
                }
            }
        }
        let sorted = |l: &[Quick]| { let mut o: Vec<u16> = (0..l.len() as u16).collect(); o.sort_by(|&x, &y| l[y as usize].rate.total_cmp(&l[x as usize].rate)); o };
        let (oa, ob) = (sorted(&a), sorted(&b));
        let turns = (self.p.DEPTH as i32).min(TURNS - self.turn + 1);
        let usual = self.disrupt_with(foe);
        let mut count = 0;
        // The same random numbers for every choice, and fewer choices after every round.
        let mut race = |mut open: Vec<(Option<usize>, Option<usize>, f64)>, limit: f64, most: usize| -> (Option<usize>, Option<usize>) {
            let mut done = 0;
            let mut left = most;
            while open.len() > 1 && self.ms() < limit && left >= open.len() {
                for _ in 0..self.p.ROUND as usize {
                    let answer = if nb == 0 { None } else { Some(done % nb.min(self.p.FOE_PLANS as usize)) };
                    for o in open.iter_mut() { o.2 += self.simulate(&start, &flow, [&a, &b], [&oa, &ob], [o.0, answer], o.1, turns, done as u32 + 1); }
                    count += open.len(); done += 1; left = left.saturating_sub(open.len());
                    if self.ms() > limit || left < open.len() { break; }
                }
                open.sort_by(|x, y| y.2.total_cmp(&x.2));
                if open.len() > 2 { open.truncate((open.len() * 2).div_ceil(3)); }
            }
            open[0].2 /= done.max(1) as f64;
            (open[0].0, open[0].1)
        };
        let most = self.p.MAX_SIMS as usize;
        let mut best = (if na == 0 { None } else { Some(0) }, usual);
        let prior = |i: usize| self.p.PRIOR * a[i].rate;
        if na > 1 { best = race((0..na.min(self.p.MY_PLANS as usize)).map(|i| (Some(i), usual, prior(i))).collect(), self.limit(0.0), most); }
        if self.p.HITS > 0.0 {
            let mut hits: Vec<(f64, usize)> = self.hit_values(foe);
            hits.sort_by(|x, y| y.0.total_cmp(&x.0));
            if hits.len() > 1 { best = race(hits.iter().take(self.p.HITS as usize).map(|h| (best.0, Some(h.1), 0.0)).collect(), self.limit(self.p.HIT_MS), most / 2); }
        }
        if self.p.STATS > 0.0 { eprintln!("turn {} plans {}/{} sims {count} ms {:.1} plan {:?} hit {:?} usual {:?}", self.turn, a.len(), b.len(), self.ms(), best.0, best.1, usual); }
        best
    }

    fn limit(&self, more: f64) -> f64 { if self.turn == 1 { self.p.FIRST_MS } else { self.p.SIM_MS + more } }
    fn ms(&self) -> f64 { self.start.elapsed().as_secs_f64() * 1000.0 }

    fn read<R: BufRead>(i: &mut Input<R>) -> Game {
        let me = i.num().unwrap();
        let (w, h) = (i.num().unwrap() as usize, i.num().unwrap() as usize);
        let row = w + 2;
        let mut g = Game {
            p: Params::new(), me, w, h, region: vec![usize::MAX; MAX], kind: vec![0; MAX], town: vec![false; MAX], cells: vec![], dir: [-(row as isize), 1, row as isize, -1],
            region_cells: vec![], has_town: vec![], safe_mask: 0, worth: [0, 1, -1, 0], keys: vec![], memory: vec![std::cell::Cell::new((1, 0)); 1 << 17], flows: std::cell::RefCell::new(vec![(1, Flow { income: 0, through: [0; 64] }); 1 << 13]), bit: vec![0; MAX], unstable: vec![], towns: vec![], asked: vec![], turn: 0, lead: 0, start: Instant::now(),
            board: Board { owner: [NONE; MAX], inked: [true; MAX] }, contested: vec![false; MAX],
        };
        let mut z = 88172645463325252u64;
        for _ in 0..MAX * 3 { for _ in 0..3 { z ^= z << 13; z ^= z >> 7; z ^= z << 17; } g.keys.push(z.wrapping_mul(0x9E3779B97F4A7C15)); }
        for y in 0..h { for x in 0..w {
            let c = (y + 1) * row + x + 1;
            let l = i.line().unwrap();
            let (r, k) = l.split_once(' ').unwrap();
            g.region[c] = r.parse().unwrap(); g.kind[c] = k.parse().unwrap(); g.board.inked[c] = false;
            g.cells.push(c);
        } }
        let n = g.cells.iter().map(|&c| g.region[c]).max().unwrap() + 1;
        g.region_cells = vec![vec![]; n]; g.has_town = vec![false; n]; g.unstable = vec![0; n];
        for &c in &g.cells { g.region_cells[g.region[c]].push(c); }
        let t = i.num().unwrap() as usize;
        let mut ids = vec![];
        for _ in 0..t {
            let l: Vec<&str> = i.line().unwrap().split_whitespace().collect();
            let c = (l[2].parse::<usize>().unwrap() + 1) * row + l[1].parse::<usize>().unwrap() + 1;
            ids.push(l[0].parse::<usize>().unwrap());
            g.towns.push(Town { cell: c, wants: l.get(3).map_or(vec![], |d| d.split(',').filter_map(|v| v.parse().ok()).collect()) });
            g.town[c] = true; g.has_town[g.region[c]] = true; g.safe_mask |= 1 << g.region[c];
        }
        for &c in &g.cells { let r = g.region[c]; if !g.has_town[r] { g.bit[c] = 1 << r; } }
        g.asked = vec![vec![]; t];
        for a in 0..t {
            let wants: Vec<usize> = g.towns[a].wants.iter().filter_map(|w| ids.iter().position(|i| i == w)).collect();
            for &b in &wants { g.asked[b].push(g.towns[a].cell); }
            g.towns[a].wants = wants;
        }
        g
    }

    fn read_turn<R: BufRead>(&mut self, i: &mut Input<R>) -> bool {
        let Some(mine) = i.num() else { return false };
        self.start = Instant::now();
        self.lead = mine - i.num().unwrap();
        for k in 0..self.cells.len() {
            let c = self.cells[k];
            let mut l = i.line().unwrap().split_whitespace();
            let mut n = || l.next().unwrap().parse::<i32>().unwrap();
            let (o, u, inked) = (n(), n(), n());
            self.board.owner[c] = if o == 2 { 2 } else if o < 0 { NONE } else if o == self.me { 0 } else { 1 };
            self.board.inked[c] = inked != 0;
            self.unstable[self.region[c]] = u;
        }
        self.turn += 1;
        true
    }

    fn late(&self) -> bool { self.start.elapsed().as_secs_f64() * 1000.0 > if self.turn == 1 { self.p.FIRST_MS } else { self.p.TURN_MS } }
    #[inline] fn near(&self, c: usize) -> [usize; 4] { [0, 1, 2, 3].map(|d| (c as isize + self.dir[d]) as usize) }

    /// Points per turn on this board: mine minus the foe's.
    fn income(&self, b: &Board) -> i32 { self.income_of(&b.owner) }

    fn costs(&self, b: &Board, s: &Style, out: &mut [i32; MAX]) {
        out.fill(BLOCKED);
        for &c in &self.cells {
            if b.inked[c] { continue; }
            let r = self.region[c];
            let o = b.owner[c];
            out[c] = if self.town[c] { 1 } else if o == 0 { s.own } else if o > 0 { s.foe } else { s.ground[self.kind[c] as usize] };
            if s.safe && !self.has_town[r] { out[c] += self.p.FRAGILE as i32 * (1 + self.unstable[r].min(3)); }
        }
    }

    /// Cheapest ways from one town to all cells (Dijkstra with buckets).
    fn routes(&self, from: usize, goals: &[usize], costs: &[i32; MAX], back: &mut [u16; MAX], buckets: &mut [Vec<u16>]) {
        let mut dist = [BLOCKED; MAX];
        back.fill(0);
        for b in buckets.iter_mut() { b.clear(); }
        dist[from] = 0; back[from] = from as u16;
        buckets[0].push(from as u16);
        let (mut pending, mut cost, mut far) = (1, 0, BLOCKED);
        while pending > 0 && cost <= far {
            let slot = cost as usize & 63;
            let mut k = 0;
            while k < buckets[slot].len() {
                let c = buckets[slot][k] as usize; k += 1; pending -= 1;
                if dist[c] != cost { continue; }
                for n in self.near(c) {
                    // SAFETY: c is a cell of the map, so its neighbours are inside the bordered map.
                    unsafe {
                        let d = cost + *costs.get_unchecked(n);
                        if d < *dist.get_unchecked(n) { *dist.get_unchecked_mut(n) = d; back[n] = c as u16; buckets[d as usize & 63].push(n as u16); pending += 1; }
                    }
                }
            }
            buckets[slot].clear();
            if cost & 15 == 15 { far = goals.iter().map(|&g| dist[self.towns[g].cell]).max().unwrap_or(0); }
            cost += 1;
        }
    }

    fn survival(&self, regions: &[u16]) -> f64 {
        regions.iter().filter(|&&r| !self.has_town[r as usize]).map(|&r| (1.0 - self.p.REGION_RISK - self.p.INSTABILITY_RISK * self.unstable[r as usize] as f64).max(0.1)).product()
    }

    fn plans(&self, b: &Board, left: i32, foe: Option<&[u16]>) -> Vec<Plan> {
        let mut plans: Vec<Plan> = vec![];
        let mut costs = [0; MAX];
        let mut back = [0; MAX];
        let mut buckets = vec![Vec::with_capacity(64); 64];
        for s in &STYLES {
            self.costs(b, s, &mut costs);
            for t in &self.towns {
                if t.wants.is_empty() { continue; }
                self.routes(t.cell, &t.wants, &costs, &mut back, &mut buckets);
                for &goal in &t.wants {
                    let mut c = self.towns[goal].cell;
                    if back[c] == 0 { continue; }
                    let mut p = Plan::default();
                    while c != t.cell {
                        let r = self.region[c] as u16;
                        if !p.regions.contains(&r) { p.regions.push(r); }
                        if !self.town[c] && b.owner[c] < 0 { p.cells.push(c as u16); }
                        c = back[c] as usize;
                    }
                    if p.cells.is_empty() { continue; }
                    p.cells.sort_unstable();
                    plans.push(p);
                }
            }
        }
        plans.sort_by(|a, b| a.cells.cmp(&b.cells));
        plans.dedup_by(|a, b| a.cells == b.cells);
        let now = self.income(b);
        let mut after = b.clone();
        let mut both = b.clone();
        if let Some(f) = foe { both.place(f, 1); }
        let base = if foe.is_some() { self.income(&both) } else { 0 };
        for p in plans.iter_mut() {
            let mut n = [0; 3];
            for &c in &p.cells { n[self.kind[c as usize] as usize] += 1; }
            p.paint = n[0] + 2 * n[1] + 3 * n[2];
            p.turns = n[2] + n[1] + (0.max(n[0] - n[1]) + 2) / 3;
            for &c in &p.cells { after.owner[c as usize] = 0; }
            let mut gain = (self.income(&after) - now) as f64;
            for &c in &p.cells { after.owner[c as usize] = NONE; }
            if foe.is_some() {
                // my tracks are first here, the foe gets the cells that are left
                let old: Vec<i8> = p.cells.iter().map(|&c| std::mem::replace(&mut both.owner[c as usize], 0)).collect();
                gain += self.p.FOE_MIX * ((self.income(&both) - base) as f64 - gain);
                for (&c, o) in p.cells.iter().zip(old) { both.owner[c as usize] = o; }
            }
            let mut hash = 2166136261u32.wrapping_add(self.me as u32);
            for &c in &p.cells { hash = (hash ^ c as u32).wrapping_mul(16777619); }
            p.value = gain * discounted(left - p.turns + 1, self.p.PLAN_HORIZON) * self.survival(&p.regions) * (1.0 + self.p.JITTER * ((hash >> 8) % 1000) as f64 / 1000.0);
            p.rate = p.value / (n[0] as f64 + self.p.STEEP * (2 * n[1] + 3 * n[2]) as f64);
        }
        plans.sort_by(|a, b| b.rate.total_cmp(&a.rate));
        plans
    }

    fn next_cell(&self, p: &Plan, paint: i32) -> Option<usize> {
        let mut best = None;
        let mut top = -1e9;
        for &c in &p.cells {
            let c = c as usize;
            if self.board.owner[c] >= 0 || self.kind[c] as i32 >= paint { continue; }
            let r = self.region[c];
            let s = self.p.COSTLY * self.kind[c] as f64 + if self.contested[c] { self.p.CONTESTED } else { 0.0 } - if self.has_town[r] { 0.0 } else { self.p.SAFE * (1 + self.unstable[r]) as f64 };
            if s > top { top = s; best = Some(c); }
        }
        best
    }

    fn without(&self, b: &Board, r: usize) -> Board {
        let mut b = b.clone();
        for &c in &self.region_cells[r] { b.owner[c] = NONE; b.inked[c] = true; }
        b
    }
    fn can_hit(&self, r: usize) -> bool { !self.has_town[r] && !self.board.inked[self.region_cells[r][0]] }

    fn weakest(&self) -> Option<usize> {
        let now = self.income(&self.board);
        let mut worst = (0.0, None);
        for r in 0..self.region_cells.len() {
            if !self.can_hit(r) { continue; }
            let loss = (now - self.income(&self.without(&self.board, r))) as f64 / 1.max(4 - self.unstable[r]) as f64;
            if loss > worst.0 { worst = (loss, Some(r)); }
        }
        worst.1
    }

    fn follow(&mut self, plans: &[Plan], paint: &mut i32, out: &mut Vec<String>) -> bool {
        for p in plans {
            if p.rate <= 0.0 || *paint == 0 { break; }
            while let Some(c) = self.next_cell(p, *paint) {
                *paint -= self.kind[c] as i32 + 1;
                self.board.owner[c] = 0;
                out.push(format!("PLACE_TRACKS {} {}", c % (self.w + 2) - 1, c / (self.w + 2) - 1));
            }
            if self.late() { continue; }
            if p.cells.iter().all(|&c| self.board.owner[c as usize] >= 0) { return true; }
        }
        false
    }

    fn sequence(&self, mut b: Board, left: i32, depth: usize, known: Option<&[Plan]>) -> Vec<u16> {
        let mut all = vec![];
        for i in 0..depth {
            let found; let plans = match known { Some(k) if i == 0 => k, _ => { found = self.plans(&b, left, None); &found } };
            if plans.first().map_or(true, |p| p.rate <= 0.0) { break; }
            b.place(&plans[0].cells, 0);
            all.extend_from_slice(&plans[0].cells);
        }
        all
    }

    fn play(&mut self, out: &mut Vec<String>) {
        let mut paint = 3;
        let left = TURNS - self.turn + 1;
        let foe = self.plans(&self.board.mirrored(), left, None);
        let mut hit = None;
        let mut first = true;
        let mut round = 0.0; // how long one search for plans takes
        let end = if self.turn == 1 { 700.0 } else { 39.0 };
        while paint > 0 && self.ms() + round < end {
            let begin = self.ms();
            let seq = self.sequence(self.board.mirrored(), left, self.p.FOE_DEPTH as usize, first.then_some(&foe));
            self.contested.fill(false);
            for &c in &seq { self.contested[c as usize] = true; }
            let mut plans = self.plans(&self.board, left, Some(&seq));
            round = 1.5 * (self.ms() - begin);
            if first {
                let (i, r) = self.think(&plans, &foe);
                hit = r; first = false;
                if let Some(i) = i { let p = plans.remove(i); plans.insert(0, p); }
            }
            if !self.follow(&plans, &mut paint, out) { break; }
        }
        if paint > 0 && self.ms() + round < end {
            if let Some(r) = self.weakest() {
                let plans = self.plans(&self.without(&self.board, r), left, None);
                self.follow(&plans, &mut paint, out);
            }
        }
        if self.p.STATS > 0.0 { eprintln!("end {:.1} left {paint} places {}", self.ms(), out.len()); }
        if let Some(r) = hit.or_else(|| self.disrupt_with(&foe)) { out.push(format!("DISRUPT {r}")); }
    }

    fn hit_values(&self, foe: &[Plan]) -> Vec<(f64, usize)> {
        let left = TURNS - self.turn + 1;
        let now = self.income(&self.board);
        let top = foe.first().map_or(0.0, |p| p.rate.max(0.0));
        (0..self.region_cells.len()).filter(|&r| self.can_hit(r)).map(|r| {
            let idle: i32 = self.region_cells[r].iter().map(|&c| (self.kind[c] as i32 + 1) * match self.board.owner[c] { 0 => -1, 1 => 1, _ => 0 }).sum();
            let hits = 1.max(4 - self.unstable[r]);
            let regret = top - foe.iter().find(|p| !p.regions.contains(&(r as u16))).map_or(0.0, |p| p.rate.max(0.0));
            let gain = (self.income(&self.without(&self.board, r)) - now) as f64 + self.p.FOE_POTENTIAL * regret + self.p.IDLE * idle as f64 + if self.lead > 0 { self.p.LEAD_BONUS } else { 0.0 };
            (gain * discounted(left - hits + 1, self.p.DISRUPT_HORIZON) / hits as f64, r)
        }).filter(|v| v.0 > 0.0).collect()
    }
    fn disrupt_with(&self, foe: &[Plan]) -> Option<usize> {
        self.hit_values(foe).into_iter().max_by(|a, b| a.0.total_cmp(&b.0)).map(|v| v.1)
    }
}

fn main() {
    let mut i = Input { from: io::stdin().lock(), buf: String::new() };
    let mut g = Game::read(&mut i);
    let _ = g.h;
    while g.read_turn(&mut i) {
        let mut out = vec![];
        g.play(&mut out);
        println!("{}", if out.is_empty() { "WAIT".into() } else { out.join(";") });
        io::stdout().flush().unwrap();
    }
}
