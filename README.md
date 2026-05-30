# OmniTrack

Aplikasi tracker harian offline-first yang dirancang khusus buat mahasiswa yang pengen ngatur keuangan sekaligus nyatet log kerja sampingan sebagai driver Grab.

## Tentang Aplikasi

OmniTrack dibikin untuk menyelesaikan masalah mahasiswa, terutama yang kuliah sambil kerja part-time jadi driver Grab. Aplikasi ini punya beberapa fitur utama:

1. Modul Keuangan: Buat nyatet pemasukan dan pengeluaran harian biar tidak boros. Ada fitur Budget Alert yang bakal ngasih peringatan kalau pengeluaran harian sudah melewati batas aman.
2. Modul Grab Driver Log: Khusus buat nyatet hasil narik Grab mulai dari pendapatan bersih, tips dari penumpang, sampai uang bensin. Dilengkapi juga dengan grafik performa mingguan.
3. Checklist Tugas: Fitur sederhana biar tetap ingat tugas kuliah di sela-sela kesibukan narik Grab.
4. Offline-First: Aplikasi tetap bisa dipakai mencatat data meskipun sedang tidak ada sinyal di jalan. Data disimpan di database lokal dan otomatis sinkron ke cloud saat tersambung internet.

## Tech Stack

Aplikasi ini menggunakan teknologi modern untuk memastikan performa yang cepat dan stabil:

1. Core Framework: Expo dan React Native dengan TypeScript.
2. Desain UI: NativeWind (Tailwind CSS untuk React Native) dengan konsep Ultra Dark Glassmorphism.
3. Database Lokal: expo-sqlite untuk penyimpanan data offline di HP.
4. Database Cloud: Supabase (Postgres) untuk penyimpanan data utama dan sinkronisasi cloud.
5. State Management: Zustand untuk ngatur state aplikasi secara ringan.
6. Form & Validasi: React Hook Form dan Zod.
7. Grafik: victory-native berbasis Skia untuk visualisasi data pendapatan.
