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

// Kepala menghadap kanan, satuannya jari-jari leher; y ke atas.
const UPPER = [[-1, 1], [0, 1.3], [1.1, 1.35], [2.4, 0.95], [3.3, 0.45], [3.4, 0], [2, -0.1], [0, -0.1], [-1, -0.2]];
const LOWER = [[-1, 0.2], [0, 0.05], [2, -0.1], [3.1, -0.15], [3, -0.5], [1.4, -0.9], [0, -1.05], [-1, -1]];
const FANGS = [[[2.9, 0.05], [2.45, 0.05], [2.75, -0.75]], [[2.1, 0], [1.75, 0], [1.95, -0.5]]];

/** Gelap 0..1 untuk satu titik kepala, atau null di luar kepala. */
function head(x, y, open, flip) {
  if (flip) y = -y;
  const turn = (a) => [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)];
  const [ux, uy] = turn(open * 0.35);
  const [lx, ly] = turn(-open * 0.65);
  const eye = Math.hypot(ux - 1.25, uy - 0.72);
  if (eye < 0.13) return 1;
  if (eye < 0.32) return 0;
  if (eye < 0.46) return 1;
  if (inside(UPPER, ux, uy)) return edge(UPPER, ux, uy) < 0.13 ? 1 : 0.3 + 0.35 * Math.max(0, 0.7 - uy) + 0.2 * Math.max(0, 1 - ux);
  if (open > 0.3 && FANGS.some((f) => inside(f, ux, uy))) return 0;
  if (inside(LOWER, lx, ly)) return edge(LOWER, lx, ly) < 0.13 ? 1 : 0.55 - 0.3 * ly;
  if (open < 0.2 && x > 3.3 && x < 5.2 && Math.abs(Math.abs(y + 0.05) - Math.max(0, x - 4.4) * 0.6) < 0.14) return 1;
  return null;
}

/** Ular di sepanjang `path`, dari awal sampai bagian `progress`. Hasil: gelap per sel, null = kosong. */
function serpent(w, h, path, radius, progress, open, flip) {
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
      const dx = (x - tip[0]) / radius;
      const dy = (y - tip[1]) / radius;
      let dark = head(dx * Math.cos(a) + dy * Math.sin(a), -(-dx * Math.sin(a) + dy * Math.cos(a)), open, flip);
      if (dark === null) {
        let best = Infinity;
        let at = 0;
        for (let i = 0; i < body.length; i++) {
          const d = (body[i][0] - x) ** 2 + (body[i][1] - y) ** 2;
          if (d < best) [best, at] = [d, i];
        }
        const d = Math.sqrt(best) / radius;
        if (d <= 1) {
          const p = body[at];
          const q = body[Math.min(body.length - 1, at + 1)];
          const o = body[Math.max(0, at - 1)];
          const side = Math.sign((q[0] - o[0]) * (y - p[1]) - (q[1] - o[1]) * (x - p[0])) * d;
          const scale = Math.sin(p[2] * 1.15 + Math.abs(side) * 4) * Math.cos(side * 9);
          dark = d > 1 - 1.1 / radius ? 1 : 0.4 + 0.42 * side + 0.16 * scale;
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
save('tinta-serpent', 3, W, H, [serpent(W, H, (t) => [66 + 44 * Math.cos(t * 7.6), -12 + t * 210], 13, 1, 0.42, true)]);

// Kartu saldo: merayap dari kiri; ukuran dan jumlah langkahnya dipakai di Backdrop.tsx (Crawl).
const crawl = (t) => [-12 + t * 125, 24 + 8 * Math.sin(t * 9.8 + 0.4)];
const steps = [0.02, 0.14, 0.26, 0.37, 0.48, 0.58, 0.67, 0.75, 0.82, 0.88, 0.93, 0.97, 1, 1, 1, 1];
save('tinta-crawl', 2, 150, 44, steps.map((p, i) => serpent(150, 44, crawl, 8.5, p, [0, 0.2, 0.4, 0.6][i - 12] ?? 0, false)), true);

// Papan catur 3 dp untuk layar gelap dan bidang abu-abu.
const N = 16;
save('tinta-dither', 3, N, N, [Array.from({ length: N * N }, (_, i) => ((i % N) + Math.floor(i / N)) % 2 ? null : 1)]);
