// ============================================================
// OmniTrack — Local SQLite Database (expo-sqlite)
// Offline-first: semua write masuk ke SQLite dulu,
// lalu di-flush ke Supabase saat online.
// ============================================================

import * as SQLite from 'expo-sqlite';
import type {
  Transaction,
  GrabLog,
  TaskRow,
  InsertTransactionPayload,
  InsertGrabLogPayload,
  InsertTaskPayload,
  InsertSavingGoalPayload,
  InsertSavingRecordPayload,
  SavingGoal,
  SavingRecord,
  BaseRow,
  ChatMessage,
  InsertChatMessagePayload,
  SettingsRow,
  InsertSettingsPayload,
  SyncableTable,
  TaskRepeatType,
} from '../types';

// ────────────────────────────────────────────────────────────
// Singleton database instance
// ────────────────────────────────────────────────────────────
const DB_NAME = 'omnitrack.db';

let _db: SQLite.SQLiteDatabase | null = null;

/**
 * Returns the singleton SQLiteDatabase instance.
 * Creates one on first call via `openDatabaseAsync`.
 */
async function getDb(): Promise<SQLite.SQLiteDatabase> {
  try {
    if (!_db) {
      _db = await SQLite.openDatabaseAsync(DB_NAME);
    }
    return _db;
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unknown SQLite open error';
    throw new Error(`[localDb] Failed to open database: ${message}`);
  }
}

// ────────────────────────────────────────────────────────────
// 1. initDB — Create tables
// ────────────────────────────────────────────────────────────

/**
 * Initialises the local SQLite database.
 * Creates `transactions` and `grab_logs` tables if they don't exist,
 * each with `synced` and `sync_action` columns for offline-first sync.
 *
 * Call this once at app startup (e.g. inside _layout.tsx or a provider).
 */
export async function initDB(): Promise<void> {
  try {
    const db = await getDb();

    await db.execAsync(`
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS transactions (
        id          TEXT PRIMARY KEY NOT NULL,
        user_id     TEXT NOT NULL,
        type        TEXT NOT NULL CHECK (type IN ('income', 'expense')),
        amount      REAL NOT NULL DEFAULT 0,
        category    TEXT NOT NULL,
        note        TEXT,
        date        TEXT NOT NULL,
        synced      INTEGER DEFAULT 0,
        sync_action TEXT DEFAULT 'INSERT',
        created_at  TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS grab_logs (
        id           TEXT PRIMARY KEY NOT NULL,
        user_id      TEXT NOT NULL,
        date         TEXT NOT NULL,
        net_income   REAL NOT NULL DEFAULT 0,
        tips         REAL DEFAULT 0,
        fuel_cost    REAL DEFAULT 0,
        total_profit REAL DEFAULT 0,
        note         TEXT,
        synced       INTEGER DEFAULT 0,
        sync_action  TEXT DEFAULT 'INSERT',
        created_at   TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id                   TEXT PRIMARY KEY NOT NULL,
        user_id              TEXT NOT NULL,
        title                TEXT NOT NULL,
        is_completed         INTEGER DEFAULT 0,
        notes                TEXT,
        due_date             TEXT,
        due_time             TEXT,
        priority             TEXT DEFAULT 'medium',
        reminder_type        TEXT DEFAULT 'none',
        repeat_type          TEXT DEFAULT 'none',
        repeat_custom_config TEXT,
        expires_at           TEXT,
        notification_id      TEXT,
        completed_at         TEXT,
        series_id            TEXT,
        source_task_id       TEXT,
        updated_at           TEXT,
        reminder_advance     INTEGER,
        synced               INTEGER DEFAULT 0,
        sync_action          TEXT DEFAULT 'INSERT',
        created_at           TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS saving_goals (
        id             TEXT PRIMARY KEY NOT NULL,
        user_id        TEXT NOT NULL,
        title          TEXT NOT NULL,
        target_amount  REAL NOT NULL,
        source         TEXT NOT NULL,
        target_date    TEXT,
        frequency      TEXT,
        notes          TEXT,
        synced         INTEGER DEFAULT 0,
        sync_action    TEXT DEFAULT 'INSERT',
        created_at     TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS saving_records (
        id             TEXT PRIMARY KEY NOT NULL,
        user_id        TEXT NOT NULL,
        saving_goal_id TEXT NOT NULL,
        amount         REAL NOT NULL,
        date           TEXT NOT NULL,
        synced         INTEGER DEFAULT 0,
        sync_action    TEXT DEFAULT 'INSERT',
        created_at     TEXT DEFAULT (datetime('now')),
        FOREIGN KEY(saving_goal_id) REFERENCES saving_goals(id)
      );

      CREATE TABLE IF NOT EXISTS chat_history (
        id           TEXT PRIMARY KEY NOT NULL,
        sender       TEXT NOT NULL CHECK (sender IN ('user', 'ai')),
        text         TEXT NOT NULL,
        image_uri    TEXT,
        is_preview   INTEGER DEFAULT 0,
        preview_data TEXT,
        created_at   TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS settings (
        id             TEXT PRIMARY KEY NOT NULL,
        user_id        TEXT NOT NULL,
        daily_target   REAL NOT NULL DEFAULT 0,
        grab_target    REAL NOT NULL DEFAULT 0,
        haptic_enabled INTEGER DEFAULT 1,
        synced         INTEGER DEFAULT 0,
        sync_action    TEXT DEFAULT 'INSERT',
        created_at     TEXT DEFAULT (datetime('now'))
      );
    `);

    // Migration for existing tables — safely add columns that may not exist yet
    const taskMigrationColumns = [
      'ALTER TABLE tasks ADD COLUMN expires_at TEXT',
      'ALTER TABLE tasks ADD COLUMN notification_id TEXT',
      'ALTER TABLE tasks ADD COLUMN reminder_advance INTEGER',
      'ALTER TABLE tasks ADD COLUMN notes TEXT',
      'ALTER TABLE tasks ADD COLUMN due_date TEXT',
      'ALTER TABLE tasks ADD COLUMN due_time TEXT',
      "ALTER TABLE tasks ADD COLUMN priority TEXT DEFAULT 'medium'",
      "ALTER TABLE tasks ADD COLUMN reminder_type TEXT DEFAULT 'none'",
      "ALTER TABLE tasks ADD COLUMN repeat_type TEXT DEFAULT 'none'",
      'ALTER TABLE tasks ADD COLUMN repeat_custom_config TEXT',
      'ALTER TABLE tasks ADD COLUMN completed_at TEXT',
      'ALTER TABLE tasks ADD COLUMN series_id TEXT',
      'ALTER TABLE tasks ADD COLUMN source_task_id TEXT',
      'ALTER TABLE tasks ADD COLUMN updated_at TEXT',
    ];
    for (const sql of taskMigrationColumns) {
      try {
        await db.execAsync(`${sql};`);
      } catch (_e) {
        // Column might already exist, ignore error
      }
    }
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unknown initDB error';
    throw new Error(`[localDb] initDB failed: ${message}`);
  }
}

// ────────────────────────────────────────────────────────────
// 2. CRUD — Transactions
// ────────────────────────────────────────────────────────────

/**
 * Inserts a new transaction into the local SQLite database.
 * The row is created with `synced = 0` and `sync_action = 'INSERT'`
 * so the sync queue will pick it up.
 */
export async function insertTransaction(
  payload: InsertTransactionPayload,
): Promise<void> {
  try {
    const db = await getDb();

    const createdAt = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO transactions (id, user_id, type, amount, category, note, date, synced, sync_action, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'INSERT', ?)`,
      [
        payload.id,
        payload.user_id,
        payload.type,
        payload.amount,
        payload.category,
        payload.note ?? null,
        payload.date,
        createdAt,
      ],
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unknown insert error';
    throw new Error(`[localDb] insertTransaction failed: ${message}`);
  }
}

/**
 * Returns all transactions for a given user, ordered by date descending.
 */
export async function getTransactionsByUser(
  userId: string,
): Promise<Transaction[]> {
  try {
    const db = await getDb();

    const rows = await db.getAllAsync<Transaction>(
      `SELECT * FROM transactions WHERE user_id = ? AND sync_action != 'DELETE' ORDER BY date DESC, created_at DESC`,
      [userId],
    );

    return rows;
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unknown query error';
    throw new Error(`[localDb] getTransactionsByUser failed: ${message}`);
  }
}

/**
 * Soft-marks a transaction for deletion by setting
 * `sync_action = 'DELETE'` and `synced = 0`.
 */
export async function deleteTransaction(id: string): Promise<void> {
  try {
    const db = await getDb();

    await db.runAsync(
      `UPDATE transactions SET sync_action = 'DELETE', synced = 0 WHERE id = ?`,
      [id],
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unknown delete error';
    throw new Error(`[localDb] deleteTransaction failed: ${message}`);
  }
}

// ────────────────────────────────────────────────────────────
// 3. CRUD — Grab Logs
// ────────────────────────────────────────────────────────────

/**
 * Inserts a new grab log into the local SQLite database.
 * `total_profit` is computed as `net_income + tips - fuel_cost`.
 * The row is created with `synced = 0` / `sync_action = 'INSERT'`.
 */
export async function insertGrabLog(
  payload: InsertGrabLogPayload,
): Promise<void> {
  try {
    const db = await getDb();

    const totalProfit =
      payload.net_income + (payload.tips ?? 0) - (payload.fuel_cost ?? 0);

    const createdAt = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO grab_logs (id, user_id, date, net_income, tips, fuel_cost, total_profit, note, synced, sync_action, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'INSERT', ?)`,
      [
        payload.id,
        payload.user_id,
        payload.date,
        payload.net_income,
        payload.tips ?? 0,
        payload.fuel_cost ?? 0,
        totalProfit,
        payload.note ?? null,
        createdAt,
      ],
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unknown insert error';
    throw new Error(`[localDb] insertGrabLog failed: ${message}`);
  }
}

/**
 * Returns all grab logs for a given user, ordered by date descending.
 */
export async function getGrabLogsByUser(userId: string): Promise<GrabLog[]> {
  try {
    const db = await getDb();

    const rows = await db.getAllAsync<GrabLog>(
      `SELECT * FROM grab_logs WHERE user_id = ? AND sync_action != 'DELETE' ORDER BY date DESC, created_at DESC`,
      [userId],
    );

    return rows;
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unknown query error';
    throw new Error(`[localDb] getGrabLogsByUser failed: ${message}`);
  }
}

/**
 * Soft-marks a grab log for deletion by setting
 * `sync_action = 'DELETE'` and `synced = 0`.
 */
export async function deleteGrabLog(id: string): Promise<void> {
  try {
    const db = await getDb();

    await db.runAsync(
      `UPDATE grab_logs SET sync_action = 'DELETE', synced = 0 WHERE id = ?`,
      [id],
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unknown delete error';
    throw new Error(`[localDb] deleteGrabLog failed: ${message}`);
  }
}

// ────────────────────────────────────────────────────────────
// 4. CRUD — Tasks
// ────────────────────────────────────────────────────────────

/**
 * Inserts a new task into the local SQLite database.
 * For recurring tasks, series_id is auto-set to the task's own id if not provided.
 */
export async function insertTask(payload: InsertTaskPayload): Promise<void> {
  try {
    const db = await getDb();
    const now = new Date().toISOString();
    const createdAt = now;
    const updatedAt = payload.updated_at ?? now;

    // For new recurring tasks, set series_id to own id if not already part of a series
    const seriesId = payload.series_id ?? (
      payload.repeat_type && payload.repeat_type !== 'none' ? payload.id : null
    );

    await db.runAsync(
      `INSERT INTO tasks (
        id, user_id, title, is_completed, notes,
        due_date, due_time, priority, reminder_type,
        repeat_type, repeat_custom_config, expires_at,
        notification_id, completed_at, series_id,
        source_task_id, updated_at, reminder_advance,
        synced, sync_action, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'INSERT', ?)`,
      [
        payload.id,
        payload.user_id,
        payload.title,
        payload.is_completed ? 1 : 0,
        payload.notes ?? null,
        payload.due_date ?? null,
        payload.due_time ?? null,
        payload.priority ?? 'medium',
        payload.reminder_type ?? 'none',
        payload.repeat_type ?? 'none',
        payload.repeat_custom_config ?? null,
        payload.expires_at ?? null,
        payload.notification_id ?? null,
        payload.completed_at ?? null,
        seriesId,
        payload.source_task_id ?? null,
        updatedAt,
        payload.reminder_advance ?? null,
        createdAt,
      ]
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown insert error';
    throw new Error(`[localDb] insertTask failed: ${message}`);
  }
}

/**
 * Returns all tasks for a given user, ordered by due_date ASC (nulls last), then created_at DESC.
 */
export async function getTasksByUser(userId: string): Promise<TaskRow[]> {
  try {
    const db = await getDb();
    const rows = await db.getAllAsync<TaskRow>(
      `SELECT * FROM tasks
       WHERE user_id = ? AND sync_action != 'DELETE'
       ORDER BY
         CASE WHEN due_date IS NULL THEN 1 ELSE 0 END,
         due_date ASC,
         due_time ASC,
         created_at DESC`,
      [userId]
    );
    // Convert SQLite integer boolean back to boolean for JS
    return rows.map(r => ({ ...r, is_completed: Boolean(r.is_completed) }));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown query error';
    throw new Error(`[localDb] getTasksByUser failed: ${message}`);
  }
}

/**
 * Updates task completion status.
 * Records completed_at timestamp when marking as complete.
 */
export async function updateTaskStatus(
  id: string,
  is_completed: boolean
): Promise<void> {
  try {
    const db = await getDb();
    const now = new Date().toISOString();
    await db.runAsync(
      `UPDATE tasks SET
        is_completed = ?,
        completed_at = ?,
        updated_at = ?,
        sync_action = 'UPDATE',
        synced = 0
      WHERE id = ?`,
      [
        is_completed ? 1 : 0,
        is_completed ? now : null,
        now,
        id,
      ]
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown update error';
    throw new Error(`[localDb] updateTaskStatus failed: ${message}`);
  }
}

/**
 * Updates all editable task details.
 */
export async function updateTaskDetails(
  id: string,
  details: {
    title: string;
    notes?: string | null;
    due_date?: string | null;
    due_time?: string | null;
    priority?: string | null;
    reminder_type?: string | null;
    repeat_type?: string | null;
    repeat_custom_config?: string | null;
    expires_at?: string | null;
    reminder_advance?: number | null;
  }
): Promise<void> {
  try {
    const db = await getDb();
    const now = new Date().toISOString();
    await db.runAsync(
      `UPDATE tasks SET
        title = ?, notes = ?, due_date = ?, due_time = ?,
        priority = ?, reminder_type = ?, repeat_type = ?,
        repeat_custom_config = ?, expires_at = ?,
        reminder_advance = ?, updated_at = ?,
        sync_action = 'UPDATE', synced = 0
      WHERE id = ?`,
      [
        details.title,
        details.notes ?? null,
        details.due_date ?? null,
        details.due_time ?? null,
        details.priority ?? 'medium',
        details.reminder_type ?? 'none',
        details.repeat_type ?? 'none',
        details.repeat_custom_config ?? null,
        details.expires_at ?? null,
        details.reminder_advance ?? null,
        now,
        id,
      ]
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown update error';
    throw new Error(`[localDb] updateTaskDetails failed: ${message}`);
  }
}

/**
 * Soft-marks a task for deletion.
 * For recurring tasks (v1), this terminates the entire series
 * since no future tasks will be spawned.
 */
export async function deleteTask(id: string): Promise<void> {
  try {
    const db = await getDb();
    await db.runAsync(
      `UPDATE tasks SET sync_action = 'DELETE', synced = 0, updated_at = ? WHERE id = ?`,
      [new Date().toISOString(), id]
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown delete error';
    throw new Error(`[localDb] deleteTask failed: ${message}`);
  }
}

// ────────────────────────────────────────────────────────────
// 4b. Helper — Calculate Next Due Date for Recurring Tasks
// ────────────────────────────────────────────────────────────

/**
 * Calculates the next due date based on repeat_type and the current due_date.
 * Handles monthly overflow (e.g. Jan 31 → Feb 28).
 * Returns the next due date as a YYYY-MM-DD string.
 */
export function calculateNextDueDate(
  currentDueDate: string,
  repeatType: TaskRepeatType,
  repeatCustomConfig?: string | null
): string {
  const date = new Date(currentDueDate + 'T00:00:00');

  switch (repeatType) {
    case 'daily':
      date.setDate(date.getDate() + 1);
      break;

    case 'weekly':
      date.setDate(date.getDate() + 7);
      break;

    case 'monthly': {
      const originalDay = date.getDate();
      date.setMonth(date.getMonth() + 1);
      // Handle overflow: e.g. Jan 31 → Mar 3 → fallback to Feb 28/29
      if (date.getDate() !== originalDay) {
        date.setDate(0); // Go back to last day of previous month
      }
      break;
    }

    case 'yearly': {
      const originalDay = date.getDate();
      date.setFullYear(date.getFullYear() + 1);
      // Handle Feb 29 leap year edge case
      if (date.getDate() !== originalDay) {
        date.setDate(0);
      }
      break;
    }

    case 'custom': {
      // Parse custom config: expects { days: number[] }
      // where days are 0=Sunday, 1=Monday, ..., 6=Saturday
      if (repeatCustomConfig) {
        try {
          const config = JSON.parse(repeatCustomConfig) as { days?: number[] };
          if (config.days && config.days.length > 0) {
            const sortedDays = [...config.days].sort((a, b) => a - b);
            const currentDay = date.getDay();

            // Find the next day in the cycle
            let nextDay = sortedDays.find(d => d > currentDay);
            if (nextDay !== undefined) {
              date.setDate(date.getDate() + (nextDay - currentDay));
            } else {
              // Wrap to next week's first configured day
              const daysUntilNext = 7 - currentDay + sortedDays[0];
              date.setDate(date.getDate() + daysUntilNext);
            }
          } else {
            // Fallback: +1 day if config is invalid
            date.setDate(date.getDate() + 1);
          }
        } catch {
          // Invalid JSON, fallback to +1 day
          date.setDate(date.getDate() + 1);
        }
      } else {
        // No config provided, fallback to +1 day
        date.setDate(date.getDate() + 1);
      }
      break;
    }

    default:
      // 'none' or unknown — should not be called, but return next day as safe fallback
      date.setDate(date.getDate() + 1);
      break;
  }

  // Format back to YYYY-MM-DD
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// ────────────────────────────────────────────────────────────
// 5. CRUD — Savings
// ────────────────────────────────────────────────────────────

export async function insertSavingGoal(payload: InsertSavingGoalPayload): Promise<void> {
  try {
    const db = await getDb();
    const createdAt = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO saving_goals (id, user_id, title, target_amount, source, target_date, frequency, notes, synced, sync_action, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'INSERT', ?)`,
      [
        payload.id,
        payload.user_id,
        payload.title,
        payload.target_amount,
        payload.source,
        payload.target_date ?? null,
        payload.frequency ?? null,
        payload.notes ?? null,
        createdAt
      ]
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown insert error';
    throw new Error(`[localDb] insertSavingGoal failed: ${message}`);
  }
}

export async function getSavingGoalsByUser(userId: string): Promise<SavingGoal[]> {
  try {
    const db = await getDb();
    return await db.getAllAsync<SavingGoal>(
      `SELECT * FROM saving_goals WHERE user_id = ? AND sync_action != 'DELETE' ORDER BY created_at DESC`,
      [userId]
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown query error';
    throw new Error(`[localDb] getSavingGoalsByUser failed: ${message}`);
  }
}

export async function getSavingGoalsWithCurrentAmount(userId: string): Promise<(SavingGoal & { current_amount: number })[]> {
  try {
    const db = await getDb();
    const rows = await db.getAllAsync<SavingGoal & { current_amount: number }>(
      `SELECT g.*, COALESCE(SUM(r.amount), 0) AS current_amount
       FROM saving_goals g
       LEFT JOIN saving_records r ON g.id = r.saving_goal_id AND r.sync_action != 'DELETE'
       WHERE g.user_id = ? AND g.sync_action != 'DELETE'
       GROUP BY g.id
       ORDER BY g.created_at DESC`,
      [userId]
    );
    return rows;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown query error';
    throw new Error(`[localDb] getSavingGoalsWithCurrentAmount failed: ${message}`);
  }
}

export async function insertSavingRecord(payload: InsertSavingRecordPayload): Promise<void> {
  try {
    const db = await getDb();
    const createdAt = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO saving_records (id, user_id, saving_goal_id, amount, date, synced, sync_action, created_at)
       VALUES (?, ?, ?, ?, ?, 0, 'INSERT', ?)`,
      [
        payload.id,
        payload.user_id,
        payload.saving_goal_id,
        payload.amount,
        payload.date,
        createdAt
      ]
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown insert error';
    throw new Error(`[localDb] insertSavingRecord failed: ${message}`);
  }
}

export async function getSavingRecordsByUser(userId: string): Promise<SavingRecord[]> {
  try {
    const db = await getDb();
    return await db.getAllAsync<SavingRecord>(
      `SELECT * FROM saving_records WHERE user_id = ? AND sync_action != 'DELETE' ORDER BY date DESC, created_at DESC`,
      [userId]
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown query error';
    throw new Error(`[localDb] getSavingRecordsByUser failed: ${message}`);
  }
}

export async function deleteSavingGoal(id: string): Promise<void> {
  try {
    const db = await getDb();
    await db.runAsync(
      `UPDATE saving_goals SET sync_action = 'DELETE', synced = 0 WHERE id = ?`,
      [id]
    );
    // Cascade to records locally if needed. We'll just softly delete records too for consistency.
    await db.runAsync(
      `UPDATE saving_records SET sync_action = 'DELETE', synced = 0 WHERE saving_goal_id = ?`,
      [id]
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown delete error';
    throw new Error(`[localDb] deleteSavingGoal failed: ${message}`);
  }
}

// ────────────────────────────────────────────────────────────
// 6. CRUD — Settings
// ────────────────────────────────────────────────────────────

export async function upsertSettings(payload: InsertSettingsPayload): Promise<void> {
  try {
    const db = await getDb();
    const createdAt = new Date().toISOString();
    
    // UPSERT logic: check if exists
    const existing = await db.getFirstAsync<{ id: string }>(
      `SELECT id FROM settings WHERE id = ?`, 
      [payload.id]
    );

    if (existing) {
      await db.runAsync(
        `UPDATE settings SET daily_target = ?, grab_target = ?, haptic_enabled = ?, synced = 0, sync_action = 'UPDATE' WHERE id = ?`,
        [payload.daily_target, payload.grab_target, payload.haptic_enabled ? 1 : 0, payload.id]
      );
    } else {
      await db.runAsync(
        `INSERT INTO settings (id, user_id, daily_target, grab_target, haptic_enabled, synced, sync_action, created_at)
         VALUES (?, ?, ?, ?, ?, 0, 'INSERT', ?)`,
        [
          payload.id,
          payload.user_id,
          payload.daily_target,
          payload.grab_target,
          payload.haptic_enabled ? 1 : 0,
          createdAt
        ]
      );
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown upsert error';
    throw new Error(`[localDb] upsertSettings failed: ${message}`);
  }
}

export async function getSettingsByUser(userId: string): Promise<SettingsRow | null> {
  try {
    const db = await getDb();
    const row = await db.getFirstAsync<SettingsRow>(
      `SELECT * FROM settings WHERE user_id = ? AND sync_action != 'DELETE' LIMIT 1`,
      [userId]
    );
    if (!row) return null;
    return { ...row, haptic_enabled: Boolean(row.haptic_enabled) };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown query error';
    throw new Error(`[localDb] getSettingsByUser failed: ${message}`);
  }
}

// ────────────────────────────────────────────────────────────
// 7. Sync helpers
// ────────────────────────────────────────────────────────────

/**
 * Returns all rows from a syncable table where `synced = 0`.
 * Used by the sync queue to determine what needs to be pushed
 * to Supabase.
 */
export async function getPendingSync<T extends BaseRow>(
  table: SyncableTable,
): Promise<T[]> {
  try {
    const db = await getDb();

    // Table name is a known literal — safe from injection.
    const rows = await db.getAllAsync<T>(
      `SELECT * FROM ${table} WHERE synced = 0`,
    );

    return rows;
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unknown query error';
    throw new Error(`[localDb] getPendingSync(${table}) failed: ${message}`);
  }
}

/**
 * Marks specific rows as synced (`synced = 1`) after a successful
 * Supabase upsert.
 */
export async function markAsSynced(
  table: SyncableTable,
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return;

  try {
    const db = await getDb();

    const placeholders = ids.map(() => '?').join(', ');
    await db.runAsync(
      `UPDATE ${table} SET synced = 1 WHERE id IN (${placeholders})`,
      ids,
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unknown update error';
    throw new Error(`[localDb] markAsSynced(${table}) failed: ${message}`);
  }
}

/**
 * Hard-deletes rows that were marked with `sync_action = 'DELETE'`
 * and have been successfully synced (`synced = 1`).
 * Call this after a successful flush to keep the local DB clean.
 */
export async function purgeDeletedRows(table: SyncableTable): Promise<void> {
  try {
    const db = await getDb();

    await db.runAsync(
      `DELETE FROM ${table} WHERE sync_action = 'DELETE' AND synced = 1`,
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unknown purge error';
    throw new Error(`[localDb] purgeDeletedRows(${table}) failed: ${message}`);
  }
}

// ────────────────────────────────────────────────────────────
// AI Chat History (Local only, not synced to Supabase)
// ────────────────────────────────────────────────────────────

export async function insertChatMessage(
  payload: InsertChatMessagePayload,
): Promise<void> {
  try {
    const db = await getDb();
    const createdAt = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO chat_history (id, sender, text, image_uri, is_preview, preview_data, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.id,
        payload.sender,
        payload.text,
        payload.image_uri ?? null,
        payload.is_preview ? 1 : 0,
        payload.preview_data ?? null,
        createdAt,
      ],
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown insert error';
    throw new Error(`[localDb] insertChatMessage failed: ${message}`);
  }
}

export async function getChatHistory(limit: number = 50): Promise<ChatMessage[]> {
  try {
    const db = await getDb();
    // Order by created_at DESC to get newest, but we might want them in ASC order later
    // The query returns descending, UI can reverse it
    const rows = await db.getAllAsync<ChatMessage>(
      `SELECT * FROM chat_history ORDER BY created_at DESC LIMIT ?`,
      [limit]
    );
    return rows;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown query error';
    throw new Error(`[localDb] getChatHistory failed: ${message}`);
  }
}

export async function clearChatHistory(): Promise<void> {
  try {
    const db = await getDb();
    await db.runAsync(`DELETE FROM chat_history`);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown delete error';
    throw new Error(`[localDb] clearChatHistory failed: ${message}`);
  }
}

export async function deleteChatMessage(id: string): Promise<void> {
  try {
    const db = await getDb();
    await db.runAsync(`DELETE FROM chat_history WHERE id = ?`, [id]);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown delete error';
    throw new Error(`[localDb] deleteChatMessage failed: ${message}`);
  }
}

export async function updateChatMessagePreview(id: string, isPreview: boolean): Promise<void> {
  try {
    const db = await getDb();
    await db.runAsync(`UPDATE chat_history SET is_preview = ? WHERE id = ?`, [isPreview ? 1 : 0, id]);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown update error';
    throw new Error(`[localDb] updateChatMessagePreview failed: ${message}`);
  }
}

// ────────────────────────────────────────────────────────────
// 🧪 DEV / TESTING — Nuclear data wipe
// ────────────────────────────────────────────────────────────

/**
 * **⚠️ TESTING ONLY** — Hard-deletes ALL rows from every table.
 * This is irreversible and intended only for development resets.
 */
export async function clearAllData(): Promise<void> {
  try {
    const db = await getDb();

    await db.execAsync(`
      DELETE FROM saving_records;
      DELETE FROM saving_goals;
      DELETE FROM chat_history;
      DELETE FROM tasks;
      DELETE FROM grab_logs;
      DELETE FROM transactions;
    `);
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unknown clear error';
    throw new Error(`[localDb] clearAllData failed: ${message}`);
  }
}
