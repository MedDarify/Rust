use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{mpsc, Arc, Barrier, Condvar, Mutex, RwLock};
use std::thread;
use std::time::Duration;

fn main() {
    // 1. Spawning Threads & JoinHandle (waiting for completion and getting return values)
    let handle = thread::spawn(|| {
        let mut sum = 0;
        for i in 1..=5 {
            sum += i;
            thread::sleep(Duration::from_millis(10));
        }
        sum
    });

    println!("[1] Main thread working while spawned thread runs...");
    let result = handle.join().expect("Spawned thread panicked");
    println!("[1] Spawned thread returned sum = {}", result);

    // 2. `move` Closures (transferring ownership of data into a thread)
    let items = vec![10, 20, 30];
    let move_handle = thread::spawn(move || {
        println!("[2] Owned vector inside thread: {:?}", items);
        items.iter().sum::<i32>()
    });
    println!("[2] Total from moved vec = {}", move_handle.join().unwrap());

    // 3. Thread Builder (custom thread name & stack size) & Thread Panics
    let builder_handle = thread::Builder::new()
        .name(String::from("worker-alpha"))
        .stack_size(2 * 1024 * 1024)
        .spawn(|| {
            let current = thread::current();
            println!(
                "[3] Running in named thread: {:?} (id: {:?})",
                current.name(),
                current.id()
            );
        })
        .expect("Failed to spawn named thread");
    builder_handle.join().unwrap();

    // 4. Message Passing with `mpsc` (Multiple Producer, Single Consumer)
    let (tx, rx) = mpsc::channel();
    for producer_id in 0..3 {
        let tx_clone = tx.clone();
        thread::spawn(move || {
            let msg = format!("Message from producer {}", producer_id);
            tx_clone.send(msg).unwrap();
        });
    }
    drop(tx); // Drop original sender so `rx` knows when all senders are closed

    for received in rx {
        println!("[4] Received via channel: {}", received);
    }

    // 5. Synchronous Bounded Channel (`sync_channel`)
    let (sync_tx, sync_rx) = mpsc::sync_channel(1);
    thread::spawn(move || {
        sync_tx.send("First bounded item").unwrap();
        sync_tx.send("Second bounded item").unwrap();
    });
    println!("[5] Sync channel 1: {}", sync_rx.recv().unwrap());
    println!("[5] Sync channel 2: {}", sync_rx.recv().unwrap());

    // 6. Shared-State Concurrency with `Arc<Mutex<T>>`
    let counter = Arc::new(Mutex::new(0));
    let mut mutex_handles = Vec::new();

    for _ in 0..5 {
        let counter_ref = Arc::clone(&counter);
        mutex_handles.push(thread::spawn(move || {
            let mut num = counter_ref.lock().unwrap();
            *num += 1;
        }));
    }

    for h in mutex_handles {
        h.join().unwrap();
    }
    println!("[6] Final Arc<Mutex> counter = {}", *counter.lock().unwrap());

    // 7. Read-Write Lock (`Arc<RwLock<T>>`) — multiple concurrent readers, single writer
    let config = Arc::new(RwLock::new(String::from("v1.0")));
    {
        let r1 = config.read().unwrap();
        let r2 = config.read().unwrap();
        println!("[7] Concurrent readers see: {} & {}", *r1, *r2);
    }
    {
        let mut w = config.write().unwrap();
        *w = String::from("v2.0");
    }
    println!("[7] After write lock: {}", *config.read().unwrap());

    // 8. Lock-Free Atomics (`Arc<AtomicUsize>`)
    let atomic_hits = Arc::new(AtomicUsize::new(0));
    let mut atomic_handles = Vec::new();

    for _ in 0..4 {
        let hits = Arc::clone(&atomic_hits);
        atomic_handles.push(thread::spawn(move || {
            hits.fetch_add(1, Ordering::SeqCst);
        }));
    }
    for h in atomic_handles {
        h.join().unwrap();
    }
    println!("[8] Atomic hits = {}", atomic_hits.load(Ordering::SeqCst));

    // 9. Synchronization with `Barrier` & `Condvar`
    let barrier = Arc::new(Barrier::new(3));
    let mut barrier_handles = Vec::new();

    for id in 0..3 {
        let b = Arc::clone(&barrier);
        barrier_handles.push(thread::spawn(move || {
            println!("[9] Thread {} reached barrier", id);
            b.wait();
            println!("[9] Thread {} passed barrier", id);
        }));
    }
    for h in barrier_handles {
        h.join().unwrap();
    }

    let pair = Arc::new((Mutex::new(false), Condvar::new()));
    let pair_clone = Arc::clone(&pair);

    thread::spawn(move || {
        thread::sleep(Duration::from_millis(20));
        let (lock, cvar) = &*pair_clone;
        let mut ready = lock.lock().unwrap();
        *ready = true;
        cvar.notify_one();
    });

    let (lock, cvar) = &*pair;
    let mut ready = lock.lock().unwrap();
    while !*ready {
        ready = cvar.wait(ready).unwrap();
    }
    println!("[9] Condvar signaled: ready = {}", *ready);

    // 10. Scoped Threads (`thread::scope`) — borrowing stack data safely without `Arc` or `'static`
    let local_data = vec![1, 2, 3, 4];
    let mut multiplier = 10;

    thread::scope(|s| {
        s.spawn(|| {
            println!("[10] Scoped thread borrowing local_data: {:?}", local_data);
        });
        s.spawn(|| {
            multiplier *= 2;
        });
    });

    println!(
        "[10] After scope: local_data = {:?}, multiplier = {}",
        local_data, multiplier
    );
}