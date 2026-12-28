// Membaca nama, harga, dan gambar produk dari halaman toko online. Murni teks, tanpa jaringan.

export type ShopPage = { title: string; price: number; image: string | null };

/** Tautan pertama di dalam teks "Bagikan" dari aplikasi toko. Kosong kalau tidak ada. */
export function findUrl(text: string): string {
  const url = /https?:\/\/[^\s"'<>]+/i.exec(text)?.[0] ?? (/^[\w-]+(\.[\w-]+)+\/\S*$/.test(text.trim()) ? `https://${text.trim()}` : '');
  return url.replace(/[),.;]+$/, '');
}

export const shopName = (url: string) => (/^https?:\/\/([^/?#:]+)/i.exec(url)?.[1] ?? '').replace(/^(www|m)\./i, '').toLowerCase();

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
const decode = (s: string) =>
  s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
    const code = hex ? parseInt(hex, 16) : dec ? Number(dec) : 0;
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ENTITIES[name] ?? all;
  }).replace(/\s+/g, ' ').trim();

/** 229000, "229000.00", dan "229.000" semuanya 229000. */
function toPrice(raw: unknown): number {
  const s = String(raw ?? '').trim();
  const n = Math.round(Number(/^\d{1,3}([.,]\d{3})+$/.test(s) ? s.replace(/[.,]/g, '') : s));
  return Number.isFinite(n) && n > 0 && n < 1e12 ? n : 0;
}

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);
type Json = Record<string, unknown>;

const products = (node: unknown): Json[] =>
  list(node).flatMap((item) => {
    if (typeof item !== 'object' || !item) return [];
    const o = item as Json;
    return list(o['@type']).some((t) => t === 'Product' || t === 'ProductGroup') ? [o] : [...products(o['@graph']), ...products(o.mainEntity)];
  });

function offerPrice(product: Json): number {
  for (const raw of [...list(product.offers), ...list(product.hasVariant).flatMap((v) => list((v as Json | null)?.offers))]) {
    const offer = raw as Json;
    const spec = list(offer?.priceSpecification)[0] as Json | undefined;
    if (!offer || String(offer.priceCurrency ?? spec?.priceCurrency ?? 'IDR').toUpperCase() !== 'IDR') continue;
    const price = toPrice(offer.price ?? offer.lowPrice ?? spec?.price);
    if (price) return price;
  }
  return 0;
}

/** Null kalau halamannya bukan halaman produk. Harga 0: produknya terbaca, harganya tidak. */
export function parseShopPage(html: string): ShopPage | null {
  const meta: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const key = /\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    const value = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if (key && value) meta[key] ??= decode(value[1] ?? value[2] ?? '');
  }
  const found: Json[] = [];
  for (const [, body] of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      found.push(...products(JSON.parse(body!)));
    } catch {
      // JSON toko yang rusak dilewati; masih ada meta.
    }
  }
  // Grup varian sering ditulis lebih dulu tanpa harga.
  const product = found.find(offerPrice) ?? found[0];
  const currency = (meta['product:price:currency'] ?? meta['og:price:currency'] ?? meta.pricecurrency ?? 'IDR').toUpperCase();
  // Tokopedia kadang menulis mata uangnya "Rp".
  const metaPrice = currency === 'IDR' || currency === 'RP' ? toPrice(meta['product:price:amount'] ?? meta['og:price:amount'] ?? meta.price) : 0;
  const price = (product && offerPrice(product)) || metaPrice;
  if (!product && !price && !/product/.test(meta['og:type'] ?? '')) return null;

  const name = typeof product?.name === 'string' ? decode(product.name) : (meta['og:title'] ?? '').replace(/\s+[|–]\s+[^|–]*$/, '');
  const picture = list(product?.image)[0];
  const image = meta['og:image'] || (typeof picture === 'string' ? picture : String((picture as Json | undefined)?.url ?? ''));
  return { title: name.slice(0, 120).trim(), price, image: /^https:\/\//.test(image) ? image : null };
}

/** Nama dari tautan, dipakai kalau tokonya tidak bisa dibaca: "/Mouse-Wireless-i.12.34" menjadi "Mouse Wireless". */
export function titleFromUrl(url: string): string {
  const part = url.replace(/[?#].*$/, '').replace(/^https?:\/\/[^/]+/, '').split('/').filter(Boolean).pop() ?? '';
  let name = part;
  try {
    name = decodeURIComponent(part);
  } catch {
    // Tautan dengan % yang tidak sah dipakai apa adanya.
  }
  name = name.replace(/\.html?$/, '').replace(/-i\.\d+\.\d+$/, '').replace(/-i?\d{6,}(-s\d+)?$/, '').replace(/[-_+]+/g, ' ').trim();
  return / /.test(name) ? name.slice(0, 120) : '';
}
