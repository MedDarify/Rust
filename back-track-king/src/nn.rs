// Runs the network. Cells lie on the 32 wide grid, 32 numbers each.
pub const C: usize = 32;
pub const BLOCKS: usize = 5;
type Cell = [f32; C];
type Map = Vec<Cell>;
const ZERO: Cell = [0.; C];

/// All weights in the order the export wrote them.
pub struct Net {
    stem: Conv, a: Vec<Conv>, b: Vec<Conv>, far_a: Vec<Conv>, far_b: Vec<Dense>, all: Vec<Dense>, context: Dense, film: Dense, bias: Dense,
    ready: Conv, placed: Vec<Cell>, place_a: Dense, place_b: Dense, hit_a: Dense, hit_b: Dense, none: Dense, value_a: Dense, value_b: Dense,
}
/// 3 x 3 (outputs are always kept in 32 numbers): weight[place][input] = outputs
struct Conv { w: Vec<Cell>, bias: Cell, from: usize, step: usize, fast: Vec<Cell> }
/// The weights for blocks of 4 x 4 results (Winograd): 36 products instead of 144. fast[number * from + input] = outputs
fn fast(w: &[Cell], from: usize) -> Vec<Cell> {
    const G: [[f32; 3]; 6] = [[0.25, 0., 0.], [-1. / 6., -1. / 6., -1. / 6.], [-1. / 6., 1. / 6., -1. / 6.], [1. / 24., 1. / 12., 1. / 6.], [1. / 24., -1. / 12., 1. / 6.], [0., 0., 1.]];
    let mut out = vec![ZERO; 36 * from];
    for f in 0..36 { for p in 0..9 { let g = G[f / 6][p / 3] * G[f % 6][p % 3]; if g != 0. { for i in 0..from { for o in 0..C { out[f * from + i][o] += g * w[p * from + i][o]; } } } } }
    out
}
/// weight[input] = outputs
struct Dense { w: Vec<Vec<f32>>, bias: Vec<f32> }

struct Read<'a> { v: &'a [f32], at: usize }
impl Read<'_> {
    fn some(&mut self, n: usize) -> &[f32] { self.at += n; &self.v[self.at - n..self.at] }
    fn conv(&mut self, from: usize, to: usize, step: usize) -> Conv {
        let mut w = vec![ZERO; 9 * from];
        let v = self.some(to * from * 9);
        for o in 0..to { for i in 0..from { for p in 0..9 { w[p * from + i][o] = v[(o * from + i) * 9 + p]; } } }
        let mut bias = ZERO; bias[..to].copy_from_slice(self.some(to));
        let fast = if step == 1 { fast(&w, from) } else { vec![] };
        Conv { w, bias, from, step, fast }
    }
    fn dense(&mut self, from: usize, to: usize) -> Dense {
        let v = self.some(from * to);
        let w = (0..from).map(|i| (0..to).map(|o| v[o * from + i]).collect()).collect();
        Dense { w, bias: self.some(to).to_vec() }
    }
}
impl Dense {
    fn run(&self, x: &[f32]) -> Vec<f32> {
        let mut y = self.bias.clone();
        for (w, &v) in self.w.iter().zip(x) { if v != 0. { for (y, w) in y.iter_mut().zip(w) { *y += v * w; } } }
        y
    }
}
fn relu(mut v: Vec<f32>) -> Vec<f32> { for x in &mut v { *x = x.max(0.); } v }

pub struct Trunk { y: Map, mean: Cell, scalars: [f32; SCALARS], pub value: f32 }

impl Net {
    pub fn new(v: &[f32]) -> Net {
        let mut r = Read { v, at: 0 };
        let n = Net {
            stem: r.conv(PLANES, C, 1), a: (0..BLOCKS).map(|_| r.conv(C, C, 1)).collect(), b: (0..BLOCKS).map(|_| r.conv(C, C, 1)).collect(),
            far_a: [4, 8].iter().map(|&d| r.conv(C, 8, d)).collect(), far_b: (0..2).map(|_| r.dense(8, C)).collect(), all: (0..2).map(|_| r.dense(C, C)).collect(),
            context: r.dense(C + SCALARS + 4, C), film: r.dense(C + SCALARS, C), bias: r.dense(C, C), ready: r.conv(C, C, 1),
            placed: { let v = r.some(C * 25); let mut w = vec![ZERO; 26]; for o in 0..C { for p in 0..25 { w[p][o] = v[o * 25 + p]; } } w[25].copy_from_slice(r.some(C)); w },
            place_a: r.dense(C, 16), place_b: r.dense(16, 1), hit_a: r.dense(C, 16), hit_b: r.dense(16, 1), none: r.dense(C, 2), value_a: r.dense(2 * C + SCALARS, 64), value_b: r.dense(64, 1),
        };
        assert_eq!(r.at, v.len());
        n
    }
    /// Input of the network as player `me` sees it
    pub fn trunk(&self, b: &Board, look: &Look, me: usize) -> Trunk { trunk(self, b, look, me) }
    /// Numbers for "which cell" (slot 0, 1, 2) or "which region" (slot 3) and for "nothing"
    pub fn head(&self, b: &Board, t: &Trunk, slot: usize, left: u8, placed: &[usize]) -> (Vec<f32>, f32) { head(self, b, t, slot, left, placed) }
}

/// Eight numbers at once
#[cfg(target_arch = "x86_64")]
mod v8 {
    use std::arch::x86_64::*;
    pub type V = __m256;
    #[inline(always)] pub unsafe fn load(p: *const f32) -> V { _mm256_loadu_ps(p) }
    #[inline(always)] pub unsafe fn all(p: *const f32) -> V { _mm256_broadcast_ss(&*p) }
    #[inline(always)] pub unsafe fn mix(s: V, a: V, b: V) -> V { _mm256_fmadd_ps(a, b, s) }
    #[inline(always)] pub unsafe fn plus(a: V, b: V) -> V { _mm256_add_ps(a, b) }
    #[inline(always)] pub unsafe fn cut(a: V) -> V { _mm256_max_ps(a, _mm256_setzero_ps()) }
    #[inline(always)] pub unsafe fn store(p: *mut f32, a: V) { _mm256_storeu_ps(p, a) }
}
#[cfg(target_arch = "aarch64")]
mod v8 {
    use std::arch::aarch64::*;
    pub type V = (float32x4_t, float32x4_t);
    #[inline(always)] pub unsafe fn load(p: *const f32) -> V { (vld1q_f32(p), vld1q_f32(p.add(4))) }
    #[inline(always)] pub unsafe fn all(p: *const f32) -> V { let v = vld1q_dup_f32(p); (v, v) }
    #[inline(always)] pub unsafe fn mix(s: V, a: V, b: V) -> V { (vfmaq_f32(s.0, a.0, b.0), vfmaq_f32(s.1, a.1, b.1)) }
    #[inline(always)] pub unsafe fn plus(a: V, b: V) -> V { (vaddq_f32(a.0, b.0), vaddq_f32(a.1, b.1)) }
    #[inline(always)] pub unsafe fn cut(a: V) -> V { let z = vdupq_n_f32(0.); (vmaxq_f32(a.0, z), vmaxq_f32(a.1, z)) }
    #[inline(always)] pub unsafe fn store(p: *mut f32, a: V) { vst1q_f32(p, a.0); vst1q_f32(p.add(4), a.1) }
}
use v8::*;

#[inline(always)] unsafe fn val(x: f32) -> V { all(&x) }
/// Six numbers of a line, prepared for the products
#[inline(always)]
unsafe fn before(d: [V; 6]) -> [V; 6] {
    let (m5, m4, m1, two) = (val(-5.), val(-4.), val(-1.), val(2.));
    let (a, b) = (mix(d[4], m4, d[2]), mix(d[3], m4, d[1]));
    let (e, f) = (mix(d[4], m1, d[2]), mix(d[3], m1, d[1]));
    [mix(mix(d[4], val(4.), d[0]), m5, d[2]), plus(a, b), mix(a, m1, b), mix(e, two, f), mix(e, val(-2.), f), mix(mix(d[5], val(4.), d[1]), m5, d[3])]
}
/// Four results of a line from the six products
#[inline(always)]
unsafe fn after(m: [V; 6]) -> [V; 4] {
    let m1 = val(-1.);
    let (p, q, r, s) = (plus(m[1], m[2]), mix(m[1], m1, m[2]), plus(m[3], m[4]), mix(m[3], m1, m[4]));
    [plus(plus(m[0], p), r), mix(q, val(2.), s), mix(p, val(4.), r), mix(plus(q, m[5]), val(8.), s)]
}
/// K blocks: y = x * weights
#[inline(always)]
unsafe fn products<const K: usize>(w: *const f32, x: *const f32, from: usize, y: *mut f32) {
    let mut s = [[val(0.); 4]; K];
    for j in 0..from { for k in 0..K { let a = all(x.add(k * from + j)); for q in 0..4 { s[k][q] = mix(s[k][q], a, load(w.add(j * C + 8 * q))); } } }
    for k in 0..K { for q in 0..4 { store(y.add(k * C + 8 * q), s[k][q]); } }
}
const BATCH: usize = 6;
thread_local! { static ROOM: std::cell::RefCell<Vec<f32>> = std::cell::RefCell::new(vec![0.; 36 * BATCH * (PLANES + C)]); }
/// The cells of the rectangle 1..=w, 1..=h. Without `add` the result is cut at zero
#[cfg_attr(target_arch = "x86_64", target_feature(enable = "avx2,fma"))]
unsafe fn conv(c: &Conv, x: &[f32], w: usize, h: usize, out: &mut [Cell], add: bool, room: *mut f32) {
    let from = c.from;
    let (wide, high) = ((w + 3) / 4, (h + 3) / 4);
    // A few blocks at a time, so everything stays in the fast memory of the processor
    let mut first = 0;
    while first < wide * high {
    let n = BATCH.min(wide * high - first);
    let (u, v) = (room, if from == C { room } else { room.add(36 * n * from) });
    for t in 0..n {
        let corner = (t + first) / wide * 4 * W + (t + first) % wide * 4;
        let mut j = 0;
        while j < from {
            if j + 8 > from { j = from - 8; }
            let mut d = [[val(0.); 6]; 6];
            for a in 0..6 { let mut l = [val(0.); 6]; for e in 0..6 { let i = corner + a * W + e; if i < N { l[e] = load(x.as_ptr().add(i * from + j)); } } d[a] = before(l); }
            for e in 0..6 { let l = before([d[0][e], d[1][e], d[2][e], d[3][e], d[4][e], d[5][e]]); for a in 0..6 { store(u.add(((a * 6 + e) * n + t) * from + j), l[a]); } }
            j += 8;
        }
    }
    for f in 0..36 {
        let (g, x, y) = (c.fast.as_ptr().add(f * from) as *const f32, u.add(f * n * from), v.add(f * n * C));
        let mut t = 0;
        while t + 3 <= n { products::<3>(g, x.add(t * from), from, y.add(t * C)); t += 3; }
        while t < n { products::<1>(g, x.add(t * from), from, y.add(t * C)); t += 1; }
    }
    for t in 0..n {
        let (ty, tx) = ((t + first) / wide * 4 + 1, (t + first) % wide * 4 + 1);
        for q in 0..4 {
            let bias = load(c.bias.as_ptr().add(8 * q));
            let mut d = [[val(0.); 4]; 6];
            for a in 0..6 { let mut l = [val(0.); 6]; for e in 0..6 { l[e] = load(v.add(((a * 6 + e) * n + t) * C + 8 * q)); } d[a] = after(l); }
            for e in 0..4.min(w + 1 - tx) {
                let l = after([d[0][e], d[1][e], d[2][e], d[3][e], d[4][e], d[5][e]]);
                for a in 0..4.min(h + 1 - ty) {
                    let o = out[(ty + a) * W + tx + e].as_mut_ptr().add(8 * q); let r = plus(l[a], bias);
                    store(o, if add { plus(load(o), r) } else { cut(r) });
                }
            }
        }
    }
    first += n;
    }
}
/// Eight results from cells `step` away, spread again over the 32 numbers of `out` with `d`
#[cfg_attr(target_arch = "x86_64", target_feature(enable = "avx2,fma"))]
unsafe fn far(c: &Conv, d: &Dense, more: &[f32], x: &[f32], list: &[usize], out: &mut [Cell]) {
    let st = c.step as isize;
    let mut plain = ZERO; for j in 0..C { plain[j] = d.bias[j] + more[j]; }
    for &i in list {
        let mut s = [load(c.bias.as_ptr()), val(0.), val(0.), val(0.)];
        for p in 0..9isize {
            let (cx, cy) = ((i % W) as isize + (p % 3 - 1) * st, (i / W) as isize + (p / 3 - 1) * st);
            if cx < 1 || cx > 30 || cy < 1 || cy > 20 { continue; }
            let v = x.as_ptr().add((cy * W as isize + cx) as usize * C);
            let w = c.w.as_ptr().add(p as usize * C) as *const f32;
            for j in 0..C / 4 { for q in 0..4 { s[q] = mix(s[q], all(v.add(j * 4 + q)), load(w.add((j * 4 + q) * C))); } }
        }
        let mut e = [0f32; 8]; store(e.as_mut_ptr(), cut(plus(plus(s[0], s[1]), plus(s[2], s[3]))));
        for q in 0..4 {
            let o = out[i].as_mut_ptr().add(8 * q); let mut s = plus(load(o), load(plain.as_ptr().add(8 * q)));
            for k in 0..8 { s = mix(s, all(&e[k]), load(d.w[k].as_ptr().add(8 * q))); }
            store(o, s);
        }
    }
}
/// The last two layers of a decision for some cells: 32 -> 16 -> 1. `more` = what was placed near a cell
#[cfg_attr(target_arch = "x86_64", target_feature(enable = "avx2,fma"))]
unsafe fn last(a: &Dense, z: &Dense, y: &[Cell], bias: &[f32], more: &[Option<Cell>], list: &[usize], out: &mut [f32]) {
    let mut w = [[0f32; 16]; C]; for j in 0..C { w[j].copy_from_slice(&a.w[j]); }
    let mut e: Vec<f32> = z.w.iter().map(|v| v[0]).collect(); e.push(z.bias[0]);
    for &c in list {
        let mut v = ZERO;
        for q in 0..4 {
            let mut x = plus(load(y[c].as_ptr().add(8 * q)), load(bias.as_ptr().add(8 * q)));
            if let Some(m) = &more[c] { x = plus(x, load(m.as_ptr().add(8 * q))); }
            store(v.as_mut_ptr().add(8 * q), cut(x));
        }
        let mut s = [[load(a.bias.as_ptr()), load(a.bias.as_ptr().add(8))], [val(0.); 2], [val(0.); 2], [val(0.); 2]];
        for j in 0..C / 4 { for k in 0..4 { let b = all(&v[j * 4 + k]); for q in 0..2 { s[k][q] = mix(s[k][q], b, load(w[j * 4 + k].as_ptr().add(8 * q))); } } }
        let mut r = val(0.);
        for q in 0..2 { r = mix(r, cut(plus(plus(s[0][q], s[1][q]), plus(s[2][q], s[3][q]))), load(e.as_ptr().add(8 * q))); }
        let mut t = [0f32; 8]; store(t.as_mut_ptr(), r);
        out[c] = t.iter().sum::<f32>() + e[16];
    }
}
fn flat(m: &[Cell]) -> &[f32] { unsafe { std::slice::from_raw_parts(m.as_ptr() as *const f32, m.len() * C) } }

fn trunk(n: &Net, b: &Board, look: &Look, me: usize) -> Trunk {
    let input = look.input(b, me);
    let scalars = look.numbers(me);
    // Cells just outside the board also carry numbers inside a block (the picture is 30 x 20 for every board)
    let (bw, bh) = ((b.w + 1).min(30), (b.h + 1).min(20));
    let room = ROOM.with(|r| r.borrow_mut().as_mut_ptr());
    let size = b.cells.len() as f32;
    let mean = |x: &Map| { let mut m = ZERO; for &c in &b.cells { for j in 0..C { m[j] += x[c][j]; } } m.map(|v| v / size) };
    let mut x = vec![ZERO; N];
    unsafe { conv(&n.stem, &input, b.w, b.h, &mut x, false, room); }
    let (mut mid, mut far) = (vec![ZERO; N], 0);
    for k in 0..BLOCKS {
        let mut y = x.clone();
        unsafe { conv(&n.a[k], flat(&x), bw, bh, &mut mid, false, room); conv(&n.b[k], flat(&mid), b.w, b.h, &mut y, true, room); }
        if k == 1 || k == 3 {
            let all = n.all[far].run(&mean(&x));
            unsafe { self::far(&n.far_a[far], &n.far_b[far], &all, flat(&x), &b.cells, &mut y); }
            far += 1;
        }
        for &c in &b.cells { for j in 0..C { x[c][j] = y[c][j].max(0.); } }
    }
    let m = mean(&x);
    let mut y = x.clone();
    unsafe { conv(&n.ready, flat(&x), b.w, b.h, &mut y, true, room); }
    let film = n.film.run(&[&m[..], &scalars].concat());
    let mut top = [f32::MIN; C];
    for &c in &b.cells { for j in 0..C { top[j] = top[j].max(x[c][j]); y[c][j] = y[c][j].max(0.) * (1. + film[j]); } }
    let value = n.value_b.run(&relu(n.value_a.run(&[&m[..], &top, &scalars].concat())))[0];
    Trunk { y, mean: m, scalars, value }
}

fn head(n: &Net, b: &Board, t: &Trunk, slot: usize, left: u8, placed: &[usize]) -> (Vec<f32>, f32) {
    let mut w = [0f32; 4]; w[0] = left as f32 / 3.; if slot > 0 { w[slot] = 1.; }
    let ctx = relu(n.context.run(&[&t.mean[..], &t.scalars, &w].concat()));
    let mut bias = n.bias.run(&ctx);
    // near what was already placed this turn
    let mut near: Vec<Option<Cell>> = vec![None; N];
    // `placed` has a bias in the network: it is folded into the slot bias
    if slot > 0 { for j in 0..C { bias[j] += n.placed[25][j]; } }
    for &c in placed { for p in 0..25 { let i = (c + 2 * W + 2).wrapping_sub(p / 5 * W + p % 5); if i < N && b.kind[i] > 0 { let m = near[i].get_or_insert(ZERO); for j in 0..C { m[j] += n.placed[p][j]; } } } }
    let (a, z) = if slot == 3 { (&n.hit_a, &n.hit_b) } else { (&n.place_a, &n.place_b) };
    let none = n.none.run(&ctx)[slot / 3];
    let mut out = vec![0f32; N];
    unsafe { last(a, z, &t.y, &bias, &near, &b.cells, &mut out); }
    if slot < 3 { return (out, none); }
    let mut by = vec![0f32; 64];
    for r in 0..b.regions { by[r] = b.inside[r].iter().map(|&c| out[c]).sum::<f32>() / b.inside[r].len() as f32; }
    (by, none)
}
