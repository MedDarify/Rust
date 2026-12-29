//! Many games at once, for the training program (called from Python).
pub mod map;
pub mod engine;
pub mod nn { use crate::engine::*; include!("nn.rs"); }
use engine::*;
use map::{Map, Rng};
use std::sync::Arc;

struct Seat { board: Arc<Board>, state: State, look: Option<Look>, rng: Rng, game: usize }
struct Record { board: Arc<Board>, moves: Vec<[Move; 2]> }
pub struct Env { seats: Vec<Seat>, records: Vec<Record>, threads: usize }

fn fresh(rng: &mut Rng) -> Arc<Board> { let m = Map::new(rng); Arc::new(Board::new(m.w, m.h, &m.region, &m.kind, &m.towns)) }

impl Env {
    fn each(&mut self, f: impl Fn(usize, &mut Seat, &[Record]) + Sync) {
        let size = self.seats.len().div_ceil(self.threads);
        let (records, f) = (&self.records, &f);
        std::thread::scope(|s| for (k, part) in self.seats.chunks_mut(size).enumerate() { s.spawn(move || for (i, seat) in part.iter_mut().enumerate() { f(k * size + i, seat, records) }); });
    }
}
#[derive(Clone, Copy)]
struct Out<T>(*mut T);
unsafe impl<T> Sync for Out<T> {}
unsafe impl<T> Send for Out<T> {}
impl<T> Out<T> { fn part(&self, i: usize, n: usize) -> &'static mut [T] { unsafe { std::slice::from_raw_parts_mut(self.0.add(i * n), n) } } }

/// `file` = a log of the arena (may be empty): then the games follow the recorded moves.
#[no_mangle]
pub extern "C" fn env_new(n: usize, seed: u64, threads: usize, file: *const std::ffi::c_char) -> *mut Env {
    let file = unsafe { std::ffi::CStr::from_ptr(file) }.to_str().unwrap();
    let mut records = vec![];
    if !file.is_empty() { for line in std::fs::read_to_string(file).unwrap().lines() {
        let mut v = line.split(' ').map(|x| x.parse::<i32>().unwrap());
        let mut g = || v.next().unwrap();
        let (w, h) = (g() as usize, g() as usize);
        let (mut region, mut kind) = (vec![], vec![]);
        for _ in 0..w * h { region.push(g() as usize); kind.push(g() as u8); }
        let towns: Vec<_> = (0..g()).map(|_| { let c = g() as usize; let n = g(); (c, (0..n).map(|_| g() as usize).collect()) }).collect();
        let at = |c: i32| if c < 0 { 0 } else { (c as usize / w + 1) * W + c as usize % w + 1 };
        let moves = (0..g()).map(|_| std::array::from_fn(|_| { let cells = std::array::from_fn(|_| at(g())); let r = g(); Move { cells, hit: (r >= 0).then_some(r as u8) } })).collect();
        records.push(Record { board: Arc::new(Board::new(w, h, &region, &kind, &towns)), moves });
    } }
    let mut rng = Rng(seed);
    let seats = (0..n).map(|_| { let mut r = Rng(rng.next()); Seat { board: fresh(&mut r), state: State::new(), look: None, rng: r, game: usize::MAX } }).collect();
    let mut e = Env { seats, records, threads };
    // Records start in the middle, so a batch holds every moment of the game
    e.each(|_, s, records| if !records.is_empty() { s.game = s.rng.below(records.len()); let r = &records[s.game]; s.board = r.board.clone(); for t in 0..s.rng.below(r.moves.len()) { s.state.play(&s.board, &r.moves[t]); } });
    Box::into_raw(Box::new(e))
}
#[no_mangle]
pub extern "C" fn env_free(e: *mut Env) { unsafe { drop(Box::from_raw(e)) } }
#[no_mangle]
pub extern "C" fn env_records(e: *mut Env) -> usize { unsafe { &*e }.records.iter().map(|r| r.moves.len()).sum() }

/// For each game two views: planes u8 [2, PLANES, 600], scalars f32 [2, SCALARS], paint u8 [600] (0 = not possible),
/// region u8 [600] (63 = outside), hits u8 [64], teacher i16 [2, 4] (recorded move of this turn, -1 = none).
#[no_mangle]
pub extern "C" fn env_look(e: *mut Env, planes: *mut u8, scalars: *mut f32, paint: *mut u8, region: *mut u8, hits: *mut u8, teacher: *mut i16) {
    let (planes, scalars, paint, region, hits, teacher) = (Out(planes), Out(scalars), Out(paint), Out(region), Out(hits), Out(teacher));
    unsafe { &mut *e }.each(|i, s, records| {
        let (planes, scalars, paint, region, hits, teacher) = (&planes, &scalars, &paint, &region, &hits, &teacher);
        let b = &s.board;
        let look = Look::new(b, &s.state);
        for me in 0..2 { look.write(b, me, planes.part(2 * i + me, PLANES * 600), scalars.part(2 * i + me, SCALARS)); }
        s.look = None;
        let (pa, re, hi) = (paint.part(i, 600), region.part(i, 600), hits.part(i, 64));
        pa.fill(0); re.fill(63);
        for &c in &b.cells { let d = Board::dot(c); re[d] = b.region[c]; if s.state.free(b, c) { pa[d] = b.kind[c]; } }
        for r in 0..64 { hi[r] = s.state.hittable(b, r) as u8; }
        if s.game != usize::MAX { let m = &records[s.game].moves[s.state.turn]; for me in 0..2 { let t = teacher.part(2 * i + me, 4); for k in 0..3 { t[k] = if m[me].cells[k] == 0 { -1 } else { Board::dot(m[me].cells[k]) as i16 }; } t[3] = m[me].hit.map_or(-1, |r| r as i16); } }
    });
}

/// actions i16 [n, 2, 4]: three cells and a region, -1 = nothing. gap f32 [n]: income of seat 0 minus seat 1.
/// done f32 [n]: 0 = goes on, else 1 (end). result f32 [n]: final score gap when done. turns i32 [n].
#[no_mangle]
pub extern "C" fn env_step(e: *mut Env, actions: *mut i16, gap: *mut f32, done: *mut f32, result: *mut f32, turns: *mut i32) {
    let (actions, gap, done, result, turns) = (Out(actions), Out(gap), Out(done), Out(result), Out(turns));
    unsafe { &mut *e }.each(|i, s, records| {
        let (actions, gap, done, result, turns) = (&actions, &gap, &done, &result, &turns);
        let a = actions.part(i, 8);
        let recorded = s.game != usize::MAX;
        let moves: [Move; 2] = if recorded { records[s.game].moves[s.state.turn] } else { std::array::from_fn(|p| Move { cells: std::array::from_fn(|k| { let v = a[p * 4 + k]; if v < 0 { 0 } else { Board::cell(v as usize) } }), hit: (a[p * 4 + 3] >= 0).then(|| a[p * 4 + 3] as u8) }) };
        let mut on = s.state.play(&s.board, &moves);
        if recorded { on = s.state.turn < records[s.game].moves.len(); }
        gap.part(i, 1)[0] = (s.state.income[0] - s.state.income[1]) as f32;
        done.part(i, 1)[0] = !on as u8 as f32;
        turns.part(i, 1)[0] = s.state.turn as i32;
        if !on {
            result.part(i, 1)[0] = (s.state.score[0] - s.state.score[1]) as f32;
            s.state = State::new();
            if recorded { s.game = s.rng.below(records.len()); s.board = records[s.game].board.clone(); } else { s.board = fresh(&mut s.rng); }
        }
    });
}
