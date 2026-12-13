// FastNoiseLite's own Rust port behind raw exports, for a benchmark only:
// one configured noise, asked a point at a time (as the site's closures ask)
// or a whole buffer at once (as a port that moved the leaf's loop would).
use fastnoise_lite::{FastNoiseLite, FractalType, NoiseType};
static mut N: Option<FastNoiseLite> = None;
static mut BUF: [f64; 3 * 65536] = [0.0; 3 * 65536];
static mut OUT: [f64; 65536] = [0.0; 65536];

#[no_mangle] pub extern "C" fn buf_ptr() -> *mut f64 { unsafe { core::ptr::addr_of_mut!(BUF) as *mut f64 } }
#[no_mangle] pub extern "C" fn out_ptr() -> *mut f64 { unsafe { core::ptr::addr_of_mut!(OUT) as *mut f64 } }

#[no_mangle]
pub extern "C" fn setup(seed: i32, kind: i32, freq: f64, octaves: i32) {
    let mut n = FastNoiseLite::with_seed(seed);
    n.set_noise_type(Some(match kind { 0 => NoiseType::OpenSimplex2, 1 => NoiseType::Cellular, _ => NoiseType::Perlin }));
    n.set_frequency(Some(freq as f32));
    n.set_fractal_type(Some(FractalType::FBm));
    n.set_fractal_octaves(Some(octaves));
    unsafe { N = Some(n); }
}
#[no_mangle] pub extern "C" fn get2(x: f64, y: f64) -> f64 { unsafe { (*core::ptr::addr_of!(N)).as_ref().unwrap().get_noise_2d(x, y) as f64 } }
#[no_mangle] pub extern "C" fn get3(x: f64, y: f64, z: f64) -> f64 { unsafe { (*core::ptr::addr_of!(N)).as_ref().unwrap().get_noise_3d(x, y, z) as f64 } }
#[no_mangle]
pub extern "C" fn fill3(count: u32) {
    unsafe {
        let n = (*core::ptr::addr_of!(N)).as_ref().unwrap();
        let b = &*core::ptr::addr_of!(BUF); let o = &mut *core::ptr::addr_of_mut!(OUT);
        for i in 0..count as usize { o[i] = n.get_noise_3d(b[3 * i], b[3 * i + 1], b[3 * i + 2]) as f64; }
    }
}
