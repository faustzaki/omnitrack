// Membuat gambar tema Tinta: node scripts/render-tinta.js
// Ular digambar per sel lalu diubah jadi satu warna dengan dither Bayer. Tiap sel dibesarkan
// di sini (bukan di HP) supaya tepinya tetap tajam.
const sharp = require('sharp');

const DENSITY = 2; // berkas @2x
const INK = [12, 12, 12];
const PAPER = [236, 236, 234];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

const inside = (poly, x, y) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
};
const edge = (poly, x, y) => Math.min(...poly.map(([ax, ay], i) => {
  const [bx, by] = poly[(i + 1) % poly.length];
  const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(x - ax - k * (bx - ax), y - ay - k * (by - ay));
}));

// Kepala menghadap kanan, satuannya jari-jari leher; y ke atas. Rahang berputar di sekitar (0, 0).
const UPPER = [[-1.1, 0.7], [-0.7, 1.25], [0.3, 1.45], [1.2, 1.5], [1.75, 1.15], [2.7, 0.95], [3.35, 0.7], [3.6, 0.25], [3.4, -0.05], [2.2, 0.1], [1, -0.05], [0, -0.15], [-1, -0.3]];
const LOWER = [[-1, 0.3], [0, 0], [1.1, -0.2], [2.4, -0.1], [3.2, 0.1], [3.3, -0.2], [2.7, -0.6], [1.3, -0.85], [0, -1.15], [-1, -0.95]];
const HORNS = [[[0.5, 1.3], [-0.35, 1.2], [-1.9, 2.25]], [[-0.4, 1.2], [-0.95, 0.7], [-2.1, 1.35]]];
const EYE = [[0.55, 1.15], [1.0, 1.12], [2.05, 0.68], [1.6, 0.42], [0.95, 0.5]];
const TOP_TEETH = [[[3.3, 0.1], [2.75, 0.1], [2.65, -1.45]], [[2.45, 0.1], [2.15, 0.1], [2.2, -0.45]], [[1.95, 0.05], [1.65, 0.05], [1.7, -0.4]], [[1.45, 0], [1.15, 0], [1.2, -0.35]]];
const LOW_TEETH = [[[3.1, 0], [2.65, -0.1], [2.75, 0.85]], [[2.4, -0.1], [2.1, -0.1], [2.15, 0.35]], [[1.85, -0.15], [1.55, -0.15], [1.6, 0.3]]];

/** Gelap 0..1 untuk satu titik kepala, atau null di luar kepala. */
function head(x, y, open, flip, light) {
  if (flip) y = -y;
  const turn = (a) => [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)];
  const up = open * 0.45;
  const low = -open * 0.55;
  const [ux, uy] = turn(up);
  const [lx, ly] = turn(low);
  if (inside(EYE, ux, uy)) return Math.abs(ux - 1.3) < 0.11 ? 1 : 0;
  if (inside(UPPER, ux, uy)) {
    const nostril = Math.hypot(ux - 3.1, uy - 0.5) < 0.13;
    // Alis tebal di atas mata membuat tatapannya marah.
    if (nostril || edge(EYE, ux, uy) < 0.2 || edge(UPPER, ux, uy) < 0.12) return 1;
    return (light ? 0.16 : 0.42) + 0.4 * Math.max(0, 0.6 - uy) + 0.22 * Math.sin(ux * 7) * Math.cos(uy * 8);
  }
  if (HORNS.some((h) => inside(h, ux, uy))) return HORNS.some((h) => inside(h, ux, uy) && edge(h, ux, uy) < 0.09) ? 1 : 0.15;
  if (open > 0.2) {
    // Bergaris tepi, supaya taring putih tetap terlihat di atas kertas.
    if (TOP_TEETH.some((t) => inside(t, ux, uy)) || LOW_TEETH.some((t) => inside(t, lx, ly))) return 0;
    if (!light && (edge(TOP_TEETH[0], ux, uy) < 0.13 || edge(LOW_TEETH[0], lx, ly) < 0.13)) return 1;
  }
  if (inside(LOWER, lx, ly)) return edge(LOWER, lx, ly) < 0.12 ? 1 : (light ? 0.35 : 0.6) - 0.25 * ly;
  // Lidah bercabang, menjulur dari dalam mulut.
  const mid = 0.22 * Math.sin(x * 2.4);
  const tongue = x > 1.3 && x < 5 && Math.abs(Math.abs(y - mid) - Math.max(0, x - 4) * 0.5) < 0.13;
  // Rongga mulut hitam pekat sampai ke ujung rahang.
  const angle = Math.atan2(y, x);
  if (x > 0 && angle < up && angle > low && Math.hypot(x, y) < 2.9) return tongue ? 0.3 : 1;
  return tongue ? (open > 0 ? 0.99 : 0.5) : null;
}

/** Ular di sepanjang `path`, dari awal sampai bagian `progress`. Hasil: gelap per sel, null = kosong. */
function serpent(w, h, path, radius, progress, open, flip, light) {
  // Kepala lebih besar dari lehernya; di kartu saldo dilebihkan supaya tetap terbaca.
  const big = light ? 1.5 : 1.3;
  const pts = [[...path(0), 0]];
  for (let i = 1; i <= 1500; i++) {
    const [x, y] = path(i / 1500);
    const [px, py, ps] = pts[pts.length - 1];
    pts.push([x, y, ps + Math.hypot(x - px, y - py)]);
  }
  const total = pts[pts.length - 1][2];
  const body = pts.filter((p) => p[2] <= total * progress);
  const tip = body[body.length - 1];
  const back = body[Math.max(0, body.length - 14)];
  const a = body.length > 1 ? Math.atan2(tip[1] - back[1], tip[0] - back[0]) : 0;
  const grid = new Array(w * h).fill(null);
  for (let cy = 0; cy < h; cy++) {
    for (let cx = 0; cx < w; cx++) {
      const x = cx + 0.5;
      const y = cy + 0.5;
      const dx = (x - tip[0]) / (radius * big);
      const dy = (y - tip[1]) / (radius * big);
      let dark = head(dx * Math.cos(a) + dy * Math.sin(a), -(-dx * Math.sin(a) + dy * Math.cos(a)), open, flip, light);
      if (dark === null) {
        let best = Infinity;
        let at = 0;
        for (let i = 0; i < body.length; i++) {
          const d = (body[i][0] - x) ** 2 + (body[i][1] - y) ** 2;
          if (d < best) [best, at] = [d, i];
        }
        const p = body[at];
        const left = tip[2] - p[2];
        // Leher menyempit sebelum kepala.
        const d = Math.sqrt(best) / (radius * (0.8 + 0.2 * Math.min(1, left / (radius * 3))));
        if (d <= 1.55) {
          const q = body[Math.min(body.length - 1, at + 1)];
          const o = body[Math.max(0, at - 1)];
          const side = Math.sign((q[0] - o[0]) * (y - p[1]) - (q[1] - o[1]) * (x - p[0])) * d;
          const back = flip ? side : -side;
          if (d <= 1) {
            // Sisik belah ketupat dengan tepi gelap; perutnya beruas.
            const u = p[2] / (radius * 0.42);
            const v = side * 3.2;
            const cell = Math.max(Math.abs(((u + v) % 2 + 2) % 2 - 1), Math.abs(((u - v) % 2 + 2) % 2 - 1));
            const belly = back < -0.55;
            const rib = Math.abs((p[2] / (radius * 0.3)) % 2 - 1) > 0.6 ? 0.75 : 0.1;
            dark = d > 1 - 1.1 / radius ? 1 : belly ? rib : (light ? 0.5 : 0.34) + 0.3 * back + 0.42 * cell ** 3;
          } else if (back > 0 && left > radius * 1.4) {
            // Duri punggung yang condong ke ekor.
            const saw = (p[2] / (radius * 0.85)) % 1;
            if (d < 1 + 0.55 * (1 - saw)) dark = light ? 0.2 : 1;
          }
        }
      }
      grid[cy * w + cx] = dark;
    }
  }
  return grid;
}

/** `cell`: ukuran satu sel dalam dp. `light`: untuk di atas hitam, jadi yang digambar bagian terangnya. */
function save(name, cell, w, h, frames, light) {
  const k = cell * DENSITY;
  const color = light ? PAPER : INK;
  const out = Buffer.alloc(w * k * h * frames.length * k * 4);
  frames.forEach((grid, f) => {
    for (let y = 0; y < h * k; y++) {
      for (let x = 0; x < w * k; x++) {
        const cx = Math.floor(x / k);
        const cy = Math.floor(y / k);
        const v = grid[cy * w + cx];
        if (v === null) continue;
        const inked = v > BAYER[(cy % 4) * 4 + (cx % 4)];
        // Garis tepi hilang di atas hitam, jadi di sana dibiarkan terang.
        if (light ? v >= 1 || inked : !inked) continue;
        out.set([...color, 255], ((f * h * k + y) * w * k + x) * 4);
      }
    }
  });
  sharp(out, { raw: { width: w * k, height: h * k * frames.length, channels: 4 } })
    .png({ palette: true, colours: 2, compressionLevel: 9 })
    .toFile(`${__dirname}/../assets/${name}@${DENSITY}x.png`)
    .then((i) => console.log(name, i.width / DENSITY, i.height / DENSITY, i.size));
}

// Latar: turun dari kanan atas, berkelok, kepala di kiri bawah.
const W = 130;
const H = 250;
save('tinta-serpent', 3, W, H, [serpent(W, H, (t) => [66 + 44 * Math.cos(t * 7.6), -12 + t * 200], 12, 1, 1, true)]);

// Kartu saldo: merayap dari kiri; ukuran dan jumlah langkahnya dipakai di Backdrop.tsx (Crawl).
const crawl = (t) => [-12 + t * 108, 30 + 4.5 * Math.sin(t * 9.2 + 0.4)];
const steps = [0.02, 0.14, 0.26, 0.37, 0.48, 0.58, 0.67, 0.75, 0.82, 0.88, 0.93, 0.97, 1, 1, 1, 1];
save('tinta-crawl', 2, 150, 44, steps.map((p, i) => serpent(150, 44, crawl, 7.5, p, [0, 0.35, 0.7, 1][i - 12] ?? 0, false, true)), true);

// Papan catur 3 dp untuk layar gelap dan bidang abu-abu.
const N = 16;
save('tinta-dither', 3, N, N, [Array.from({ length: N * N }, (_, i) => ((i % N) + Math.floor(i / N)) % 2 ? null : 1)]);
