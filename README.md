# 🚀 OmniTrack

**OmniTrack** adalah *Personal Daily Super App* berbasis mobile yang dirancang khusus untuk membantu mahasiswa mengelola produktivitas harian dan keuangan mereka secara terpadu. Aplikasi ini menjawab dua tantangan utama sekaligus: pengelolaan keuangan pribadi secara cerdas dan pencatatan operasional khusus bagi mahasiswa yang bekerja paruh waktu sebagai pengemudi **Grab**.

Aplikasi ini dikembangkan dengan arsitektur **Offline-First** serta dibalut dengan desain UI yang sangat premium bertema **Ultra Dark Glassmorphism**.

---

## 📱 Tentang Aplikasi (What is OmniTrack?)

OmniTrack menggabungkan beberapa modul penting dalam satu pintu masuk (Command Center Dashboard):

1.  **Modul Keuangan (Finance & Budgeting)**:
    *   Mencatat pemasukan dan pengeluaran umum berdasarkan kategori.
    *   Penghitungan saldo bersih secara otomatis (Saldo Umum + Profit Grab).
    *   **Budget Alert**: Indikator visual real-time pada dashboard jika pengeluaran harian melebihi target batas yang ditentukan.
2.  **Modul Grab Driver Log**:
    *   Pencatatan log harian kerja Grab secara manual (pendapatan bersih/netto, tips pelanggan, dan pengeluaran BBM).
    *   **Weekly Analytics Chart**: Grafik pendapatan mingguan berbasis Skia untuk memantau performa hasil kerja.
3.  **Checklist Tugas Kuliah**:
    *   Manajer tugas kuliah sederhana langsung di dashboard utama untuk menjaga keseimbangan antara belajar dan bekerja.
4.  **Offline-First & Auto Sync**:
    *   Aplikasi tetap dapat digunakan 100% secara offline di perjalanan atau area minim sinyal. Data disimpan secara lokal di perangkat dan otomatis disinkronkan ke cloud saat internet kembali terhubung.

---

## 🛠️ Tech Stack yang Digunakan

OmniTrack dibangun di atas teknologi modern berkinerja tinggi untuk memastikan performa yang mulus dan pengalaman pengguna yang luar biasa:

### 🌟 Core & UI
*   **Framework**: [Expo](https://expo.dev/) & [React Native](https://reactnative.dev/) (Managed Workflow)
*   **Bahasa Pemrograman**: [TypeScript](https://www.typescriptlang.org/) (Strict Type Safety)
*   **Desain System**: [NativeWind](https://www.nativewind.dev/) (Tailwind CSS untuk React Native)
*   **Visual Style**: Premium *Ultra Dark Liquid Glassmorphism* (dengan efek blur, border transparan, dan gradient halus)
*   **Haptic Feedback**: Menggunakan `expo-haptics` untuk respon taktil pada interaksi penting

### 🗄️ Database & State Management
*   **Database Lokal**: [expo-sqlite](https://docs.expo.dev/versions/latest/sdk/sqlite/) (Engine database lokal yang cepat & efisien untuk mendukung offline-first)
*   **Database Cloud**: [Supabase](https://supabase.com/) (PostgreSQL & Realtime Sync Engine)
*   **State Management**: [Zustand](https://github.com/pmndrs/zustand) (State management yang ringan dan cepat)
*   **Form & Validation**: [React Hook Form](https://react-hook-form.com/) & [Zod](https://zod.dev/)

### 📊 Charts & Analytics
*   **Grafik**: [victory-native](https://formidable.com/open-source/victory-native/) (Grafik berkinerja tinggi yang didukung oleh Skia)

---

## 🔄 Alur Kerja Offline-First
Aplikasi menggunakan mekanisme sinkronisasi kustom:
```
[User Input] ──> [SQLite Local DB] ──> [Local Sync Queue]
                                             │
                                   (Koneksi Internet Mendeteksi)
                                             ▼
                                     [Supabase Cloud DB]
```
Hal ini menjamin **zero data loss** (tidak ada data hilang) dan performa instan tanpa menunggu loading network saat menginput data di jalan.

---

## 🚀 Setup & Pengembangan Lokal

1.  **Clone Repository**:
    ```bash
    git clone https://github.com/faustzaki/omnitrack.git
    cd omnitrack
    ```

2.  **Instalasi Dependensi**:
    ```bash
    npm install
    ```

3.  **Variabel Lingkungan (Environment Variables)**:
    Buat file `.env` di folder root `omnitrack` dan masukkan credentials Supabase Anda:
    ```env
    EXPO_PUBLIC_SUPABASE_URL=your-supabase-project-url
    EXPO_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
    ```

4.  **Menjalankan Aplikasi**:
    ```bash
    npx expo start
    ```
