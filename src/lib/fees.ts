// Perkiraan biaya admin pindah dana di Indonesia. Tarif resmi tiap bank bisa beda dan berubah,
// jadi ini hanya saran yang bisa diketuk, bukan angka pasti.
import { BANK_APPS } from './bankNotif';
import { rupiah } from './format';
import { tr } from './i18n';

export type FeeOption = { label: string; amount: number };

const EWALLETS = ['GoPay', 'OVO', 'DANA', 'ShopeePay', 'LinkAja'];
const BANKS = [...new Set(Object.values(BANK_APPS).map((b) => b.wallet))].filter((w) => !EWALLETS.includes(w) && w !== 'Flip');

const match = (names: string[], wallet: string) => names.find((n) => new RegExp(`\\b${n}\\b`, 'i').test(wallet));

/** `last`: biaya yang terakhir dipakai untuk pasangan dompet yang sama. */
export function feeOptions(from: string, to: string, last?: number): FeeOption[] {
  const fromBank = match(BANKS, from);
  const toBank = match(BANKS, to);
  const fromPay = match(EWALLETS, from);
  const toPay = match(EWALLETS, to);
  const out: [string, number][] = [];
  if (fromBank && toBank) {
    if (fromBank === toBank) out.push([tr('Sesama bank'), 0]);
    else out.push(['BI-FAST', 2500], [tr('Transfer online'), 6500], [tr('Kuota gratis'), 0]);
  } else if (fromBank && toPay) out.push([tr('Isi saldo'), 1000], [tr('Isi saldo'), 2000]);
  else if (fromPay && toBank) out.push([tr('Tarik ke bank'), 2500], [tr('Kuota gratis'), 0]);
  else if (fromPay && toPay) out.push(fromPay === toPay ? [tr('Sesama pengguna'), 0] : [tr('Antar e-wallet'), 1000]);
  if (last !== undefined) out.unshift([tr('Terakhir kamu pakai'), last]);
  return out.map(([name, amount]) => ({ amount, label: `${name} ${amount ? rupiah(amount) : tr('Gratis')}` }));
}
