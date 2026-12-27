// Membuat gambar tema Tinta: node scripts/render-tinta.js
// Jörmungandr, ular laut yang melingkari Midgard, dimodelkan 3D (signed distance field), diberi cahaya, lalu dicetak satu warna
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

const SKIN = 1, MOUTH = 2, TOOTH = 3, EYE = 4, TONGUE = 5, HORN = 6, BODY = 7;
const LIGHT = unit([-0.55, -0.6, 0.62]);

// Rune Futhark muda untuk "iurmunkantr" (Jörmungandr); tiap goresan x1, y1, x2, y2 dalam kotak 0..1.
const RUNES = {
  i: [[0.5, 0, 0.5, 1]],
  u: [[0.1, 0, 0.1, 1], [0.1, 0, 0.8, 0.35], [0.8, 0.35, 0.8, 1]],
  r: [[0.1, 0, 0.1, 1], [0.1, 0, 0.75, 0.22], [0.75, 0.22, 0.1, 0.5], [0.1, 0.5, 0.8, 1]],
  m: [[0.5, 0, 0.5, 1], [0, 0, 0.5, 0.4], [1, 0, 0.5, 0.4]],
  n: [[0.5, 0, 0.5, 1], [0.1, 0.35, 0.9, 0.65]],
  k: [[0.2, 0, 0.2, 1], [0.2, 0.55, 0.85, 0.05]],
  a: [[0.5, 0, 0.5, 1], [0.1, 0.65, 0.9, 0.35]],
  t: [[0.5, 0, 0.5, 1], [0.5, 0, 0, 0.35], [0.5, 0, 1, 0.35]],
};
const WORD = 'iurmunkantr';
/** Jarak ke goresan rune di posisi u (sepanjang badan, dalam huruf) dan v (0 atas, 1 bawah). */
const rune = (u, v) => {
  const i = Math.floor(u);
  const k = (u - i - 0.15) / 0.7;
  return min(...RUNES[WORD[((i % WORD.length) + WORD.length) % WORD.length]].map(([ax, ay, bx, by]) => cone(k * 0.7, v, 0, [ax * 0.7, ay, 0], [bx * 0.7, by, 0], 0, 0)));
};

/**
 * body: hasil spline, berakhir di tengkuk. head: { at, yaw, pitch, size, open }.
 * crest: sisi punggung, 1 atau -1. runes: ukir rune di badan. rim: tebal tepi gelap. Hasil: terang 0..1 per sel, null = kosong.
 */
function render(w, h, cell, { body, head, crest, runes, boost = 1, rim = 0.3 }) {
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
    const near = hypot(x - head.at[0], y - head.at[1], z - head.at[2]) - 98 * S;
    if (near > 14 * S) return [near, SKIN];
    const l = local(x, y, z);
    const a = abs(l.a);
    let skull = smin(ellipsoid(l.a, l.ub + 1, l.uc + 2, 23, 15, 27), ellipsoid(l.a, l.ub - 1, l.uc - 27, 16, 11, 25), 9);
    skull = smin(skull, ellipsoid(a - 15, l.ub - 4, l.uc + 5, 11, 10, 17), 6);
    skull = smin(skull, cone(a, l.ub, l.uc, [17, -9, 8], [10, -7, 34], 5, 3), 4); // alis
    skull = max(skull, l.ub - 9 - max(0, l.uc - 30) * 0.06); // langit-langit mulut rata
    skull = max(skull, -(hypot(a - 6, l.ub + 1, l.uc - 50) - 2.2)); // lubang hidung
    // Moncong panjang bergelambir, lebih mirip naga laut daripada ular biasa.
    skull = smin(skull, cone(a, l.ub, l.uc, [0, -5, 20], [0, -4, 50], 9, 7), 6);
    skull = max(skull, l.ub - 9);
    let jaw = smin(ellipsoid(l.a, l.jb - 11, l.jc - 18, 15, 9, 36), ellipsoid(a - 13, l.jb - 9, l.jc + 4, 9, 9, 14), 6);
    jaw = max(jaw, 8 - l.jb);
    const flesh = head.open > 0.05 ? ellipsoid(l.a, l.b - 11 - head.open * 4, l.c - 2, 17, 5 + 17 * head.open, 17) : 99;
    const parts = [
      [skull, SKIN],
      [jaw, SKIN],
      [flesh, MOUTH],
      [hypot(a - 16.5, l.ub + 2.5, l.uc - 21) - 5.6, EYE],
      [min(cone(a, l.ub, l.uc, [13, -10, -4], [21, -24, -26], 5.5, 4.2), cone(a, l.ub, l.uc, [21, -24, -26], [19, -31, -66], 4.2, 0.8)), HORN],
      [cone(a, l.ub, l.uc, [21, 2, -8], [33, 5, -36], 4, 0.7), HORN],
      [cone(a, l.ub, l.uc, [8, -9, 36], [9, -18, 26], 2.6, 0.6), HORN],
      [cone(a, l.jb, l.jc, [10, 14, 6], [13, 29, -10], 3.4, 0.6), HORN],
      [cone(l.a, l.jb, l.jc, [0, 16, 32], [0, 28, 22], 3, 0.6), HORN],
    ];
    if (head.open > 0.05) {
      parts.push([cone(a, l.ub, l.uc, [8.5, 8, 43], [8, 20, 41], 3.4, 2.4), TOOTH], [cone(a, l.ub, l.uc, [8, 20, 41], [7.5, 34, 34], 2.4, 0.5), TOOTH]);
      for (const c of [34, 27, 20]) parts.push([cone(a, l.ub, l.uc, [12.5, 8, c], [12, 15, c - 2], 1.8, 0.5), TOOTH]);
      for (const c of [46, 38, 31, 24]) parts.push([cone(a, l.jb, l.jc, [c > 40 ? 5 : 10.5, 9, c], [c > 40 ? 5 : 10, 1, c - 2], 1.9, 0.5), TOOTH]);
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

  // Duri punggung, berjarak tetap dan condong ke ekor.
  const spikes = [];
  for (let i = 1, next = 0; i < body.length - 3; i++) {
    const [px, py, pz, r, len] = body[i];
    if (len < next) continue;
    next = len + r * 0.95;
    const t = unit([body[i + 1][0] - body[i - 1][0], body[i + 1][1] - body[i - 1][1], 0]);
    const o = [-t[1] * crest, t[0] * crest];
    spikes.push([[px + o[0] * r * 0.8, py + o[1] * r * 0.8, pz + r * 0.25], [px + o[0] * r * 1.55 - t[0] * r * 0.75, py + o[1] * r * 1.55 - t[1] * r * 0.75, pz + r * 0.1], r * 0.34, r * 0.03]);
  }

  const seg = (i, x, y, z) => cone(x, y, z, body[i], body[i + 1], body[i][3], body[i + 1][3]);
  const field = (x, y, z, near, thorns) => {
    let d = 1e3;
    let at = -1;
    for (const i of near) { const v = seg(i, x, y, z); if (v < d) [d, at] = [v, i]; }
    const skin = d;
    let id = BODY;
    let spike = 1e3;
    for (const t of thorns) spike = min(spike, cone(x, y, z, ...t));
    const [k, kid] = headField(x, y, z);
    if (k < skin) id = kid;
    if (spike < min(skin, k)) id = HORN;
    // Tengkuk menyatu dengan kepala.
    return [min(spike, kid === SKIN ? smin(skin, k, 6 * S) : min(skin, k)), id, at];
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
      const thorns = spikes.filter(([p, , size]) => hypot(p[0] - x, p[1] - y) < size * 6);
      const reach = thorns.length || hypot(x - head.at[0], y - head.at[1]) < 98 * S;
      if (!near.length && !reach) continue;
      let z = 150;
      let hit = null;
      for (let i = 0; i < 160 && z > -150; i++) {
        const f = field(x, y, z, near, thorns);
        if (f[0] < 0.12) { hit = f; break; }
        z -= max(0.1, f[0] * 0.7);
      }
      if (!hit) continue;
      const e = 0.35;
      const at = (dx, dy, dz) => field(x + dx, y + dy, z + dz, near, thorns)[0];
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
        const back = around * crest;
        tone = 0.92 - 0.6 * scales(along / (r * 0.27), around * 3.8) ** 4;
        tone *= 1 - 0.45 * smooth(0.5, 1.1, back); // punggung lebih gelap
        if (back < -0.72) tone = 0.95 - 0.7 * smooth(0.6, 0.9, abs((((along / (r * 0.3)) % 1) + 1) % 1 - 0.5) * 2); // ruas perut
        // Pita rune: jalur polos yang diukir, seperti pada batu rune.
        if (runes && r > 24 && abs(around) < 0.52) {
          const v = (0.42 - back) / 0.84;
          tone = abs(around) > 0.45 ? 0.05 : v > -0.1 && v < 1.1 && rune(-along / (r * 0.78), v) < 0.075 ? 0.02 : 1.05;
        }
      } else if (id === SKIN) {
        const l = local(x, y, z);
        tone = (runes ? 0.78 : 0.95) - 0.5 * scales(l.uc / 5, l.ub / 5) ** 4;
        tone *= 1 - 0.45 * smooth(2, -12, l.ub); // ubun-ubun gelap
        if (l.ub > 8.2 && l.uc > -6 && l.jb < 8.4) tone = 0.12;
        if (l.ub > 0 && l.jb < 9.2 && l.jc > -8 && abs(l.a) < 12.5) tone = 0.1;
        const socket = hypot(abs(l.a) - 16.5, l.ub + 2.5, l.uc - 21);
        if (socket < 8) tone = 0.05;
      } else if (id === EYE) {
        const l = local(x, y, z);
        // Celah tegak yang meruncing, dipotong alis miring supaya tatapannya marah.
        const slit = abs(l.uc - 21 - (abs(l.a) - 16.5) * 0.55);
        // Di ukuran kecil celahnya hilang, jadi matanya hitam dengan satu kilau.
        grid[gy * w + gx] = S < 1 ? (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2] > 0.95 ? 1 : 0) : slit < 1.5 - abs(l.ub + 1) * 0.3 || l.ub + 2.5 < (l.uc - 21) * 0.45 - 1.2 ? 0 : 1;
        continue;
      } else if (id === TOOTH) { tone = 1.5; gloss = 0.6; }
      else if (id === HORN) { tone = 0.95; gloss = 0.5; }
      else if (id === MOUTH) { tone = 0.1; gloss = 0; }
      else if (id === TONGUE) { tone = 0.45; }

      // Bayangan kepala di atas badan, dan celah yang gelap.
      let shade = 1;
      for (let d = 5 * S; d < 90 * S; d += 5 * S) {
        const v = min(headField(x + n[0] * 2 + LIGHT[0] * d, y + n[1] * 2 + LIGHT[1] * d, z + n[2] * 2 + LIGHT[2] * d)[0], 1e3);
        shade = min(shade, clamp(0.5 + (v / d) * 5));
        if (shade <= 0) break;
      }
      shade = mix(0.45, 1, shade);
      const open = clamp(at(n[0] * 7, n[1] * 7, n[2] * 7) / 7, 0.25, 1);
      const diffuse = max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      const half = unit([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);
      const spec = max(0, n[0] * half[0] + n[1] * half[1] + n[2] * half[2]) ** 28;
      const lit = (0.2 + 0.95 * diffuse * shade) * open * tone + spec * gloss * shade;
      grid[gy * w + gx] = clamp(lit * boost * smooth(-0.05, rim, n[2]));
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

// Latar: melingkari seluruh layar seperti Midgard, menyimpul di bawah, dan menggigit ekornya sendiri.
// Titik pertama adalah ujung ekor di dalam mulut.
const ring = spline([
  [128, 606, 16, 8], [170, 624, 26, 10], [222, 645, 14, 13], [268, 624, -20, 15], [274, 566, -50, 18], [220, 528, -75, 21], [134, 524, -85, 24],
  [62, 580, -85, 26], [58, 665, -75, 28], [118, 722, -55, 30], [218, 728, -45, 32], [306, 672, -45, 33], [328, 560, -45, 34], [326, 400, -45, 34],
  [328, 240, -45, 34], [286, 106, -45, 34], [195, 58, -45, 34], [104, 106, -45, 34], [62, 240, -40, 34], [64, 400, -20, 33], [68, 490, 0, 31], [82, 548, 10, 28], [100, 570, 12, 26],
], 14);
save('tinta-serpent', 1.5, 260, 520, [render(260, 520, 1.5, {
  body: ring,
  head: { at: [105, 575, 20], yaw: 1.05, pitch: 0.3, size: 1.8, open: 0.62 },
  crest: 1,
  runes: true,
  boost: 1.12,
  rim: 0.62,
})]);

// Kartu saldo: ular laut muncul dari ombak, menegakkan kepala, lalu membuka mulut.
// Ukuran dan jumlah langkahnya dipakai di Backdrop.tsx (Crawl).
const track = spline([[-70, 100, 0, 11], [-20, 56, 0, 12], [25, 100, 0, 12], [72, 52, 0, 12], [118, 102, 0, 12], [158, 82, 0, 11.5], [186, 62, 0, 11], [204, 44, 0, 10], [220, 36, 0, 9]], 14);
const end = track[track.length - 1][4];
const steps = [0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.68, 0.76, 0.83, 0.89, 0.94, 0.98, 1, 1, 1, 1];
const crawl = steps.map((p, i) => {
  const body = track.filter((q) => q[4] <= end * p);
  const tip = body[body.length - 1];
  const from = body[body.length - 5];
  const grid = render(200, 60, 1.5, {
    body,
    head: { at: [tip[0] + 5, tip[1], tip[2] + 4], yaw: 1.1, pitch: p < 1 ? Math.atan2(tip[1] - from[1], tip[0] - from[0]) * 0.8 : -0.05, size: 0.66, open: [0.4, 0.8, 1.05][i - 13] ?? 0, tongue: i > 14 ? 0.7 : 0 },
    crest: -1,
    boost: 1.5,
  });
  // Permukaan laut menutupi badan yang menyelam.
  return grid.map((v, n) => {
    const [x, y] = [n % 200, Math.floor(n / 200)];
    const top = 51 + 1.6 * sin(x / 6 + i * 0.7) + sin(x / 2.7 - i * 0.5) * 0.6;
    if (y < top) return v;
    const crestLine = y < top + 1.3;
    // Memudar ke kanan, karena kartunya bisa lebih lebar dari gambar.
    const mist = smooth(199, 158, x);
    return mist * (crestLine ? 1 : max(0, 0.34 - (y - top) * 0.03) * (0.6 + 0.6 * sin(x / 5 + y * 1.4 + i * 0.7)));
  });
});
save('tinta-crawl', 1.5, 200, 60, crawl, true);

// Papan catur 3 dp untuk layar gelap dan bidang abu-abu.
const N = 16;
save('tinta-dither', 3, N, N, [Array.from({ length: N * N }, (_, i) => ((i % N) + Math.floor(i / N)) % 2 ? null : 0)]);
