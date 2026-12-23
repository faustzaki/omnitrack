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
7. "Aman dibelanjakan hari ini": uang dikurangi tagihan rutin dan target tabungan, dibagi sisa hari.
8. Khusus Android: draf otomatis dari notifikasi bank dan e-wallet, catat lewat suara, widget layar utama, dan kunci sidik jari.

## Setup

Untuk development, isi `.env` (semuanya boleh kosong; database dan API key juga bisa diisi dari Pengaturan):

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_GEMINI_API_KEY=
```

Catatan: variabel `EXPO_PUBLIC_*` ikut tertanam di aplikasi, jadi jangan bagikan APK berisi API key pribadimu ke orang lain.

## Tech Stack

Aplikasi ini menggunakan teknologi modern untuk memastikan performa yang cepat dan stabil:

1. Core Framework: Expo dan React Native dengan TypeScript.
2. Desain UI: StyleSheet React Native, desain flat dengan mode terang/gelap.
3. Database Lokal: expo-sqlite untuk penyimpanan data offline di HP.
4. Database Cloud: Supabase (Postgres) untuk penyimpanan data utama dan sinkronisasi cloud.
5. State Management: Zustand untuk ngatur state aplikasi secara ringan.
6. Grafik: grafik batang sederhana untuk laporan.
7. AI: Google Gemini untuk scan struk, saran otomatis, dan chat.

## Update Otomatis (EAS Update)

Setiap push ke `main` diproses oleh `.eas/workflows/deploy.yml`: perubahan JavaScript dikirim sebagai update OTA, sedangkan perubahan native menghasilkan APK baru yang perlu diinstal.

Setup sekali di expo.dev:

1. Buka project OmniTrack, lalu hubungkan repository GitHub ini di pengaturan project.
2. Isi environment variables untuk environment `production`: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_GEMINI_API_KEY`.
3. Siapkan Android keystore di bagian Credentials (kalau belum ada).

Update diunduh saat aplikasi dibuka dan dipakai pada pembukaan berikutnya.

## Rilis dan pembaruan

APK terbaru ada di [Releases](https://github.com/faustzaki/omnitrack/releases/latest). Aplikasi mengecek versi baru saat dibuka, atau lewat Pengaturan → Cek pembaruan.

- **APK baru** (ikon, izin, paket native, atau SDK berubah): naikkan `version` dan `versionCode` di `app.json`, commit, jalankan `bash scripts/build-apk.sh`, lalu buat rilis GitHub bertag `v<version>` dengan APK-nya.
- **Perubahan kecil** (tampilan, teks, logika): `npx eas-cli update --channel production --environment production`. Hanya sampai ke APK dengan `version` yang sama, jadi jangan dipakai untuk perubahan native.

Kunci tanda tangan APK disimpan di luar repo. Kalau hilang, APK baru tidak bisa dipasang menimpa yang lama.

## Database (pilihan)

Buat proyek di Supabase, jalankan [`supabase/schema.sql`](supabase/schema.sql) di SQL Editor, isi alamat dan kunci anon di Pengaturan → Data, lalu daftar atau masuk. Tiap akun hanya bisa membaca datanya sendiri. Di HP baru, masuk dengan akun yang sama untuk memulihkan data.

Tautan konfirmasi email dari Supabase bisa membuka halaman galat; akunnya tetap aktif. Konfirmasi bisa dimatikan di Authentication → Sign In / Providers → Email.

## Modul native

`modules/omni-native` berisi pembaca notifikasi bank, widget, dan pengenal suara. Daftar aplikasi bank dan cara membacanya ada di `src/lib/bankNotif.ts`, jadi format baru bisa ditambahkan tanpa membuat APK baru.
