//! Random maps, made the way the official game makes them.
#[derive(Clone)]
pub struct Rng(pub u64);
impl Rng {
    pub fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E3779B97F4A7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58476D1CE4E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D049BB133111EB);
        z ^ (z >> 31)
    }
    pub fn below(&mut self, n: usize) -> usize { (self.next() % n as u64) as usize }
    pub fn unit(&mut self) -> f64 { (self.next() >> 11) as f64 / (1u64 << 53) as f64 }
    pub fn shuffle<T>(&mut self, v: &mut [T]) { for i in (1..v.len()).rev() { v.swap(i, self.below(i + 1)); } }
}

#[derive(Clone)]
pub struct Map { pub w: usize, pub h: usize, pub kind: Vec<u8>, pub region: Vec<usize>, pub regions: usize, pub towns: Vec<(usize, Vec<usize>)>, pub town_region: Vec<bool> }
const DIR: [(i32, i32); 4] = [(0, -1), (1, 0), (0, 1), (-1, 0)];
impl Map {
    pub fn near(&self, c: usize) -> impl Iterator<Item = usize> + '_ {
        let (x, y) = ((c % self.w) as i32, (c / self.w) as i32);
        DIR.iter().filter_map(move |d| { let (a, b) = (x + d.0, y + d.1); (a >= 0 && b >= 0 && a < self.w as i32 && b < self.h as i32).then(|| b as usize * self.w + a as usize) })
    }
    fn edge(&self, c: usize) -> bool { let (x, y) = (c % self.w, c / self.w); x == 0 || y == 0 || x == self.w - 1 || y == self.h - 1 }
    fn water_near(&self, c: usize, ignore: &[usize]) -> bool {
        let (x, y) = ((c % self.w) as i32, (c / self.w) as i32);
        for dy in -1..=1 { for dx in -1..=1 {
            let (a, b) = (x + dx, y + dy);
            if (dx, dy) == (0, 0) || a < 0 || b < 0 || a >= self.w as i32 || b >= self.h as i32 { continue; }
            let n = b as usize * self.w + a as usize;
            if self.kind[n] == 1 && !ignore.contains(&n) { return true; }
        } }
        false
    }
    pub fn new(rng: &mut Rng) -> Map {
        let h = 14 + rng.below(7);
        let w = (h as f64 * 1.5).round() as usize;
        let size = w * h;
        let mut m = Map { w, h, kind: vec![0; size], region: vec![usize::MAX; size], regions: 0, towns: vec![], town_region: vec![] };
        // Mountains
        for _ in 0..2.max((rng.unit() * size as f64 * 0.04).round() as usize) {
            let grow = 2 + rng.below(6);
            let free: Vec<usize> = (0..size).filter(|&c| m.kind[c] == 0).collect();
            let mut hill = vec![free[rng.below(free.len())]];
            m.kind[hill[0]] = 2;
            for _ in 0..grow {
                let mut next: Vec<usize> = hill.iter().flat_map(|&c| m.near(c).collect::<Vec<_>>()).filter(|&c| m.kind[c] == 0).collect();
                next.sort(); next.dedup();
                if next.is_empty() { break; }
                let c = next[rng.below(next.len())];
                m.kind[c] = 2; hill.push(c);
            }
        }
        // Rivers
        let mut left = (size as f64 * 0.07).round() as i32;
        let mut sources: Vec<usize> = (0..size).filter(|&c| m.edge(c) && !(c % w == 0 || c % w == w - 1) | !(c / w == 0 || c / w == h - 1) && m.kind[c] == 0).collect();
        rng.shuffle(&mut sources);
        sources.push((h / 2 + rng.below(2)) * w + w / 2);
        let mut first = true;
        while left > 0 {
            let Some(s) = sources.pop() else { break };
            if m.water_near(s, &[]) { continue; }
            let (x, y) = (s % w, s / w);
            let dir = if x == 0 { 1 } else if y == 0 { 2 } else if x == w - 1 { 3 } else if y == h - 1 { 0 } else { 9 };
            let mut open = std::collections::VecDeque::from([(s, vec![s], dir)]);
            let mut ends = vec![];
            m.kind[s] = 1; left -= 1;
            while let Some((c, past, dir)) = open.pop_front() {
                let start = past.len() == 1;
                if m.edge(c) && !start { ends.push(past); continue; }
                let tail = &past[past.len().saturating_sub(2)..];
                let next: Vec<usize> = m.near(c).filter(|&n| !m.water_near(n, tail) && m.kind[n] == 0 && (!start || !m.edge(n))).collect();
                if next.is_empty() { ends.push(past); continue; }
                let split = (left > 0 && next.len() >= 2 && rng.unit() <= 0.1) || first;
                first = false;
                let way = |n: usize| DIR.iter().position(|d| (c as i32 + d.0 + d.1 * w as i32) as usize == n).unwrap();
                let weight: Vec<f64> = next.iter().map(|&n| if way(n) == dir { 1.75 } else if dir < 4 && way(n) == (dir + 2) % 4 { 0.25 } else { 1.0 }).collect();
                let mut r = rng.unit() * weight.iter().sum::<f64>();
                let mut k = 0;
                while k + 1 < next.len() && r >= weight[k] { r -= weight[k]; k += 1; }
                let mut go = |m: &mut Map, n: usize, d: usize| { m.kind[n] = 1; let mut p = past.clone(); p.push(n); open.push_back((n, p, d)); };
                go(&mut m, next[k], if split { way(next[k]) } else { dir }); left -= 1;
                if split && next.len() > 1 {
                    let mut o = rng.below(next.len() - 1); if o >= k { o += 1; }
                    go(&mut m, next[o], way(next[o])); left -= 1;
                }
            }
            for r in ends { if r.len() < 3 { for c in r { m.kind[c] = 0; } } }
        }
        // Regions
        let each = h / 2;
        let n = 1.max(size / each);
        m.regions = n;
        let cols = (n as f64).sqrt().ceil() as usize;
        let rows = n.div_ceil(cols);
        let mut cells: Vec<Vec<usize>> = vec![];
        for i in 0..n {
            let (row, col) = (i / cols, i % cols);
            let per = if row == rows - 1 && n % cols != 0 { n % cols } else { cols };
            let x = ((col as f64 + 0.5) * w as f64 / per as f64) as usize;
            let y = ((row as f64 + 0.5) * h as f64 / rows as f64) as usize;
            m.region[y * w + x] = i; cells.push(vec![y * w + x]);
        }
        loop {
            let mut any = false;
            for i in 0..n {
                let mut next: Vec<usize> = cells[i].iter().flat_map(|&c| m.near(c).collect::<Vec<_>>()).filter(|&c| m.region[c] == usize::MAX).collect();
                next.sort(); next.dedup();
                if next.is_empty() { continue; }
                let c = next[rng.below(next.len())];
                m.region[c] = i; cells[i].push(c); any = true;
            }
            if !any { break; }
        }
        // Towns
        let want = 4.max(size / 50);
        let mut near_region = vec![vec![false; n]; n];
        for c in 0..size { for d in m.near(c).collect::<Vec<_>>() { near_region[m.region[c]][m.region[d]] = true; } }
        let far = |a: usize, b: usize| (a % w).abs_diff(b % w) + (a / w).abs_diff(b / w) >= 4;
        let mut order: Vec<usize> = (0..n).collect();
        rng.shuffle(&mut order);
        let mut banned = vec![false; n];
        let mut places: Vec<usize> = vec![];
        for pass in 0..2 { for &r in &order {
            if places.len() >= want || banned[r] { continue; }
            rng.shuffle(&mut cells[r]);
            if let Some(&c) = cells[r].iter().find(|&&c| places.iter().all(|&p| far(p, c)) && (pass == 1 || (m.kind[c] == 0 && !m.edge(c)))) {
                places.push(c);
                for o in 0..n { if near_region[r][o] { banned[o] = true; } }
            }
        } }
        m.town_region = vec![false; n];
        for &c in &places { m.kind[c] = 0; m.town_region[m.region[c]] = true; }
        let t = places.len();
        let mut wish: Vec<Vec<usize>> = (0..t).map(|i| {
            let mut o: Vec<usize> = (0..t).filter(|&j| j != i).collect();
            rng.shuffle(&mut o);
            let least = 3.min(o.len());
            let most = least.max(o.len().saturating_sub(4));
            o.truncate(least + rng.below(most - least + 1)); o.sort(); o
        }).collect();
        for i in 0..t { let keep: Vec<usize> = wish[i].iter().copied().filter(|&j| !wish[j].contains(&i)).collect(); wish[i] = keep; }
        m.towns = places.into_iter().zip(wish).collect();
        m
    }
}
