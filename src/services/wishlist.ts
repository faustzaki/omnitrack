// Harga wishlist: halaman tokonya dibuka langsung dari HP ini, tanpa server perantara.
import { parseShopPage, type ShopPage } from '../lib/shopPage';
import { dataChanged } from '../lib/toast';
import type { WishItem } from '../types';
import { appVersion } from './appUpdate';
import { listRows, saveRow } from './localDb';

// Tanpa nama yang jelas, sebagian toko mengirim halaman kosong ke klien bawaan Android.
const AGENT = `OmniTrack/${appVersion || '1'} (Android)`;
const STALE = 12 * 3600 * 1000;

/** Null kalau tokonya tidak bisa dibuka atau tidak menampilkan produknya. */
export async function readShop(url: string): Promise<ShopPage | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 20000);
  try {
    const res = await fetch(url, { signal: abort.signal, headers: { 'User-Agent': AGENT, Accept: 'text/html', 'Accept-Language': 'id-ID,id;q=0.9' } });
    return res.ok ? parseShopPage(await res.text()) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Memperbarui harga satu per satu. `force`: termasuk yang baru dicek. Mengembalikan jumlah yang terbaca. */
export async function refreshPrices(items: WishItem[], force = false): Promise<number> {
  let read = 0;
  let changed = false;
  for (const item of items) {
    if (!item.url || item.bought || (!force && Date.now() - Date.parse(item.checked_at ?? '') < STALE)) continue;
    const page = await readShop(item.url);
    // Dibaca ulang karena bisa saja diubah atau dihapus selama tokonya dibuka.
    const now = (await listRows<WishItem>('wishlist')).find((w) => w.id === item.id);
    if (!now || now.url !== item.url) continue;
    const price = page?.price || now.price;
    if (page?.price) read++;
    await saveRow('wishlist', { ...now, price, old_price: price !== now.price && now.price > 0 ? now.price : now.old_price, image: page?.image ?? now.image, checked_at: new Date().toISOString() } as unknown as Record<string, string | number | null>);
    changed = true;
  }
  if (changed) dataChanged();
  return read;
}
