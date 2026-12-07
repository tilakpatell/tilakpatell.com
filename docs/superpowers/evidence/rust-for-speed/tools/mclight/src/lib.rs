// A line-for-line port of src/components/minecraft/rules/light.js's lightRegion,
// for a benchmark only. Raw exports, no wasm-bindgen: the JS writes the nine
// chunks' ids into `ids_ptr()` (9 × 65536, grid order gz*3+gx; a missing one
// all zero), sets OPACITY/EMIT tables, calls `light()`, reads 9 × 65536 out.
#![no_std]
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! { loop {} }

const M: usize = 14;
const P: usize = 16 + 2 * M;
const LAYER: usize = P * P;
const N: usize = LAYER * 256;

static mut IDS: [u8; 9 * 65536] = [0; 9 * 65536];
static mut OUT: [u8; 9 * 65536] = [0; 9 * 65536];
static mut OPACITY: [u8; 256] = [0; 256];
static mut EMIT: [u8; 256] = [0; 256];
static mut OP: [u8; N] = [0; N];
static mut SKY: [u8; N] = [0; N];
static mut BLK: [u8; N] = [0; N];
static mut QUEUE: [u32; N] = [0; N];

#[no_mangle] pub extern "C" fn ids_ptr() -> *mut u8 { unsafe { core::ptr::addr_of_mut!(IDS) as *mut u8 } }
#[no_mangle] pub extern "C" fn out_ptr() -> *mut u8 { unsafe { core::ptr::addr_of_mut!(OUT) as *mut u8 } }
#[no_mangle] pub extern "C" fn opacity_ptr() -> *mut u8 { unsafe { core::ptr::addr_of_mut!(OPACITY) as *mut u8 } }
#[no_mangle] pub extern "C" fn emit_ptr() -> *mut u8 { unsafe { core::ptr::addr_of_mut!(EMIT) as *mut u8 } }

#[inline(always)]
fn spread(arr: &mut [u8; N], op: &[u8; N], queue: &mut [u32; N], mut tail: usize) {
    let mut head = 0usize;
    while head < tail {
        let p = queue[head] as usize; head += 1;
        let l = arr[p];
        if l <= 1 { continue; }
        let px = p % P;
        let pz = (p / P) % P;
        let y = p / LAYER;
        macro_rules! next { ($q:expr) => {{
            let q = $q; let o = op[q];
            if o < 15 {
                let nl = l.wrapping_sub(if o > 1 { o } else { 1 });
                if nl > arr[q] && l > (if o > 1 { o } else { 1 }) { arr[q] = nl; queue[tail] = q as u32; tail += 1; }
            }
        }}}
        if px > 0 { next!(p - 1); }
        if px < P - 1 { next!(p + 1); }
        if pz > 0 { next!(p - P); }
        if pz < P - 1 { next!(p + P); }
        if y > 0 { next!(p - LAYER); }
        if y < 255 { next!(p + LAYER); }
    }
}

#[no_mangle]
pub extern "C" fn light(present: u32) {
    unsafe {
        let ids = &*core::ptr::addr_of!(IDS);
        let out = &mut *core::ptr::addr_of_mut!(OUT);
        let opacity = &*core::ptr::addr_of!(OPACITY);
        let emit = &*core::ptr::addr_of!(EMIT);
        let op = &mut *core::ptr::addr_of_mut!(OP);
        let sky = &mut *core::ptr::addr_of_mut!(SKY);
        let blk = &mut *core::ptr::addr_of_mut!(BLK);
        let queue = &mut *core::ptr::addr_of_mut!(QUEUE);
        blk.fill(0);
        let mut tail = 0usize;
        let mut reach = 0usize;
        for pz in 0..P { for px in 0..P {
            let wx = px as i32 - M as i32; let wz = pz as i32 - M as i32;
            let gx = if wx < 0 { 0 } else if wx > 15 { 2 } else { 1 };
            let gz = if wz < 0 { 0 } else if wz > 15 { 2 } else { 1 };
            let g = (gz * 3 + gx) as usize;
            let has = present & (1 << g) != 0;
            let lx = (wx - (gx - 1) * 16) as usize; let lz = (wz - (gz - 1) * 16) as usize;
            let col = lz * 16 + lx;
            let base = g * 65536;
            let mut level: u8 = 15;
            for y in (0..256usize).rev() {
                let p = (y * P + pz) * P + px;
                let id = if has { ids[base + y * 256 + col] } else { 0 } as usize;
                let o = opacity[id];
                op[p] = o;
                let e = emit[id];
                if e != 0 { blk[p] = e; queue[tail] = p as u32; tail += 1; }
                if o >= 15 { level = 0; }
                else if !(level == 15 && o == 0) { let d = if o > 1 { o } else { 1 }; level = level.saturating_sub(d); }
                sky[p] = level;
                if level < 15 && reach < y + 1 { reach = y + 1; }
            }
        }}
        spread(blk, op, queue, tail);
        tail = 0;
        let top = if reach < 255 { reach } else { 255 };
        for y in 0..=top { for pz in 0..P { for px in 0..P {
            let p = (y * P + pz) * P + px;
            let l = sky[p];
            if l <= 1 { continue; }
            if (px > 0 && sky[p - 1] < l - 1) || (px < P - 1 && sky[p + 1] < l - 1) || (pz > 0 && sky[p - P] < l - 1) || (pz < P - 1 && sky[p + P] < l - 1) || (y > 0 && sky[p - LAYER] < l - 1) {
                queue[tail] = p as u32; tail += 1;
            }
        }}}
        spread(sky, op, queue, tail);
        for gz in 0..3usize { for gx in 0..3usize {
            let o = &mut out[(gz * 3 + gx) * 65536..(gz * 3 + gx + 1) * 65536];
            for lz in 0..16i32 { for lx in 0..16i32 {
                let wx = lx + (gx as i32 - 1) * 16; let wz = lz + (gz as i32 - 1) * 16;
                if wx < -1 || wx > 16 || wz < -1 || wz > 16 { continue; }
                let px = (wx + M as i32) as usize; let pz = (wz + M as i32) as usize;
                for y in 0..256usize {
                    let p = (y * P + pz) * P + px;
                    o[(y * 16 + lz as usize) * 16 + lx as usize] = (sky[p] << 4) | blk[p];
                }
            }}
        }}
    }
}
