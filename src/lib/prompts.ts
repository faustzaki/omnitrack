// Contoh pertanyaan di layar OmniAI, disusun dari data pengguna dan diganti-ganti.
import { monthKey, monthSummary } from './finance';
import { rupiah } from './format';
import { tr, trName } from './i18n';
import type { Finance } from '../services/financeData';

/** `seed` menentukan giliran mana yang tampil; urutannya berputar, bukan acak murni. */
export function buildPrompts(data: Finance | null | undefined, seed: number, now = new Date()): string[] {
  const out: string[] = [];
  const month = monthSummary(data?.txs ?? [], monthKey(now));
  const top = Object.entries(month.byCategory).sort((a, b) => b[1] - a[1])[0];
  // Kategori sistem tidak enak dijadikan pertanyaan.
  if (top && !['Penyesuaian', 'Biaya admin', 'Lainnya'].includes(top[0])) out.push(tr('Kenapa {0} paling boros bulan ini?', trName(top[0])), tr('Buatkan budget {0} yang masuk akal', trName(top[0])));
  const last = data?.txs.find((t) => t.type === 'expense' && t.note && t.category !== 'Penyesuaian');
  const wallet = data?.wallets.find((w) => w.id === last?.wallet_id)?.name ?? data?.wallets[0]?.name ?? 'Tunai';
  if (last) out.push(tr('Catat {0} {1} pakai {2}', last.note!.slice(0, 30), rupiah(last.amount), trName(wallet)));
  else out.push(tr('Catat makan siang 25 ribu pakai GoPay'));
  const goal = data?.goals.find((g) => g.current_amount < g.target_amount);
  if (goal) out.push(tr('Kapan target {0} bisa tercapai?', goal.title));
  else out.push(tr('Bantu aku bikin target tabungan'));
  if (data?.recurring.length) out.push(tr('Tagihan apa saja yang belum dibayar bulan ini?'));
  else out.push(tr('Bantu catat tagihan rutinku'));
  const over = data?.budgets.find((b) => (month.byCategory[b.category] ?? 0) >= b.amount * 0.8);
  if (over) out.push(tr('Budget {0} hampir habis, gimana cara ngeremnya?', trName(over.category)));
  if ((data?.wallets.length ?? 0) > 1) out.push(tr('Uangku paling banyak numpuk di mana?'), tr('Biaya transfer termurah dari bankku ke e-wallet?'));
  out.push(tr('Pengeluaran terbesarku bulan ini apa?'), tr('Bandingkan bulan ini dengan bulan lalu'), tr('Hari ini aman jajan berapa?'), tr('Ada pengeluaran kecil yang diam-diam bikin boros?'));

  const unique = [...new Set(out)];
  return Array.from({ length: Math.min(3, unique.length) }, (_, i) => unique[(seed * 3 + i) % unique.length]!);
}
