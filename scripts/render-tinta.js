// Membuat gambar tema Tinta: node scripts/render-tinta.js
// Kobra Jörmungandr dimodelkan 3D (signed distance field), diberi cahaya, lalu dicetak satu warna
// dengan dither Bayer. Tiap sel dibesarkan di sini (bukan di HP) supaya tepinya tetap tajam.
const sharp = require('sharp');

const DENSITY = 2; // berkas @2x
const INK = [12, 12, 12];
const PAPER = [236, 236, 234];
const bayer = (x, y) => {
  let v = 0;
  for (let i = 0; i < 3; i++) v = v * 4 + [0, 2, 3, 1][((y >> i) & 1) * 2 + ((x >> i) & 1)];
  return (v + 0.5) / 64;
};

const { sin, cos, abs, max, min, hypot, PI } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const smin = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k); return mix(b, a, h) - k * h * (1 - h); };
const unit = (v) => { const l = hypot(...v) || 1; return v.map((n) => n / l); };
const ellipsoid = (x, y, z, a, b, c) => {
  const k = hypot(x / a, y / b, z / c);
  const g = hypot(x / (a * a), y / (b * b), z / (c * c));
  return g < 1e-9 ? -min(a, b, c) : (k * (k - 1)) / g;
};
/** Kerucut membulat dari a ke b. */
const cone = (x, y, z, a, b, ra, rb) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const p = [x - a[0], y - a[1], z - a[2]];
  const k = clamp((p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2));
  return hypot(p[0] - k * d[0], p[1] - k * d[1], p[2] - k * d[2]) - mix(ra, rb, k);
};

/** Kurva halus lewat titik [x, y, z, jari-jari]; y ke bawah, z ke arah mata. Tiap contoh menyimpan panjangnya. */
function spline(points, per) {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p = [points[max(0, i - 1)], points[i], points[i + 1], points[min(points.length - 1, i + 2)]];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      out.push([0, 1, 2, 3].map((n) => 0.5 * (2 * p[1][n] + (p[2][n] - p[0][n]) * t + (2 * p[0][n] - 5 * p[1][n] + 4 * p[2][n] - p[3][n]) * t * t + (3 * p[1][n] - p[0][n] - 3 * p[2][n] + p[3][n]) * t ** 3)));
    }
  }
  out.push([...points[points.length - 1]]);
  let s = 0;
  return out.map((p, i) => { if (i) s += hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1], p[2] - out[i - 1][2]); return [...p, s]; });
}

const SKIN = 1, MOUTH = 2, TOOTH = 3, EYE = 4, TONGUE = 5, HOOD = 6, BODY = 7;
const LIGHT = unit([-0.55, -0.6, 0.62]);

/**
 * body: hasil spline, berakhir di tengkuk. head: { at, yaw, pitch, size, open }.
 * hood: { at, size, spread, yaw } atau null. Hasil: terang 0..1 per sel, null = kosong.
 */
function render(w, h, cell, { body, head, hood, boost = 1 }) {
  const S = head.size;
  const [sy, cy, sp, cp] = [sin(head.yaw), cos(head.yaw), sin(head.pitch), cos(head.pitch)];
  const [upS, upC, lowS, lowC] = [sin(head.open * 0.35), cos(head.open * 0.35), sin(head.open * 0.65), cos(head.open * 0.65)];

  // Koordinat kepala: a samping, b bawah, c depan; u untuk tengkorak, j untuk rahang bawah.
  const local = (x, y, z) => {
    const [px, py, pz] = [(x - head.at[0]) / S, (y - head.at[1]) / S, (z - head.at[2]) / S];
    const a = px * cy - pz * sy;
    const b = -px * sy * sp + py * cp - pz * cy * sp - 7;
    const c = px * sy * cp + py * sp + pz * cy * cp + 12;
    return { a, ub: b * upC + c * upS + 7, uc: c * upC - b * upS - 12, jb: b * lowC - c * lowS + 7, jc: c * lowC + b * lowS - 12, b: b + 7, c: c - 12 };
  };
  const headField = (x, y, z) => {
    const near = hypot(x - head.at[0], y - head.at[1], z - head.at[2]) - 82 * S;
    if (near > 14 * S) return [near, SKIN];
    const l = local(x, y, z);
    const a = abs(l.a);
    let skull = smin(ellipsoid(l.a, l.ub + 1, l.uc + 2, 23, 15, 27), ellipsoid(l.a, l.ub - 1, l.uc - 27, 16, 11, 25), 9);
    skull = smin(skull, ellipsoid(a - 15, l.ub - 4, l.uc + 5, 11, 10, 17), 6);
    skull = smin(skull, cone(a, l.ub, l.uc, [17, -9, 8], [10, -7, 34], 5, 3), 4); // alis
    skull = max(skull, l.ub - 9 - max(0, l.uc - 30) * 0.06); // langit-langit mulut rata
    skull = max(skull, -(hypot(a - 6, l.ub + 1, l.uc - 50) - 2.2)); // lubang hidung
    let jaw = smin(ellipsoid(l.a, l.jb - 11, l.jc - 18, 16, 9, 32), ellipsoid(a - 13, l.jb - 9, l.jc + 4, 9, 9, 14), 6);
    jaw = max(jaw, 8 - l.jb);
    const flesh = head.open > 0.05 ? ellipsoid(l.a, l.b - 11 - head.open * 4, l.c - 2, 17, 5 + 17 * head.open, 17) : 99;
    const parts = [
      [skull, SKIN],
      [jaw, SKIN],
      [flesh, MOUTH],
      [hypot(a - 16.5, l.ub + 2.5, l.uc - 21) - 5.6, EYE],
    ];
    if (head.open > 0.05) {
      parts.push([cone(a, l.ub, l.uc, [8.5, 8, 43], [8, 20, 41], 3.4, 2.4), TOOTH], [cone(a, l.ub, l.uc, [8, 20, 41], [7.5, 34, 34], 2.4, 0.5), TOOTH]);
      for (const c of [30, 21]) parts.push([cone(a, l.ub, l.uc, [12.5, 8, c], [12, 15, c - 2], 1.8, 0.5), TOOTH]);
      for (const c of [45, 37, 28]) parts.push([cone(a, l.jb, l.jc, [c > 40 ? 5 : 10.5, 9, c], [c > 40 ? 5 : 10, 1, c - 2], 1.9, 0.5), TOOTH]);
    }
    const out = head.tongue ?? 0;
    if (out) {
      parts.push([cone(l.a, l.jb, l.jc, [0, 7, 5], [0, 3, 44], 3.2, 2.2), TONGUE], [cone(l.a, l.jb, l.jc, [0, 3, 44], [0, 9, 44 + 16 * out], 2.2, 1.9), TONGUE]);
      parts.push([cone(a, l.jb, l.jc, [0, 9, 44 + 16 * out], [8, 11, 44 + 32 * out], 1.8, 1.1), TONGUE]);
    }
    let best = parts[0];
    for (const p of parts) if (p[0] < best[0]) best = p;
    return [best[0] * S, best[1]];
  };

  const [hs, hc] = hood ? [sin(hood.yaw), cos(hood.yaw)] : [0, 1];
  const hoodLocal = (x, y, z) => {
    const [px, py, pz] = [(x - hood.at[0]) / hood.size, (y - hood.at[1]) / hood.size, (z - hood.at[2]) / hood.size];
    return [px * hc - pz * hs, py, px * hs + pz * hc];
  };
  // Tudung: paling lebar di sepertiga atas, menyempit ke badan, tepinya melengkung ke depan.
  const width = (y) => 20 + 68 * hood.spread * max(0, sin(PI * clamp((y + 85) / 185) ** 0.72)) ** 0.85;
  const hoodField = (x, y, z) => {
    if (!hood || hood.spread < 0.03) return 1e3;
    const [a, b, c] = hoodLocal(x, y, z);
    const wide = width(b);
    const thick = 9 + 13 * Math.exp(-((a / 17) ** 2));
    const curl = c - 13 * (a / 85) ** 2 * hood.spread;
    const d = (hypot(a / wide, curl / thick) - 1) * thick * 0.75;
    return max(d, abs(b - 7) - 92) * hood.size;
  };

  const seg = (i, x, y, z) => cone(x, y, z, body[i], body[i + 1], body[i][3], body[i + 1][3]);
  const field = (x, y, z, near) => {
    let d = 1e3;
    let at = -1;
    for (const i of near) { const v = seg(i, x, y, z); if (v < d) [d, at] = [v, i]; }
    const hd = hoodField(x, y, z);
    let id = hd < d ? HOOD : BODY;
    const skin = hood ? smin(d, hd, 9 * hood.size) : d;
    const [k, kid] = headField(x, y, z);
    if (k < skin) id = kid;
    // Tengkuk menyatu dengan kepala.
    return [kid === SKIN ? smin(skin, k, 6 * S) : min(skin, k), id, at];
  };

  const scales = (u, v) => {
    const p = abs((((u + v) % 2) + 2) % 2 - 1);
    const q = abs((((u - v) % 2) + 2) % 2 - 1);
    return max(p, q); // 1 di sela sisik
  };

  const grid = new Array(w * h).fill(null);
  for (let gy = 0; gy < h; gy++) {
    for (let gx = 0; gx < w; gx++) {
      const x = (gx + 0.5) * cell;
      const y = (gy + 0.5) * cell;
      const near = [];
      for (let i = 0; i < body.length - 1; i++) if (hypot(body[i][0] - x, body[i][1] - y) < body[i][3] + 16) near.push(i);
      const reach = hypot(x - head.at[0], y - head.at[1]) < 90 * S || (hood && hypot(x - hood.at[0], y - hood.at[1]) < 125 * hood.size);
      if (!near.length && !reach) continue;
      let z = 150;
      let hit = null;
      for (let i = 0; i < 160 && z > -150; i++) {
        const f = field(x, y, z, near);
        if (f[0] < 0.12) { hit = f; break; }
        z -= max(0.1, f[0] * 0.7);
      }
      if (!hit) continue;
      const e = 0.35;
      const at = (dx, dy, dz) => field(x + dx, y + dy, z + dz, near)[0];
      const n = unit([at(e, 0, 0) - at(-e, 0, 0), at(0, e, 0) - at(0, -e, 0), at(0, 0, e) - at(0, 0, -e)]);
      const [, id, si] = hit;

      let tone = 0.85;
      let gloss = 0.35;
      if (id === BODY && si >= 0) {
        const p = body[si];
        const t = unit([body[si + 1][0] - p[0], body[si + 1][1] - p[1], body[si + 1][2] - p[2]]);
        const along = p[4] + (x - p[0]) * t[0] + (y - p[1]) * t[1] + (z - p[2]) * t[2];
        const around = Math.asin(clamp((n[0] * -t[1] + n[1] * t[0]) / (hypot(t[0], t[1]) || 1), -1, 1));
        const r = p[3];
        tone = 0.9 - 0.55 * scales(along / (r * 0.24), around * 4.2) ** 4;
        // Belang gelap khas kobra.
        tone *= 1 - 0.55 * smooth(0.45, 0.8, sin(along / (r * 0.62)) + 0.25 * cos(around * 3));
      } else if (id === HOOD) {
        const [a, b, c] = hoodLocal(x, y, z);
        if (n[0] * hs + n[2] * hc > 0) {
          const belly = 1 - smooth(17, 21, abs(a));
          const scute = abs((((b + (a / 20) ** 2 * 3) / 9.5 % 1) + 1) % 1 - 0.5) * 2;
          const side = 0.88 - 0.55 * scales(a / 6.5, b / 7.5) ** 4;
          tone = mix(side, 0.98 - 0.75 * smooth(0.72, 0.95, scute), belly);
          tone *= 1 - 0.7 * smooth(12, 8, abs(b - 48)) - 0.6 * smooth(9, 6, abs(b - 76)); // belang leher
          const spot = hypot((abs(a) - 46) / 13, (b - 14) / 17); // bercak mata di tudung
          if (hood.spread > 0.6) tone = spot < 0.55 ? 0.95 : spot < 1 ? 0.08 : tone;
        } else tone = 0.35;
        tone *= hood.tone ?? 1;
        tone *= 1 - 0.45 * smooth(0.72, 1, abs(a) / width(b));
        gloss = 0.15;
      } else if (id === SKIN) {
        const l = local(x, y, z);
        tone = 0.95 - 0.5 * scales(l.uc / 5, l.a / 5) ** 5;
        if (l.ub > 8.2 && l.uc > -6 && l.jb < 8.4) tone = 0.12;
        if (l.ub > 0 && l.jb < 9.2 && l.jc > -8 && abs(l.a) < 12.5) tone = 0.1;
        const socket = hypot(abs(l.a) - 16.5, l.ub + 2.5, l.uc - 21);
        if (socket < 8) tone = 0.05;
      } else if (id === EYE) {
        const l = local(x, y, z);
        // Celah tegak, diukur dari arah pandang mata itu.
        const slit = abs(l.uc - 21 - (abs(l.a) - 16.5) * 0.55);
        // Di ukuran kecil celahnya hilang, jadi matanya hitam dengan satu kilau.
        grid[gy * w + gx] = S < 1 ? (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2] > 0.95 ? 1 : 0) : slit < 1.1 ? 0 : 1;
        continue;
      } else if (id === TOOTH) { tone = 1.5; gloss = 0.6; }
      else if (id === MOUTH) { tone = 0.1; gloss = 0; }
      else if (id === TONGUE) { tone = 0.45; }

      // Bayangan kepala di atas tudung, dan celah yang gelap.
      let shade = 1;
      for (let d = 5 * S; d < 90 * S; d += 5 * S) {
        const v = min(headField(x + n[0] * 2 + LIGHT[0] * d, y + n[1] * 2 + LIGHT[1] * d, z + n[2] * 2 + LIGHT[2] * d)[0], 1e3);
        shade = min(shade, clamp(0.5 + (v / d) * 5));
        if (shade <= 0) break;
      }
      shade = mix(id === HOOD ? 0.3 : 0.55, 1, shade);
      const open = clamp(at(n[0] * 7, n[1] * 7, n[2] * 7) / 7, 0.25, 1);
      const diffuse = max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      const half = unit([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);
      const spec = max(0, n[0] * half[0] + n[1] * half[1] + n[2] * half[2]) ** 28;
      const lit = (0.2 + 0.95 * diffuse * shade) * open * tone + spec * gloss * shade;
      grid[gy * w + gx] = clamp(lit * boost * smooth(-0.05, 0.3, n[2]));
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
        if (v !== null && v > bayer(cx, cy) === !!light) out.set([...color, 255], ((f * h * k + y) * w * k + x) * 4);
      }
    }
  });
  sharp(out, { raw: { width: w * k, height: h * k * frames.length, channels: 4 } })
    .png({ palette: true, colours: 2, compressionLevel: 9 })
    .toFile(`${__dirname}/../assets/${name}@${DENSITY}x.png`)
    .then((i) => console.log(name, i.width / DENSITY, i.height / DENSITY, i.size));
}

// Latar: badan raksasa turun dari kanan atas, melingkar di bawah, lalu tegak dengan tudung mengembang.
const coil = spline([
  [360, -60, -60, 36], [262, 40, -60, 37], [112, 130, -60, 38], [62, 235, -60, 38], [165, 335, -65, 37], [318, 430, -65, 36],
  [342, 560, -60, 34], [300, 690, -40, 32], [215, 738, -8, 29], [158, 712, 4, 26], [155, 670, 4, 22], [158, 610, 2, 19], [160, 568, 4, 18],
], 14);
save('tinta-serpent', 1.5, 260, 520, [render(260, 520, 1.5, {
  body: coil,
  head: { at: [162, 562, 40], yaw: -0.62, pitch: -0.06, size: 1.7, open: 1.05, tongue: 0.9 },
  hood: { at: [158, 641, 0], size: 1.04, spread: 1, yaw: -0.2, tone: 0.72 },
  boost: 1.18,
})]);

// Kartu saldo: merayap dari kiri, tegak, mengembangkan tudung, lalu membuka mulut.
// Ukuran dan jumlah langkahnya dipakai di Backdrop.tsx (Crawl).
const track = spline([[-60, 72, 0, 11], [-10, 74, 0, 11], [40, 66, 0, 11], [90, 76, 0, 10.5], [140, 70, 0, 10], [185, 77, 0, 9.5], [214, 70, 0, 8.5], [220, 50, 0, 8], [218, 32, 0, 8]], 12);
const end = track[track.length - 1][4];
const steps = [0.18, 0.28, 0.38, 0.48, 0.57, 0.65, 0.72, 0.78, 0.84, 0.9, 0.96, 1, 1, 1, 1, 1];
const crawl = steps.map((p, i) => {
  const body = track.filter((q) => q[4] <= end * p);
  const tip = body[body.length - 1];
  const spread = [0.35, 0.7, 1, 1, 1][i - 11] ?? 0;
  return render(200, 60, 1.5, {
    body,
    head: { at: [tip[0] + 4, tip[1] - 3, tip[2] + 8], yaw: 0.95, pitch: 0.05, size: 0.68, open: [0.4, 0.75, 1][i - 13] ?? 0, tongue: i < 11 ? (i % 3 === 1 ? 1 : 0) : i > 13 ? 0.8 : 0 },
    hood: spread ? { at: [218, 53, 0], size: 0.42, spread, yaw: 0.3 } : null,
    boost: 1.5,
  });
});
save('tinta-crawl', 1.5, 200, 60, crawl, true);

// Papan catur 3 dp untuk layar gelap dan bidang abu-abu.
const N = 16;
save('tinta-dither', 3, N, N, [Array.from({ length: N * N }, (_, i) => ((i % N) + Math.floor(i / N)) % 2 ? null : 0)]);
