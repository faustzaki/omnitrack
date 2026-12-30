// Membaca notifikasi bank dan dompet digital menjadi draf transaksi. Murni teks, tanpa jaringan.
import { guessCategory } from './finance';

export type BankApp = { app: string; /** Nama dompetnya; satu dompet bisa punya beberapa aplikasi. */ wallet: string };

/** Aplikasi yang boleh dibaca. Notifikasi dari aplikasi lain tidak pernah disentuh. Daftarnya disamakan dengan AndroidManifest modul omni-native. */
export const BANK_APPS: Record<string, BankApp> = {
  'com.gojek.gopay': { app: 'GoPay', wallet: 'GoPay' },
  'com.gojek.app': { app: 'Gojek', wallet: 'GoPay' },
  'ovo.id': { app: 'OVO', wallet: 'OVO' },
  'id.dana': { app: 'DANA', wallet: 'DANA' },
  'com.shopeepay.id': { app: 'ShopeePay', wallet: 'ShopeePay' },
  'com.shopee.id': { app: 'Shopee', wallet: 'ShopeePay' },
  'com.telkom.mwallet': { app: 'LinkAja', wallet: 'LinkAja' },
  'src.com.bni': { app: 'BNI Mobile', wallet: 'BNI' },
  'com.bca': { app: 'BCA mobile', wallet: 'BCA' },
  'com.bca.mybca.omni.android': { app: 'myBCA', wallet: 'BCA' },
  'com.bcadigital.blu': { app: 'blu', wallet: 'blu' },
  'id.co.bri.brimo': { app: 'BRImo', wallet: 'BRI' },
  'id.bmri.livin': { app: 'Livin', wallet: 'Mandiri' },
  'id.bni.wondr': { app: 'wondr BNI', wallet: 'BNI' },
  'com.jago.digitalBanking': { app: 'Jago', wallet: 'Jago' },
  'id.co.bankbkemobile.digitalbank': { app: 'SeaBank', wallet: 'SeaBank' },
  'com.btpn.dc': { app: 'Jenius', wallet: 'Jenius' },
  'com.bsm.activity2': { app: 'BSI Mobile', wallet: 'BSI' },
  'co.id.bankbsi.superapp': { app: 'BYOND BSI', wallet: 'BSI' },
  'com.bnc.finance': { app: 'neobank', wallet: 'neobank' },
  'net.myinfosys.PermataMobileX': { app: 'Permata', wallet: 'Permata' },
  'id.co.cimbniaga.mobile.android': { app: 'OCTO', wallet: 'CIMB Niaga' },
  'id.co.btn.mobilebanking.android': { app: 'BTN', wallet: 'BTN' },
  'com.alloapp.yump': { app: 'Allo Bank', wallet: 'Allo Bank' },
  'id.flip': { app: 'Flip', wallet: 'Flip' },
};

/** Kabar dari dua akun untuk pindah dana yang sama paling lama berselang segini. */
export const PAIR_WINDOW = 300_000;

export type Captured = { id: string; pkg: string; title: string; text: string; time: number };
/** `to`: tujuan pindah dana antar akun sendiri. `topUp`: isi saldo yang pasangannya belum ketemu. */
export type BankDraft = BankApp & { id: string; ids: string[]; to?: BankApp; topUp?: boolean; type: 'income' | 'expense' | 'transfer'; amount: number; note: string; category: string; time: number };

/** "25.000", "25,000.00", dan "25.000,00" semuanya 25000. */
function toAmount(raw: string): number {
  const s = raw.replace(/[.,]+$/, '').replace(/[.,]\d{1,2}$/, '');
  return Number(s.replace(/\D/g, '')) || 0;
}

const FAILED = /\b(gagal|dibatalkan|batal|ditolak|kedaluwarsa|kadaluarsa|failed|declined|cancelled|expired|(gak|ga|tidak) (bisa|dapat) (bayar|diproses|dilakukan)|saldo(nya|mu)? (kamu |anda )?(kurang|tidak (cukup|mencukupi)))\b/;
const PENDING = /(menunggu|segera (bayar|lakukan)|jatuh tempo|selesaikan pembayaran|akan (didebet|dipotong)|belum (dibayar|bayar)|tagihan(mu)? (sudah|telah) (terbit|tersedia)|minta(n)? (uang|transfer|pembayaran)|meminta)/;
const PROMO = /(promo|diskon|voucher|hingga rp|s\.?\/?d\.? rp|mulai (dari )?rp|menangkan|kesempatan|gratis ongkir|yuk\b|limit (kamu|anda)|pinjaman|paylater .*(aktif|tersedia))/;
const SECRET = /\b(otp|kode verifikasi|verification code)\b/;
// Isi saldo hanya memindahkan uang sendiri, jadi mencatatnya akan menghitung dua kali.
const TOP_UP = /\b(top[ -]?up|isi (ulang )?saldo|pengisian saldo)\b/;
const GAME = /\b(diamond|game|voucher|mobile legends|pulsa|paket data|token listrik)\b/;
const OUTGOING = /(\btransfer\b[^\n]*\bke\b(?! rekening (kamu|anda|mu))|\btransfer(mu)? (berhasil|sukses)\b|\b(membayar|pembayaran|bayar|dibayar|mengirim(kan)?|dikirim(kan)?|pengiriman|terkirim|kirim|ditransfer|pembelian|belanja|debit|didebet|uang keluar|dana keluar|tarik tunai|penarikan|menarik (uang|saldo|tunai)|qris|payment|paid|sent|purchase|spent|withdrawal)\b)/;
const INCOMING = /(\b(menerima|uang masuk|dana masuk|transfer masuk|transaksi masuk|refund|pengembalian dana|received|credited)\b|\b(terima|diterima|dapat|transfer|kiriman)\b[^\n]*\b(dari|from)\b|masuk ke (rekening|saldo|rek)|telah masuk|\btrsf dari\b|\bkredit\s+rp|\b(mengirim(i|kan)?|transfer) (kamu|anda)\b|\b(mengirim(kan)?|dikirim(kan)?|ditransfer(kan)?)\b[^\n]{0,40}\b(ke|kepada) (kamu|anda|rekening (kamu|anda))\b)/;
// Pesan yang jelas menyebut sudah berhasil tetap dibaca walau diekori ajakan ("Yuk cek riwayatmu").
const DONE = /\b(berhasil|sukses|successful(ly)?)\b/;
// "Isi saldo Rp 50.000" adalah nominal transaksinya, bukan keterangan sisa saldo.
const MOVED_BALANCE = /\b(isi|isi ulang|pengisian|menerima|terima) saldo\b/g;
const NOT_AMOUNT = /(saldo|sisa|balance|biaya|admin|fee|cashback|limit|poin|points?|hingga|sampai dengan)[^\d\n]{0,25}$/;
const AMOUNT = /(?:\brp|\bidr)\.?\s*(\d[\d.,]*)/;

const STOP = '(?=\\s+(?:sebesar|senilai|sejumlah|berhasil|sukses|pada|tanggal|tgl|menggunakan|pakai|dengan|via|lewat|melalui|telah|sudah|rp|idr|using|with|on|has|was|successful)\\b|\\s*[.,;!(\\n]|\\s+\\d{1,2}[/:]|\\s*-\\s|$)';
const nameAfter = (words: string) => new RegExp(`\\b(?:${words})\\s+(?!rp\\b|idr\\b|rekening (?:kamu|anda)|saldo)([\\p{L}\\d][^\\n]{1,60}?)${STOP}`, 'iu');
const TO = nameAfter('ke|kepada|di|to|at|untuk');
const FROM = nameAfter('dari|from|oleh|by');
/** "dari ANI ke rekening anda": yang diambil hanya ANI. */
const trimTarget = (name: string) => name.replace(/\s+(?:ke|to|masuk)\s.*$/i, '');

/** Aturan yang sama untuk pembaca notifikasi native, dipakai selagi aplikasi tertutup. */
export const notifyRules = (channel: string, title: string, body: string) => ({
  apps: Object.fromEntries(Object.entries(BANK_APPS).map(([pkg, bank]) => [pkg, bank.app])),
  never: [SECRET.source, FAILED.source, PENDING.source],
  promo: [PROMO.source],
  done: DONE.source,
  moves: [INCOMING.source, OUTGOING.source, TOP_UP.source],
  notAmount: NOT_AMOUNT.source,
  movedBalance: MOVED_BALANCE.source,
  amount: AMOUNT.source,
  channel,
  title,
  body,
});

/** Null kalau bukan transaksi yang sudah terjadi. */
export function parseBankNotif(n: Captured): BankDraft | null {
  const bank = BANK_APPS[n.pkg];
  if (!bank) return null;
  const full = `${n.title}\n${n.text}`.replace(/[^\S\n]+/g, ' ').trim();
  const lower = full.toLowerCase();
  if (SECRET.test(lower) || FAILED.test(lower) || PENDING.test(lower) || (PROMO.test(lower) && !DONE.test(lower))) return null;
  const topUp = TOP_UP.test(lower) && !GAME.test(lower);

  // Saldo, biaya, dan cashback di pesan yang sama bukan nominal transaksinya.
  const amount = [...lower.matchAll(new RegExp(AMOUNT, 'g'))]
    .filter((m) => !NOT_AMOUNT.test(lower.slice(0, m.index).replace(MOVED_BALANCE, '')))
    .map((m) => toAmount(m[1]!))[0];
  if (!amount || amount < 100) return null;

  // Isi saldo hanya berguna sebagai pasangan uang keluar dari akun lain; lihat toDrafts.
  if (topUp) return { ...bank, id: n.id, ids: [n.id], topUp, type: 'income', amount, note: bank.app, category: 'Pemasukan', time: n.time };

  // "Transfer dari rekeningmu ke BUDI" itu keluar, kecuali pesannya menyebut uangnya masuk.
  const sent = /\btransfer\b[^\n]*\bdari\b[^\n]*\bke\b(?! rekening (kamu|anda|mu))/.test(lower) && !/\b(masuk|trsf dari)\b/.test(lower)
    // Kabar bahwa kiriman kita sudah sampai tetap pengeluaran.
    || /\b(rek|rekening) (tujuan|penerima)\b/.test(lower);
  const type = INCOMING.test(lower) && !sent ? 'income' : OUTGOING.test(lower) ? 'expense' : null;
  if (!type) return null;

  const body = n.text.replace(/[^\S\n]+/g, ' ');
  const name = (type === 'income' ? FROM : TO).exec(body)?.[1] ?? (type === 'income' ? FROM : TO).exec(n.title)?.[1];
  const note = (type === 'income' && name ? trimTarget(name) : (name ?? bank.app)).trim().replace(/^(merchant|toko)\s+/i, '');
  return { ...bank, id: n.id, ids: [n.id], type, amount, note, category: guessCategory(type, `${note} ${lower}`), time: n.time };
}

/**
 * Satu pembayaran bisa diumumkan dua aplikasi (Gojek dan GoPay), jadi yang kembar digabung.
 * Keluar dari satu akun lalu masuk ke akun lain dengan nominal sama berarti pindah dana sendiri.
 */
export function toDrafts(list: Captured[]): BankDraft[] {
  const out: BankDraft[] = [];
  for (const n of [...list].sort((a, b) => a.time - b.time)) {
    const d = parseBankNotif(n);
    if (!d) continue;
    const twin = out.find((o) => o.app !== d.app && o.type === d.type && !o.topUp && !d.topUp && o.amount === d.amount && d.time - o.time < 120_000);
    const pair = out.find((o) => o.wallet !== d.wallet && o.type !== 'transfer' && o.type !== d.type && o.amount === d.amount && d.time - o.time < PAIR_WINDOW);
    if (twin) twin.ids.push(d.id);
    else if (pair) {
      const [from, to] = pair.type === 'expense' ? [pair, d] : [d, pair];
      out[out.indexOf(pair)] = { ...from, ids: [...pair.ids, ...d.ids], type: 'transfer', to: { app: to.app, wallet: to.wallet }, note: `${from.wallet} → ${to.wallet}`, category: 'Transfer', time: pair.time };
    } else out.push(d);
  }
  return out.filter((d) => !d.topUp).reverse();
}
