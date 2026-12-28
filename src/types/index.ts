// ============================================================
// OmniTrack — TypeScript Interfaces
// Mirrors Supabase schema + local SQLite sync columns
// ============================================================

/** Sync action types for offline-first queue */
export type SyncAction = 'INSERT' | 'UPDATE' | 'DELETE';

/** Syncable table names that support offline-first */
export type SyncableTable = 'transactions' | 'grab_logs' | 'tasks' | 'saving_goals' | 'saving_records' | 'settings' | 'wallets' | 'transfers' | 'budgets' | 'recurring' | 'wishlist';

// ────────────────────────────────────────────────────────────
// Base row — common columns shared by all local tables
// ────────────────────────────────────────────────────────────
export interface BaseRow {
  id: string;
  user_id: string;
  synced: number; // 0 = pending, 1 = synced
  sync_action: SyncAction;
  created_at: string;
}

// ────────────────────────────────────────────────────────────
// Transactions
// ────────────────────────────────────────────────────────────
export type TransactionType = 'income' | 'expense';

export interface Transaction extends BaseRow {
  type: TransactionType;
  amount: number;
  category: string;
  note: string | null;
  date: string; // ISO date string (YYYY-MM-DD)
  wallet_id?: string | null;
}

/** Payload for inserting a new transaction (auto-generated fields omitted) */
export interface InsertTransactionPayload {
  id: string;
  user_id: string;
  type: TransactionType;
  amount: number;
  category: string;
  note: string | null;
  date: string;
  wallet_id?: string | null;
}

// ────────────────────────────────────────────────────────────
// Grab Logs
// ────────────────────────────────────────────────────────────
export interface GrabLog extends BaseRow {
  date: string;
  net_income: number;
  tips: number;
  fuel_cost: number;
  total_profit: number; // computed locally: net_income + tips - fuel_cost
  note: string | null;
}

/** Payload for inserting a new grab log (auto-generated fields omitted) */
export interface InsertGrabLogPayload {
  id: string;
  user_id: string;
  date: string;
  net_income: number;
  tips: number;
  fuel_cost: number;
  note: string | null;
}

// ────────────────────────────────────────────────────────────
// Tasks
// ────────────────────────────────────────────────────────────
export interface TaskRow extends BaseRow {
  title: string;
  is_completed: boolean;
  expires_at?: string | null;
  notification_id?: string | null;
}

export interface InsertTaskPayload {
  id: string;
  user_id: string;
  title: string;
  is_completed?: boolean;
  expires_at?: string | null;
  notification_id?: string | null;
}

// ────────────────────────────────────────────────────────────
// Savings
// ────────────────────────────────────────────────────────────
export interface SavingGoal extends BaseRow {
  title: string;
  target_amount: number;
  source: string;
  target_date: string | null;
  frequency: string | null;
  notes: string | null;
}

export interface InsertSavingGoalPayload {
  id: string;
  user_id: string;
  title: string;
  target_amount: number;
  source: string;
  target_date?: string | null;
  frequency?: string | null;
  notes?: string | null;
}

export interface SavingRecord extends BaseRow {
  saving_goal_id: string;
  amount: number;
  date: string;
}

export interface InsertSavingRecordPayload {
  id: string;
  user_id: string;
  saving_goal_id: string;
  amount: number;
  date: string;
}

// ────────────────────────────────────────────────────────────
// AI Chat History
// ────────────────────────────────────────────────────────────
export interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  image_uri?: string | null;
  is_preview?: boolean | number;
  preview_data?: string | null;
  created_at: string;
}

export interface InsertChatMessagePayload {
  session_id?: string;
  id: string;
  sender: 'user' | 'ai';
  text: string;
  image_uri?: string | null;
  is_preview?: boolean | number;
  preview_data?: string | null;
}

// ────────────────────────────────────────────────────────────
// Settings
// ────────────────────────────────────────────────────────────
export interface SettingsRow extends BaseRow {
  daily_target: number;
  grab_target: number;
  haptic_enabled: boolean | number;
}

export interface InsertSettingsPayload {
  id: string;
  user_id: string;
  daily_target: number;
  grab_target: number;
  haptic_enabled: boolean | number;
}

// ────────────────────────────────────────────────────────────
// Dompet, transfer, budget, transaksi berulang
// ────────────────────────────────────────────────────────────
export interface Wallet extends BaseRow {
  name: string;
  initial_balance: number;
  /** 1: tabungan atau investasi, tidak dihitung sebagai uang belanja. */
  invest?: number | null;
}

export interface Transfer extends BaseRow {
  from_wallet_id: string;
  to_wallet_id: string;
  amount: number;
  date: string;
}

export interface Budget extends BaseRow {
  category: string;
  amount: number; // batas per bulan
}

export interface Recurring extends BaseRow {
  /** 'transfer': pindah dana antar dompet, misalnya DCA. */
  type: TransactionType | 'transfer';
  /** Untuk pindah dana: yang keluar dari dompet asal, termasuk potongan. */
  amount: number;
  category: string;
  note: string | null;
  wallet_id: string | null;
  frequency: 'weekly' | 'monthly';
  next_date: string;
  anchor_day: number;
  /** Hari 0 (Minggu) sampai 6, atau tanggal 1 sampai 31, dipisah koma. Kosong di jadwal lama. */
  days?: string | null;
  to_wallet_id?: string | null;
  /** Potongan broker atau biaya admin, bagian dari `amount`. */
  fee?: number | null;
  /** 1: dicatat sendiri saat jatuh tempo. */
  auto?: number | null;
}

export interface WishItem extends BaseRow {
  title: string;
  url: string | null;
  price: number;
  /** Harga sebelum perubahan terakhir. */
  old_price: number | null;
  image: string | null;
  note: string | null;
  checked_at: string | null;
  bought: number;
}
