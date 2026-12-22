const pad = (n: number) => String(n).padStart(2, '0');

/** Tanggal lokal YYYY-MM-DD (toISOString memakai UTC, jadi mundur sehari sebelum jam 7 WIB). */
export const localDate = (d: Date = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const parseDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
};

export const rupiah = (n: number) =>
  `${n < 0 ? '-' : ''}Rp ${Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;

export const groupDigits = (n: number) => (n ? rupiah(n).replace('Rp ', '') : '');
export const toNumber = (s: string) => Number(s.replace(/\D/g, '')) || 0;

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const EXPENSE_CATEGORIES = ['Makanan', 'Transport', 'Belanja', 'Tagihan', 'Kuliah', 'Hiburan', 'Kesehatan', 'Lainnya'];
export const INCOME_CATEGORIES = ['Gaji', 'Uang Saku', 'Usaha', 'Bonus', 'Pemasukan'];

export const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
