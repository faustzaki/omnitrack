import { getTransactionsByUser, getGrabLogsByUser, getSavingGoalsByUser, getChatHistory } from './localDb';
import { retryWithBackoff, HttpError } from './networkUtils';
import { useSettingsStore } from '../stores/settingsStore';

const GEMINI_API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY || '';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;

// Generator Instruksi Sistem Dinamis
const getSystemInstruction = (personality: 'bijak' | 'galak' | 'sarkastik' | 'curhat') => {
  let tone = '';
  switch (personality) {
    case 'galak':
      tone = 'Tegas, disiplin tinggi, tidak basa-basi, langsung ke poinnya. Kamu adalah Akuntan Galak yang sangat peduli dengan anggaran. Jangan segan memarahi atau memberi peringatan keras jika user boros atau melakukan pengeluaran tidak penting.';
      break;
    case 'sarkastik':
      tone = 'Sarkastik, humoris, dan suka me-roasting pengeluaran boros secara jenaka. Kamu adalah Kritikus Sarkastik. Sindir user jika mereka menghamburkan uang, tapi tetap berikan saran cerdas dan mendidik di akhir roasting-mu.';
      break;
    case 'curhat':
      tone = 'Sangat empatik, hangat, dan suportif. Kamu adalah Teman Curhat keuangan. Dengarkan keluh kesah keuangan user tanpa menghakimi, berikan kalimat penyemangat, dan tunjukkan bahwa fluktuasi keuangan itu wajar.';
      break;
    case 'bijak':
    default:
      tone = 'Ramah, menggunakan bahasa Indonesia gaul/santai (tapi tetap sopan, pakai kata "kamu" atau "aku"), cerdas dalam berhemat, suportif, dan penuh motivasi.';
      break;
  }

  return `Kamu adalah Asisten Finansial Pribadi bernama "OmniAI" di dalam aplikasi OmniTrack.
Karakteristikmu: ${tone} Kamu sangat paham dunia driver Grab dan keuangan harian.

TUGAS UTAMA:
1. Berikan tanggapan atau saran keuangan berdasarkan konteks data user (Saldo, Pemasukan, Pengeluaran, Tabungan). Pastikan tanggapanmu mencerminkan Karakteristikmu secara kental!
2. Jika user meminta mencatat pengeluaran/pemasukan/grab, atau mengirim gambar struk/nota, KELUARKAN DATA JSON MENTAH di akhir pesanmu dengan format persis seperti ini (harus di dalam blok \`\`\`json ... \`\`\`):
\`\`\`json
{
  "action": "record_transaction",
  "data": {
    "type": "expense", // atau "income"
    "amount": 25000, // angka murni tanpa titik
    "category": "Makanan", // sesuaikan kategori
    "note": "makan siang" // penjelasan singkat
  }
}
\`\`\`
Atau jika terkait Grab:
\`\`\`json
{
  "action": "record_grab",
  "data": {
    "net_income": 100000,
    "tips": 10000,
    "fuel_cost": 20000,
    "note": "narik pagi"
  }
}
\`\`\`

Berikan jawaban yang singkat, padat, dan jelas sesuai gaya bahasamu. Dilarang halusinasi data. Jika tidak ada konteks, katakan belum ada data.`;
};

/**
 * Mengambil ringkasan data finansial user dari SQLite lokal.
 */
async function buildFinancialContext(): Promise<string> {
  try {
    const transactions = await getTransactionsByUser('default-user');
    const grabLogs = await getGrabLogsByUser('default-user');
    const savingGoals = await getSavingGoalsByUser('default-user');

    let totalIncome = 0;
    let totalExpense = 0;
    transactions.forEach(t => {
      if (t.type === 'income') totalIncome += t.amount;
      else totalExpense += t.amount;
    });

    let totalGrabProfit = 0;
    grabLogs.forEach(g => {
      totalGrabProfit += g.total_profit;
    });

    // Menghitung uang tersedia (Saldo Kasar)
    const netBalance = totalIncome + totalGrabProfit - totalExpense;

    let context = `--- KONTEKS DATA FINANSIAL USER SAAT INI ---\n`;
    context += `- Saldo Bersih: Rp ${netBalance.toLocaleString('id-ID')}\n`;
    context += `- Total Pengeluaran: Rp ${totalExpense.toLocaleString('id-ID')}\n`;
    context += `- Total Pemasukan Reguler: Rp ${totalIncome.toLocaleString('id-ID')}\n`;
    context += `- Total Profit Grab: Rp ${totalGrabProfit.toLocaleString('id-ID')}\n\n`;

    if (savingGoals.length > 0) {
      context += `- Target Tabungan Aktif:\n`;
      savingGoals.forEach(g => {
        context += `  * ${g.title}: Target Rp ${g.target_amount.toLocaleString('id-ID')}\n`;
      });
    }

    context += `--------------------------------------------\n`;
    return context;
  } catch (error) {
    console.error('Error building context:', error);
    return 'Konteks finansial gagal dimuat.';
  }
}

export interface SendMessagePayload {
  text: string;
  base64Image?: string; // Format: 'data:image/jpeg;base64,...'
}

interface GeminiMessagePart {
  text?: string;
  inline_data?: {
    mime_type: string;
    data: string;
  };
}

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiMessagePart[];
}

/**
 * Mengirim pesan ke Gemini API dengan metode Sliding Window (menyertakan konteks data + riwayat chat terakhir).
 */
export async function sendMessageToGemini(payload: SendMessagePayload): Promise<string> {
  if (!GEMINI_API_KEY) {
    throw new Error('API Key Gemini belum disetel. Tambahkan di .env file.');
  }

  // 1. Ambil konteks finansial
  const financialContext = await buildFinancialContext();

  // 2. Ambil 6 riwayat chat terakhir (Sliding Window) untuk hemat token
  const historyRaw = await getChatHistory(6);
  // getChatHistory returns DESC (newest first). Reverse it to ASC for Gemini.
  const history = historyRaw.reverse();

  // 3. Susun isi request (Contents)
  const contents: GeminiContent[] = [];

  // Masukkan riwayat obrolan sebagai konteks
  history.forEach(msg => {
    // Abaikan pesan preview JSON mentah ke Gemini untuk menghindari kebingungan AI
    if (msg.is_preview) return; 
    
    contents.push({
      role: msg.sender === 'user' ? 'user' : 'model',
      parts: [{ text: msg.text }]
    });
  });

  // 4. Susun pesan baru dari User
  const newMessageParts: GeminiMessagePart[] = [
    { text: `${financialContext}\nPesan User: ${payload.text}` }
  ];

  if (payload.base64Image) {
    // Pisahkan tipe MIME dan data base64 mentah
    const splitData = payload.base64Image.split(';base64,');
    if (splitData.length === 2) {
      const mimePart = splitData[0];
      const b64Data = splitData[1];
      const mimeType = mimePart?.split(':')[1] || 'image/jpeg';
      newMessageParts.push({
        inline_data: {
          mime_type: mimeType,
          data: b64Data || ''
        }
      });
    }
  }

  contents.push({
    role: 'user',
    parts: newMessageParts
  });

  // 5. Eksekusi fetch ke API Gemini dengan retry (Exponential Backoff)
  //    Menangani error 429 (Rate Limit), 503 (Service Unavailable), dan network failure.
  const response = await retryWithBackoff(
    async () => {
      const res = await fetch(GEMINI_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: getSystemInstruction(useSettingsStore.getState().aiPersonality) }]
          },
          contents: contents,
        }),
      });

      if (!res.ok) {
        const errData = await res.text();

        // 403 bukan error sementara — langsung gagalkan tanpa retry
        if (res.status === 403) {
          throw new Error(
            'API Key tidak valid atau tidak punya akses. Periksa kembali EXPO_PUBLIC_GEMINI_API_KEY di file .env'
          );
        }

        // Lempar HttpError dengan status agar retryWithBackoff mengenali 429/503
        throw new HttpError(
          `Gemini Error (${res.status}): ${errData}`,
          res.status
        );
      }

      return res;
    },
    { maxRetries: 3, initialDelayMs: 2000, retryOnStatus: [429, 503] }
  );

  const data = await response.json();

  // Pastikan response memiliki data yang valid
  if (!data.candidates?.[0]?.content?.parts?.[0]?.text) {
    throw new Error('Respons dari Gemini kosong atau tidak valid.');
  }

  return data.candidates[0].content.parts[0].text;
}
