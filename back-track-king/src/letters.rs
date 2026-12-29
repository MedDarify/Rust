/// Two weights in every letter, seven bits each; each row of a layer has its own size
fn weights() -> Vec<f32> {
    let mut v = vec![];
    for c in LETTERS.chars() { let n = c as i32 - 0x4E00; v.push(n / 128 - 64); v.push(n % 128 - 64); }
    let sizes: Vec<f32> = SIZES.chars().map(|c| 2f32.powf((c as i32 - 0x4E00) as f32 / 400. - 20.)).collect();
    // rows of the layers in the order of the file: (rows, numbers in a row, times)
    let c = C;
    let mut plan = vec![];
    let mut layer = |rows: usize, row: usize| { for _ in 0..rows { plan.push(row); } plan.push(rows); };
    layer(c, PLANES * 9);
    for _ in 0..2 * BLOCKS { layer(c, c * 9); }
    for _ in 0..2 { layer(8, c * 9); }
    for _ in 0..2 { layer(c, 8); }
    for _ in 0..2 { layer(c, c); }
    layer(c, c + SCALARS + 4); layer(c, c + SCALARS); layer(c, c); layer(c, c * 9); layer(c, 25);
    for _ in 0..2 { layer(16, c); layer(1, 16); }
    layer(2, c); layer(64, 2 * c + SCALARS); layer(1, 64);
    let mut out = vec![];
    for (n, s) in plan.iter().zip(&sizes) { for _ in 0..*n { out.push(v[out.len()] as f32 * s / 63.); } }
    assert_eq!(plan.len(), sizes.len());
    out
}
