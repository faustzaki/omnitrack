# OmniTrack

Aplikasi tracker harian offline-first yang dirancang khusus buat mahasiswa yang pengen ngatur keuangan dengan gampang.

## Tentang Aplikasi

OmniTrack adalah aplikasi tracking keuangan pribadi. Data disimpan di HP dulu, lalu disinkronkan ke Supabase saat online.

1. Catat transaksi: form, catat cepat ("kopi 18rb", bisa offline), atau scan struk.
2. Dompet: tunai, bank, e-wallet, dan transfer antar dompet.
3. Budget bulanan per kategori dan batas pengeluaran harian.
4. Transaksi rutin dengan pengingat jatuh tempo, serta target tabungan.
5. Laporan bulanan per kategori dan tren 6 bulan.
6. Insight otomatis di beranda (offline), saran AI harian, dan chat OmniAI.

## Setup

Jalankan `supabase/migrations/001_finance.sql` sekali di Supabase, lalu isi `.env`:

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_GEMINI_API_KEY=
```

Catatan: variabel `EXPO_PUBLIC_*` ikut tertanam di aplikasi, jadi jangan bagikan APK berisi API key pribadimu ke orang lain.

## Tech Stack

Aplikasi ini menggunakan teknologi modern untuk memastikan performa yang cepat dan stabil:

1. Core Framework: Expo dan React Native dengan TypeScript.
2. Desain UI: NativeWind (Tailwind CSS untuk React Native) dan StyleSheet, desain flat dengan mode terang/gelap.
3. Database Lokal: expo-sqlite untuk penyimpanan data offline di HP.
4. Database Cloud: Supabase (Postgres) untuk penyimpanan data utama dan sinkronisasi cloud.
5. State Management: Zustand untuk ngatur state aplikasi secara ringan.
6. Form & Validasi: React Hook Form dan Zod.
7. Grafik: grafik batang sederhana untuk laporan.
8. AI: Google Gemini untuk scan struk, saran otomatis, dan chat.
