// ============================================================
// OmniTrack — TypeScript Interfaces
// Mirrors Supabase schema + local SQLite sync columns
// ============================================================

/** Sync action types for offline-first queue */
export type SyncAction = 'INSERT' | 'UPDATE' | 'DELETE';

/** Syncable table names that support offline-first */
export type SyncableTable = 'transactions' | 'grab_logs' | 'tasks' | 'saving_goals' | 'saving_records' | 'settings';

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

/** Priority levels for tasks */
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

/** Reminder offset types relative to due date/time */
export type TaskReminderType = 'none' | 'at_due' | '10m' | '30m' | '1h' | '1d';

/** Repeat frequency types for recurring tasks */
export type TaskRepeatType = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

export interface TaskRow extends BaseRow {
  title: string;
  is_completed: boolean;
  notes?: string | null;
  due_date?: string | null;            // format: YYYY-MM-DD
  due_time?: string | null;            // format: HH:MM
  priority?: TaskPriority | null;
  reminder_type?: TaskReminderType | null;
  repeat_type?: TaskRepeatType | null;
  repeat_custom_config?: string | null; // JSON string, e.g. {"days":[1,4]} for Mon & Thu
  expires_at?: string | null;          // ISO string — backward compatibility
  notification_id?: string | null;
  completed_at?: string | null;        // ISO timestamp saat selesai
  series_id?: string | null;           // ID seri recurring (UUID/timestamp)
  source_task_id?: string | null;      // ID task asal yang melahirkan task ini
  updated_at?: string | null;          // ISO timestamp update terakhir
  /** @deprecated — use reminder_type instead */
  reminder_advance?: number | null;
}

export interface InsertTaskPayload {
  id: string;
  user_id: string;
  title: string;
  is_completed?: boolean;
  notes?: string | null;
  due_date?: string | null;
  due_time?: string | null;
  priority?: TaskPriority | null;
  reminder_type?: TaskReminderType | null;
  repeat_type?: TaskRepeatType | null;
  repeat_custom_config?: string | null;
  expires_at?: string | null;
  notification_id?: string | null;
  completed_at?: string | null;
  series_id?: string | null;
  source_task_id?: string | null;
  updated_at?: string | null;
  /** @deprecated — use reminder_type instead */
  reminder_advance?: number | null;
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
