#!/bin/zsh
# profile.sh   counts the work inside the simulations of src/bin/bot.rs
python3 - <<'P'
s=open('src/bin/bot.rs').read()
s=s.replace("struct Rng(u32);","struct Rng(u32);\nstatic N: [std::sync::atomic::AtomicUsize; 5] = [const { std::sync::atomic::AtomicUsize::new(0) }; 5];\nfn tick(i: usize, v: usize) { N[i].fetch_add(v, std::sync::atomic::Ordering::Relaxed); }\nstruct Clock(Instant);\nimpl Drop for Clock { fn drop(&mut self) { tick(4, self.0.elapsed().as_nanos() as usize); } }",1)
s=s.replace("if h == hash { return v; }","tick(0, 1); if h == hash { return v; } tick(1, 1);")
s=s.replace("if slot.0 != s.hash {","tick(2, 1); if slot.0 != s.hash { tick(3, 1);")
s=s.replace("impl FnMut(i32, u64)) {","impl FnMut(i32, u64)) {\n        let _clock = Clock(Instant::now());",1)
s=s.replace("        let start = self.sim();","        for n in &N { n.store(0, std::sync::atomic::Ordering::Relaxed); } let from = self.ms();\n        let start = self.sim();",1)
s=s.replace('if self.p.STATS > 0.0 { eprintln!("turn','if self.p.STATS > 0.0 { let v: Vec<usize> = N.iter().map(|n| n.load(std::sync::atomic::Ordering::Relaxed)).collect(); eprintln!("calc {} {count} {} {} {} {} {} {}", self.turn, v[0], v[1], v[2], v[3], v[4] / 1000, ((self.ms() - from) * 1000.0) as i32); eprintln!("turn')
open('src/bin/prof.rs','w').write(s)
P
cargo build --release --bin prof 2>&1 | \grep -E "^error" -A9
THREADS=1 ./target/release/arena "env V=STATS=1,SIM_MS=10,HIT_MS=5,$1 target/release/prof" bin/v0 6 5 2>&1 | awk '/^calc/{k=int(($2-1)/8);if(k>5)next;n[k]++;for(i=3;i<=9;i++)a[k,i]+=$i} END{for(k=0;k<=5;k++)if(n[k])printf "turns %d+: sims %d | incomes/sim %.1f missed %.1f flows/sim %.1f missed %.1f | per calc %.2f us, calc share %.0f%%, per sim %.0f us\n",k*8+1,a[k,3]/n[k],a[k,4]/a[k,3],a[k,5]/a[k,3],a[k,6]/a[k,3],a[k,7]/a[k,3],a[k,8]/(a[k,5]+a[k,7]),100*a[k,8]/a[k,9],a[k,9]/a[k,3]}'
