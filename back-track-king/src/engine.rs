//! The rules of the game and what the network looks at.
//! Cells live on a 32 wide grid with a border, so a neighbour is always one addition away.
pub const W: usize = 32;
pub const N: usize = 22 * W;
pub const DIRS: [usize; 4] = [W.wrapping_neg(), 1, W, 1usize.wrapping_neg()];
pub const PLANES: usize = 38;
pub const SCALARS: usize = 8;
/// Biggest usual value of each plane: the network sees plane / scale.
pub const SCALE: [f32; PLANES] = [1., 1., 1., 1., 1., 1., 1., 1., 3., 1., 1., 1., 1., 10., 5., 5., 5., 4., 30., 30., 30., 30., 30., 30., 30., 30., 15., 80., 30., 15., 80., 30., 5., 5., 1., 1., 1., 5.];

pub struct Board {
    pub w: usize, pub h: usize,
    pub kind: [u8; N], // paint to build here, 0 = outside
    pub region: [u8; N], pub regions: usize,
    pub town: [bool; N], pub towns: Vec<usize>, pub wish: Vec<Vec<usize>>,
    pub safe: u64, // regions with a town
    pub cells: Vec<usize>, pub inside: Vec<Vec<usize>>,
}
impl Board {
    /// `region` and `kind` (0 plains, 1 river, 2 mountain) row by row, towns as (cell in the row by row order, wishes)
    pub fn new(w: usize, h: usize, region: &[usize], kind: &[u8], towns: &[(usize, Vec<usize>)]) -> Board {
        let at = |c: usize| (c / w + 1) * W + c % w + 1;
        let mut b = Board { w, h, kind: [0; N], region: [63; N], regions: region.iter().max().unwrap() + 1, town: [false; N], towns: vec![], wish: vec![], safe: 0, cells: vec![], inside: vec![] };
        b.inside = vec![vec![]; b.regions];
        for c in 0..w * h { let i = at(c); b.kind[i] = kind[c] + 1; b.region[i] = region[c] as u8; b.cells.push(i); b.inside[region[c]].push(i); }
        for t in towns { let i = at(t.0); b.town[i] = true; b.towns.push(i); b.wish.push(t.1.clone()); b.safe |= 1 << b.region[i]; }
        b
    }
    /// The place of a cell in the 30 x 20 picture
    pub fn dot(i: usize) -> usize { (i / W - 1) * 30 + i % W - 1 }
    pub fn cell(dot: usize) -> usize { (dot / 30 + 1) * W + dot % 30 + 1 }
}

#[derive(Clone)]
pub struct State {
    pub owner: [u8; N], // 0 nobody, 1 and 2 the players, 3 neutral
    pub unstable: [u8; 64], pub inked: u64,
    pub score: [i32; 2], pub income: [i32; 2], pub turn: usize,
    pub last: [[usize; 3]; 2], pub last_hit: [usize; 2], // cells and region of the last turn, 0 / 63 = none
}
#[derive(Clone, Copy, Default, Debug)]
pub struct Move { pub cells: [usize; 3], pub hit: Option<u8> }

/// Tracks of each owner on running connections (a track counts once for each connection).
#[derive(Clone)]
pub struct Flow { pub by: [i32; 4], pub through: [u8; N], pub on: Vec<u16> }

impl State {
    pub fn new() -> State { State { owner: [0; N], unstable: [0; 64], inked: 0, score: [0; 2], income: [0; 2], turn: 0, last: [[0; 3]; 2], last_hit: [63; 2] } }
    pub fn free(&self, b: &Board, i: usize) -> bool { b.kind[i] > 0 && self.owner[i] == 0 && !b.town[i] && self.inked >> b.region[i] & 1 == 0 }
    pub fn hittable(&self, b: &Board, r: usize) -> bool { r < b.regions && (self.inked | b.safe) >> r & 1 == 0 }

    pub fn flow(&self, b: &Board) -> Flow { flow(b, &self.owner) }

    /// Plays one turn. Returns false when the game is over.
    pub fn play(&mut self, b: &Board, moves: &[Move; 2]) -> bool {
        let before = self.owner;
        self.last = [[0; 3]; 2]; self.last_hit = [63; 2];
        for p in 0..2 {
            let mut paint = 3;
            for (k, &c) in moves[p].cells.iter().enumerate() {
                if c == 0 || before[c] != 0 || !self.free(b, c) && self.owner[c] != 2 - p as u8 || b.kind[c] > paint { continue; }
                paint -= b.kind[c];
                self.owner[c] = if self.owner[c] != 0 { 3 } else { p as u8 + 1 };
                self.last[p][k] = c;
            }
        }
        for p in 0..2 { if let Some(r) = moves[p].hit { if self.hittable(b, r as usize) { self.unstable[r as usize] += 1; self.last_hit[p] = r as usize; } } }
        for p in 0..2 { let r = self.last_hit[p]; if r < 63 && self.unstable[r] >= 4 && self.inked >> r & 1 == 0 { self.inked |= 1 << r; for &c in &b.inside[r] { self.owner[c] = 0; } } }
        let f = self.flow(b);
        self.income = [f.by[1], f.by[2]];
        self.score[0] += f.by[1]; self.score[1] += f.by[2];
        self.turn += 1;
        self.turn < 100 && (f.on.iter().any(|&m| m != 0) || self.possible(b))
    }
    fn possible(&self, b: &Board) -> bool {
        // Same land not cut by ink
        let mut group = [0u8; N];
        for (t, &s) in b.towns.iter().enumerate() {
            if group[s] != 0 { continue; }
            let mut q = vec![s]; group[s] = t as u8 + 1;
            while let Some(c) = q.pop() { for d in DIRS { let n = c.wrapping_add(d); if b.kind[n] > 0 && group[n] == 0 && self.inked >> b.region[n] & 1 == 0 { group[n] = t as u8 + 1; q.push(n); } } }
        }
        b.wish.iter().enumerate().any(|(i, w)| w.iter().any(|&j| group[b.towns[i]] == group[b.towns[j]]))
    }
}

pub fn flow(b: &Board, owner: &[u8; N]) -> Flow {
    let mut f = Flow { by: [0; 4], through: [0; N], on: vec![0; b.towns.len()] };
    let mut open = [false; N];
    for &c in &b.cells { open[c] = owner[c] != 0 || b.town[c]; }
    let mut q = [0u16; N];
    for (i, &a) in b.towns.iter().enumerate() {
        if b.wish[i].is_empty() { continue; }
        let mut from = [0u16; N];
        from[a] = a as u16; q[0] = a as u16;
        let (mut head, mut tail) = (0, 1);
        while head < tail {
            let c = q[head] as usize; head += 1;
            for d in DIRS { let n = c.wrapping_add(d); if open[n] && from[n] == 0 { from[n] = c as u16; q[tail] = n as u16; tail += 1; } }
        }
        if tail == 1 { continue; }
        for &j in &b.wish[i] {
            let mut c = b.towns[j];
            if from[c] == 0 { continue; }
            f.on[i] |= 1 << j;
            while c != a { f.by[owner[c] as usize] += 1; f.through[c] += 1; c = from[c] as usize; }
        }
    }
    f
}

/// Paint needed from town `a` to every cell (the cell included). 255 = no way.
fn costs(b: &Board, s: &State, a: usize) -> [u8; N] {
    let mut d = [255u8; N];
    let mut wait: [Vec<u16>; 4] = Default::default();
    d[a] = 0; wait[0].push(a as u16);
    let (mut now, mut idle) = (0usize, 0);
    while idle < 4 {
        let Some(c) = wait[now & 3].pop() else { now += 1; idle += 1; continue };
        idle = 0;
        let c = c as usize;
        if d[c] as usize != now { continue; }
        for v in DIRS {
            let n = c.wrapping_add(v);
            if b.kind[n] == 0 || s.inked >> b.region[n] & 1 == 1 { continue; }
            let e = now + if s.owner[n] != 0 || b.town[n] { 0 } else { b.kind[n] as usize };
            if e < d[n] as usize { d[n] = e as u8; wait[e & 3].push(n as u16); }
        }
    }
    d
}

/// Everything both players see. The two views differ only by who is "me".
pub struct Look { planes: Box<[[u8; N]; PLANES]>, scalars: [f32; SCALARS] }
const SWAP: [(usize, usize); 7] = [(5, 6), (14, 15), (18, 20), (19, 21), (22, 24), (23, 25), (34, 35)];

fn add(p: &mut u8, v: i32) { *p = (*p as i32 + v).clamp(0, 255) as u8; }

impl Look {
    pub fn new(b: &Board, s: &State) -> Look {
        let mut p: Box<[[u8; N]; PLANES]> = Box::new([[0; N]; PLANES]);
        let base = s.flow(b);
        let mut tracks = [[0u8; 4]; 64];
        for &c in &b.cells { tracks[b.region[c] as usize][s.owner[c] as usize] += 1; }
        for &c in &b.cells {
            let r = b.region[c] as usize;
            p[0][c] = 1; p[b.kind[c] as usize][c] = 1; p[4][c] = b.town[c] as u8;
            if s.owner[c] > 0 { p[4 + s.owner[c] as usize][c] = 1; }
            p[8][c] = s.unstable[r].min(4); p[9][c] = (s.inked >> r & 1) as u8; p[10][c] = (b.safe >> r & 1) as u8;
            p[11][c] = (b.region[c - W] as usize != r) as u8; p[12][c] = (b.region[c + 1] as usize != r) as u8;
            p[13][c] = b.inside[r].len() as u8; p[14][c] = tracks[r][1]; p[15][c] = tracks[r][2];
            p[16][c] = base.through[c];
        }
        // What if this cell is built
        let mut owner = s.owner;
        for &c in &b.cells {
            if !s.free(b, c) || DIRS.iter().filter(|&&d| { let n = c.wrapping_add(d); s.owner[n] != 0 || b.town[n] }).count() < 2 { continue; }
            owner[c] = 3;
            let f = flow(b, &owner);
            owner[c] = 0;
            p[17][c] = f.through[c];
            for k in 0..2 { let v = f.by[k + 1] - base.by[k + 1]; add(&mut p[18 + 2 * k][c], v); add(&mut p[19 + 2 * k][c], -v); }
        }
        // What if this region is inked
        for r in 0..b.regions {
            if !s.hittable(b, r) || b.inside[r].iter().all(|&c| base.through[c] == 0) { continue; }
            for &c in &b.inside[r] { owner[c] = 0; }
            let f = flow(b, &owner);
            for &c in &b.inside[r] {
                owner[c] = s.owner[c];
                for k in 0..2 { let v = f.by[k + 1] - base.by[k + 1]; add(&mut p[22 + 2 * k][c], v); add(&mut p[23 + 2 * k][c], -v); }
            }
        }
        // Cheapest ways to make the connections that are still missing
        let cost: Vec<[u8; N]> = b.towns.iter().map(|&t| costs(b, s, t)).collect();
        let (mut missing, mut running) = (0, 0);
        for i in 0..b.towns.len() { for &j in &b.wish[i] {
            if base.on[i] >> j & 1 == 1 { running += 1; continue; }
            let all = cost[i][b.towns[j]] as i32;
            if all == 255 { continue; }
            missing += 1;
            add(&mut p[32][b.towns[i]], 1); add(&mut p[33][b.towns[j]], 1);
            for &c in &b.cells {
                if cost[i][c] == 255 { continue; }
                let own = if s.owner[c] != 0 || b.town[c] { 0 } else { b.kind[c] as i32 };
                let slack = cost[i][c] as i32 + cost[j][c] as i32 - own - all;
                if slack == 0 { add(&mut p[26][c], 1); add(&mut p[27][c], (40 / all).max(1)); p[28][c] = p[28][c].max((30 - all).max(1) as u8); }
                else if slack <= 2 { add(&mut p[29][c], 1); add(&mut p[30][c], (40 / all).max(1)); p[31][c] = p[31][c].max((30 - all).max(1) as u8); }
            }
        } }
        for k in 0..2 { for &c in &s.last[k] { if c != 0 { p[34 + k][c] = 1; } } if s.last_hit[k] < 63 { for &c in &b.inside[s.last_hit[k]] { add(&mut p[36][c], 1); } } }
        // How many regions a running connection crosses is what makes it fragile: hits left on the weakest neighbour
        for &c in &b.cells { if s.owner[c] != 0 && b.safe >> b.region[c] & 1 == 0 { p[37][c] = 4 - s.unstable[b.region[c] as usize].min(4) + 1; } }
        let gap = (s.score[0] - s.score[1]) as f32;
        let log = |v: f32| v.signum() * (1.0 + v.abs()).ln();
        let scalars = [s.turn as f32 / 100., s.income[0] as f32 / 20., s.income[1] as f32 / 20., log(gap) / 5., gap / 300., missing as f32 / 20., running as f32 / 20., (b.w * b.h) as f32 / 600.];
        Look { planes: p, scalars }
    }
    fn order(me: usize) -> [usize; PLANES] {
        let mut from: [usize; PLANES] = std::array::from_fn(|i| i);
        if me == 1 { for (x, y) in SWAP { from.swap(x, y); } }
        from
    }
    /// The planes as numbers, cell by cell
    pub fn input(&self, b: &Board, me: usize) -> Vec<f32> {
        let mut v = vec![0f32; N * PLANES];
        for (k, &f) in Self::order(me).iter().enumerate() { let s = 1. / SCALE[k]; for &c in &b.cells { v[c * PLANES + k] = self.planes[f][c] as f32 * s; } }
        v
    }
    pub fn numbers(&self, me: usize) -> [f32; SCALARS] {
        let mut s = self.scalars;
        if me == 1 { s.swap(1, 2); s[3] *= -1.; s[4] *= -1.; }
        s
    }
    /// Writes the 30 x 20 pictures seen by player `me`.
    pub fn write(&self, b: &Board, me: usize, out: &mut [u8], scalars: &mut [f32]) {
        out.fill(0);
        for (k, &f) in Self::order(me).iter().enumerate() { let (p, o) = (&self.planes[f], &mut out[k * 600..(k + 1) * 600]); for y in 0..b.h { o[y * 30..y * 30 + b.w].copy_from_slice(&p[(y + 1) * W + 1..(y + 1) * W + 1 + b.w]); } }
        scalars.copy_from_slice(&self.numbers(me));
    }
}
