// Kategori bawaan ditambah kategori buatan pengguna, yang dikumpulkan dari datanya sendiri.
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from './format';

export const OTHER = 'Lainnya';
/** Selisih saat saldo dicocokkan dengan aplikasi bank; bukan belanja hari ini. */
export const ADJUSTMENT = 'Penyesuaian';
/** Dibuat oleh aplikasi sendiri, jadi tidak ditawarkan sebagai pilihan. */
const SYSTEM = ['Transfer', ADJUSTMENT];

type Source = { type?: string; category: string };

export function categoriesFor(type: 'income' | 'expense', rows: Source[] = []): string[] {
  const base = (type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).filter((c) => c !== OTHER);
  const known = new Set([...base, OTHER, ...SYSTEM].map((c) => c.toLowerCase()));
  const custom: string[] = [];
  for (const r of rows) {
    const key = r.category.toLowerCase();
    if ((r.type ?? 'expense') !== type || known.has(key)) continue;
    known.add(key);
    custom.push(r.category);
  }
  return [...base, ...custom.sort((a, b) => a.localeCompare(b)), OTHER];
}

/** Nama yang disimpan: kategori baru kalau "Lainnya" diisi, atau ejaan yang sudah ada. */
export function resolveCategory(picked: string, typed: string, options: string[]): string {
  const name = typed.trim().replace(/\s+/g, ' ');
  if (picked !== OTHER || !name) return picked;
  return options.find((c) => c.toLowerCase() === name.toLowerCase()) ?? name[0]!.toUpperCase() + name.slice(1);
}
