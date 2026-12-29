//! The fast network must give the numbers of the plain one
use btk::{engine::*, map::*};
mod old { use btk::engine::*; include!("../bin/nn-old.rs.txt"); }
#[test]
fn same() {
    let v: Vec<f32> = std::fs::read("bin/n100.bin").unwrap().chunks(4).map(|b| f32::from_le_bytes(b.try_into().unwrap())).collect();
    let (a, b) = (old::Net::new(&v), btk::nn::Net::new(&v));
    let mut worst = [0f32; 5]; let mut looks = 0;
    for seed in 1..60 {
        let m = Map::new(&mut Rng(seed)); let bd = Board::new(m.w, m.h, &m.region, &m.kind, &m.towns);
        let mut s = State::new(); let mut r = Rng(seed + 900);
        for turn in 0..40 {
            let mv = std::array::from_fn(|_| Move { cells: std::array::from_fn(|_| bd.cells[r.below(bd.cells.len())]), hit: Some(r.below(bd.regions) as u8) });
            if !s.play(&bd, &mv) { break; }
            if turn % 8 != 3 { continue; }
            let look = Look::new(&bd, &s); looks += 1;
            for me in 0..2 {
                let (x, y) = (a.trunk(&bd, &look, me), b.trunk(&bd, &look, me));
                worst[4] = worst[4].max((x.value - y.value).abs());
                for slot in 0..4 {
                    let placed: Vec<usize> = (0..slot).map(|k| bd.cells[(k * 37 + turn) % bd.cells.len()]).collect();
                    let (p, q) = (a.head(&bd, &x, slot, 2, &placed), b.head(&bd, &y, slot, 2, &placed));
                    let w = p.0.iter().zip(&q.0).map(|(a, b)| (a - b).abs()).fold((p.1 - q.1).abs(), f32::max);
                    worst[slot] = worst[slot].max(w);
                }
            }
        }
    }
    println!("{looks} boards, biggest difference: decisions {:?}, value {}", &worst[..4], worst[4]);
    assert!(looks > 100 && worst.iter().all(|&w| w < 0.01));
}
