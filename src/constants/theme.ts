import { useColorScheme } from 'react-native';
import { useSettingsStore } from '../stores/settingsStore';

export type ThemeId = 'bifrost' | 'tinta' | 'klasik' | 'bukukas' | 'pasar' | 'samudra' | 'polos';
export type BackdropKind = 'none' | 'aura' | 'ruled' | 'dots' | 'glow' | 'serpent';

export type Theme = {
  id: ThemeId;
  name: string;
  desc: string;
  dark: boolean;
  bg: string;
  card: string;
  /** Latar kolom isian. */
  field: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  onPrimary: string;
  /** Warna kedua, dipakai di latar. */
  accent: string;
  green: string;
  red: string;
  amber: string;
  /** Gradien kartu saldo; teks di atasnya memakai onHero. */
  hero: readonly [string, string, ...string[]];
  onHero: string;
  radius: number;
  /** Radius tombol, input, dan chip. */
  control: number;
  borderWidth: number;
  shadow?: string;
  backdrop: BackdropKind;
  font: { body: string; medium: string; semibold: string; bold: string; display: string; /** Judul halaman dan pop up. */ title: string };
  /** Semua bidang satu warna, termasuk logo dan judul. */
  flat?: boolean;
  /** Gaya cetak satu tinta: sudut siku, judul aneka huruf, dither, dan isian yang naik dari bawah. */
  print?: boolean;
};

const inter = { body: 'Inter', medium: 'Inter_Medium', semibold: 'Inter_SemiBold', bold: 'Inter_Bold', display: 'Inter_Bold', title: 'Newsreader' };
// Sans yang bentuknya dekat dengan huruf aplikasi Claude.
const schibsted = { body: 'Schibsted', medium: 'Schibsted_Medium', semibold: 'Schibsted_SemiBold', bold: 'Schibsted_Bold', display: 'Schibsted_SemiBold', title: 'Newsreader' };
const grotesk = { body: 'Grotesk', medium: 'Grotesk_Medium', semibold: 'Grotesk_Bold', bold: 'Grotesk_Bold' };

const bifrost: Theme = {
  id: 'bifrost',
  name: 'Bifrost',
  desc: 'Gradien lime dan lavender di atas arang',
  dark: true,
  bg: '#171618',
  card: '#222123',
  field: '#171618',
  border: '#38363B',
  text: '#F6F0DF',
  muted: '#ABA6A0',
  primary: '#D6EB35',
  onPrimary: '#1B1C0C',
  accent: '#A594E6',
  green: '#B5E35A',
  red: '#FF8A7A',
  amber: '#FFC857',
  hero: ['#AE9DEB', '#F4EEDB', '#E4F07A', '#D2E82B'],
  onHero: '#1A1919',
  radius: 20,
  control: 14,
  borderWidth: 1,
  backdrop: 'aura',
  font: schibsted,
};

const tinta: Theme = {
  id: 'tinta',
  name: 'Tinta',
  desc: 'Satu tinta hitam di kertas, dengan Jörmungandr sang ular Midgard',
  dark: false,
  bg: '#ECECEA',
  card: '#ECECEA',
  field: '#ECECEA',
  border: '#0C0C0C',
  text: '#0C0C0C',
  muted: '#55554F',
  primary: '#0C0C0C',
  onPrimary: '#ECECEA',
  accent: '#0C0C0C',
  green: '#0C0C0C',
  // Merah hanya untuk peringatan dan hapus; nominal tetap hitam (lihat Amount).
  red: '#B3261E',
  amber: '#7A4A00',
  hero: ['#0C0C0C', '#0C0C0C'],
  onHero: '#ECECEA',
  radius: 0,
  control: 0,
  borderWidth: 2,
  backdrop: 'serpent',
  font: { body: 'Tight', medium: 'Tight_Medium', semibold: 'Tight_SemiBold', bold: 'Tight_SemiBold', display: 'Tight_Medium', title: 'Bodoni' },
  print: true,
};

const polos: Theme = {
  ...bifrost,
  id: 'polos',
  name: 'Polos',
  desc: 'Warna rata tanpa gradien, satu aksen lime',
  bg: '#141414',
  card: '#1E1E1E',
  field: '#141414',
  border: '#303030',
  text: '#F2F2F2',
  muted: '#A3A3A3',
  accent: '#D6EB35',
  hero: ['#1E1E1E', '#1E1E1E'],
  onHero: '#F2F2F2',
  backdrop: 'none',
  flat: true,
};

const klasikLight: Theme = {
  id: 'klasik',
  name: 'Klasik',
  desc: 'Bersih, ikut mode terang atau gelap',
  dark: false,
  bg: '#F5F6F8',
  card: '#FFFFFF',
  field: '#F5F6F8',
  border: '#E5E7EB',
  text: '#111827',
  muted: '#636B79',
  primary: '#2563EB',
  onPrimary: '#FFFFFF',
  accent: '#2563EB',
  green: '#047857',
  red: '#DC2626',
  amber: '#B45309',
  hero: ['#2563EB', '#1D4ED8'],
  onHero: '#FFFFFF',
  radius: 16,
  control: 12,
  borderWidth: 1,
  backdrop: 'none',
  font: inter,
};

const klasikDark: Theme = {
  ...klasikLight,
  dark: true,
  bg: '#0B0D12',
  card: '#151922',
  field: '#0B0D12',
  border: '#262C38',
  text: '#F3F4F6',
  muted: '#9CA3AF',
  primary: '#60A5FA',
  onPrimary: '#0B0D12',
  accent: '#60A5FA',
  green: '#34D399',
  red: '#F87171',
  amber: '#FBBF24',
  hero: ['#1E3A6E', '#172A4D'],
  onHero: '#F3F4F6',
};

const bukukas: Theme = {
  id: 'bukukas',
  name: 'Buku Kas',
  desc: 'Kertas bergaris dan tinta biru',
  dark: false,
  bg: '#E9F0EC',
  card: '#F9FCFA',
  field: '#FFFFFF',
  border: '#BFD0C8',
  text: '#16264A',
  muted: '#566582',
  primary: '#23408E',
  onPrimary: '#F9FCFA',
  accent: '#C8374A',
  green: '#1D6B45',
  red: '#B7263A',
  amber: '#8A5A00',
  hero: ['#F9FCFA', '#F9FCFA'],
  onHero: '#16264A',
  radius: 4,
  control: 4,
  borderWidth: 1,
  backdrop: 'ruled',
  font: { ...inter, display: 'Fraunces', title: 'Fraunces' },
};

const pasar: Theme = {
  id: 'pasar',
  name: 'Pasar',
  desc: 'Warna berani, garis dan bayangan tebal',
  dark: false,
  bg: '#FFD84A',
  card: '#FFFFFF',
  field: '#FFF6D6',
  border: '#17130B',
  text: '#17130B',
  muted: '#5C5340',
  primary: '#C9301B',
  onPrimary: '#FFFFFF',
  accent: '#17130B',
  green: '#08703C',
  red: '#BF2512',
  amber: '#8A5200',
  hero: ['#FF9CC2', '#FF9CC2'],
  onHero: '#17130B',
  radius: 10,
  control: 8,
  borderWidth: 2,
  shadow: '4px 4px 0px #17130B',
  backdrop: 'dots',
  font: { ...grotesk, display: 'Archivo', title: 'Archivo' },
};

const samudra: Theme = {
  id: 'samudra',
  name: 'Samudra',
  desc: 'Laut dalam dengan cahaya toska',
  dark: true,
  bg: '#061A24',
  card: '#0D2935',
  field: '#08202B',
  border: '#1C4252',
  text: '#E6F6F7',
  muted: '#8FB3BC',
  primary: '#48DCC8',
  onPrimary: '#04211F',
  accent: '#2C7BE0',
  green: '#6BE3A4',
  red: '#FF8D85',
  amber: '#FFC66B',
  hero: ['#0F6E84', '#0B4766'],
  onHero: '#F0FBFB',
  radius: 20,
  control: 14,
  borderWidth: 1,
  backdrop: 'glow',
  font: { ...grotesk, display: 'Grotesk_Bold', title: 'Grotesk_Bold' },
};

/** Urutan tampil di Pengaturan. */
export const THEME_IDS: ThemeId[] = ['bifrost', 'tinta', 'klasik', 'bukukas', 'pasar', 'samudra', 'polos'];

export function getTheme(id: ThemeId, dark: boolean): Theme {
  switch (id) {
    case 'tinta':
      return tinta;
    case 'klasik':
      return dark ? klasikDark : klasikLight;
    case 'bukukas':
      return bukukas;
    case 'pasar':
      return pasar;
    case 'samudra':
      return samudra;
    case 'polos':
      return polos;
    default:
      return bifrost;
  }
}

/** Radius untuk bentuk bulat yang ukurannya tetap; siku di gaya cetak. */
export const round = (c: Theme, radius: number) => (c.print ? 0 : radius);

/** Mode terang/gelap hanya berlaku untuk tema Klasik; tema lain punya warnanya sendiri. */
export function usePrefersDark() {
  const system = useColorScheme();
  const mode = useSettingsStore((s) => s.themeMode);
  return (mode === 'system' ? system : mode) === 'dark';
}

/** Ikut berlangganan bahasa, jadi komponen bertema tergambar ulang saat bahasa diganti. */
export function useTheme(): Theme {
  useSettingsStore((s) => s.language);
  const id = useSettingsStore((s) => s.themeId);
  return getTheme(id, usePrefersDark());
}
