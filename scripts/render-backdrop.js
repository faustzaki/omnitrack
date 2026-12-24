// Membuat gambar latar dari gradien: node scripts/render-backdrop.js
// Gradien sebesar layar terlalu berat kalau digambar ulang di HP setiap layar dibuka.
const sharp = require('sharp');

const stops = (color, list) => list.map(([o, a]) => `<stop offset="${o}" stop-color="${color}" stop-opacity="${a}"/>`).join('');
const falloff = (color, peak) => stops(color, [[0, 1], [0.25, 0.72], [0.5, 0.34], [0.75, 0.09], [1, 0]].map(([o, k]) => [o, peak * k]));
const light = (id, color, peak, cx, cy, rx, ry) =>
  `<defs><radialGradient id="${id}">${falloff(color, peak)}</radialGradient></defs><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#${id})"/>`;
const glow = (id, color, peak, cx, cy, r) =>
  `<defs><radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops(color, [[0, peak], [1, 0]])}</radialGradient></defs><rect width="100" height="100" fill="url(#${id})"/>`;

// Warnanya mengikuti tema Bifrost dan Samudra di src/constants/theme.ts.
const images = {
  aura: light('lime', '#D6EB35', 0.62, 98, 0, 78, 46) + light('violet', '#A594E6', 0.68, 0, -2, 74, 44) + light('cream', '#F6F0DF', 0.34, 48, -10, 50, 30) + light('dusk', '#A594E6', 0.2, 0, 108, 80, 30),
  glow: glow('top', '#48DCC8', 0.24, 0.85, 0.05, 0.65) + glow('low', '#2C7BE0', 0.32, 0.1, 0.95, 0.7),
};

for (const [name, body] of Object.entries(images)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="270" height="600" viewBox="0 0 100 100" preserveAspectRatio="none">${body}</svg>`;
  sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(`${__dirname}/../assets/${name}.png`).then((i) => console.log(name, i.width, i.height, i.size));
}
