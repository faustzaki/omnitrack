// src/services/networkUtils.ts
// ============================================================
// OmniTrack — Reusable Exponential Backoff Retry Utility
// Membungkus operasi asinkron dengan logika retry otomatis
// untuk menangani error sementara (429, 503, network failure).
// ============================================================

/** Konfigurasi opsi retry */
export interface RetryOptions {
  /** Jumlah maksimal percobaan (termasuk percobaan pertama). Default: 3 */
  maxRetries?: number;
  /** Delay awal dalam milidetik sebelum retry pertama. Default: 2000 (2 detik) */
  initialDelayMs?: number;
  /** Pengali eksponensial untuk delay berikutnya. Default: 2 (2s → 4s → 8s) */
  factor?: number;
  /** Daftar HTTP status code yang memicu retry otomatis. Default: [429, 503] */
  retryOnStatus?: number[];
}

/**
 * Error kustom yang menyimpan HTTP status code.
 * Digunakan agar retryWithBackoff bisa mengenali status dari respons HTTP.
 */
export class HttpError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

/**
 * Membungkus fungsi asinkron dengan logika retry menggunakan Exponential Backoff.
 *
 * Jika fungsi `fn` melempar error dengan properti `status` yang termasuk
 * dalam `retryOnStatus`, fungsi akan menunggu selama `delay` milidetik
 * lalu mencoba kembali hingga `maxRetries` tercapai.
 *
 * Mendukung juga deteksi kegagalan jaringan fisik (TypeError / Network request failed).
 *
 * @param fn - Fungsi asinkron yang akan dijalankan
 * @param options - Konfigurasi percobaan ulang
 * @returns Hasil dari fungsi `fn` jika berhasil
 * @throws Error terakhir jika semua percobaan gagal
 *
 * @example
 * ```typescript
 * const response = await retryWithBackoff(
 *   () => fetch('https://api.example.com/data'),
 *   { maxRetries: 3, retryOnStatus: [429, 503] }
 * );
 * ```
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxRetries = 3,
    initialDelayMs = 2000,
    factor = 2,
    retryOnStatus = [429, 503],
  } = options;

  let delay = initialDelayMs;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: unknown) {
      // Ekstraksi HTTP status code dari berbagai format error
      const status = extractStatusCode(error);

      // Deteksi kegagalan koneksi jaringan fisik (tanpa HTTP status)
      const isNetworkError =
        !status && isNetworkFailure(error);

      const isRetryableStatus =
        status !== null && retryOnStatus.includes(status);

      const shouldRetry =
        (isRetryableStatus || isNetworkError) && attempt < maxRetries;

      if (shouldRetry) {
        const reason = status
          ? `HTTP ${status}`
          : 'Network Error';

        console.warn(
          `[retryWithBackoff] Percobaan ${attempt}/${maxRetries} gagal (${reason}). ` +
          `Mencoba kembali dalam ${delay / 1000} detik...`
        );

        await sleep(delay);
        delay *= factor;
        continue;
      }

      // Semua percobaan habis atau bukan error yang bisa di-retry
      throw error;
    }
  }

  // Fallback — seharusnya tidak pernah tercapai
  throw new Error('[retryWithBackoff] Operasi gagal setelah percobaan maksimum.');
}

// ────────────────────────────────────────────────────────────
// Internal helpers
// ────────────────────────────────────────────────────────────

/**
 * Mengekstrak HTTP status code dari objek error yang beragam format.
 * Mendukung: HttpError, objek dengan `.status`, `.statusCode`, `.response.status`.
 */
function extractStatusCode(error: unknown): number | null {
  if (error instanceof HttpError) {
    return error.status;
  }

  if (error !== null && typeof error === 'object') {
    const errObj = error as Record<string, unknown>;

    if (typeof errObj['status'] === 'number') return errObj['status'] as number;
    if (typeof errObj['statusCode'] === 'number') return errObj['statusCode'] as number;

    // Supabase error format: error.response.status
    const response = errObj['response'];
    if (response !== null && typeof response === 'object') {
      const respObj = response as Record<string, unknown>;
      if (typeof respObj['status'] === 'number') return respObj['status'] as number;
    }
  }

  return null;
}

/**
 * Mendeteksi apakah error merupakan kegagalan koneksi jaringan fisik.
 * TypeError biasanya muncul pada `fetch()` ketika jaringan terputus total.
 */
function isNetworkFailure(error: unknown): boolean {
  if (error instanceof TypeError) return true;

  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes('network request failed') ||
      msg.includes('failed to fetch') ||
      msg.includes('network error') ||
      msg.includes('aborted')
    );
  }

  return false;
}

/** Utilitas sleep sederhana berbasis Promise */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
