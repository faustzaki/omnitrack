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

/** Penanda perubahan: naik setiap ada baris ditambah, diubah, atau dihapus. */
export async function getDataVersion(): Promise<number> {
  const db = await getDb();
  return (await db.getFirstAsync<{ n: number }>('SELECT total_changes() AS n'))!.n;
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
        id           TEXT PRIMARY KEY NOT NULL,
        user_id      TEXT NOT NULL,
        title        TEXT NOT NULL,
        is_completed INTEGER DEFAULT 0,
        synced       INTEGER DEFAULT 0,
        sync_action  TEXT DEFAULT 'INSERT',
        created_at   TEXT DEFAULT (datetime('now')),
        expires_at   TEXT,
        notification_id TEXT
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

    // Migration for existing tables
    try {
      await db.execAsync(`ALTER TABLE tasks ADD COLUMN expires_at TEXT;`);
    } catch (e) {
      // Column might already exist, ignore error
    }
    try {
      await db.execAsync(`ALTER TABLE tasks ADD COLUMN notification_id TEXT;`);
    } catch (e) {
      // Column might already exist, ignore error
    }
    try {
      await db.execAsync(`ALTER TABLE transactions ADD COLUMN wallet_id TEXT;`);
    } catch (e) {
      // Column might already exist, ignore error
    }

    try {
      await db.execAsync(`ALTER TABLE chat_history ADD COLUMN session_id TEXT;`);
    } catch (e) {
      // Column might already exist, ignore error
    }

    const sync = `synced INTEGER DEFAULT 0, sync_action TEXT DEFAULT 'INSERT', created_at TEXT DEFAULT (datetime('now'))`;
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS wallets (
        id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL,
        name TEXT NOT NULL, initial_balance REAL NOT NULL DEFAULT 0, ${sync}
      );
      CREATE TABLE IF NOT EXISTS transfers (
        id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL,
        from_wallet_id TEXT NOT NULL, to_wallet_id TEXT NOT NULL,
        amount REAL NOT NULL, date TEXT NOT NULL, ${sync}
      );
      CREATE TABLE IF NOT EXISTS budgets (
        id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL,
        category TEXT NOT NULL, amount REAL NOT NULL, ${sync}
      );
      CREATE TABLE IF NOT EXISTS recurring (
        id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL,
        type TEXT NOT NULL, amount REAL NOT NULL, category TEXT NOT NULL,
        note TEXT, wallet_id TEXT, frequency TEXT NOT NULL,
        next_date TEXT NOT NULL, anchor_day INTEGER NOT NULL, ${sync}
      );
      CREATE TABLE IF NOT EXISTS wishlist (
        id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL,
        title TEXT NOT NULL, url TEXT, price REAL NOT NULL DEFAULT 0, old_price REAL,
        image TEXT, note TEXT, checked_at TEXT, bought INTEGER NOT NULL DEFAULT 0, ${sync}
      );
    `);
    // Kolom yang ditambahkan di versi 1.7.
    for (const [table, column] of [['wallets', 'invest INTEGER'], ['recurring', 'days TEXT'], ['recurring', 'to_wallet_id TEXT'], ['recurring', 'fee REAL'], ['recurring', 'auto INTEGER']] as const) {
      const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
      if (!columns.some((c) => c.name === column.split(' ')[0])) await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column};`);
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
      `INSERT INTO transactions (id, user_id, type, amount, category, note, date, wallet_id, synced, sync_action, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'INSERT', ?)`,
      [
        payload.id,
        payload.user_id,
        payload.type,
        payload.amount,
        payload.category,
        payload.note ?? null,
        payload.date,
        payload.wallet_id ?? null,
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

export async function insertTask(payload: InsertTaskPayload): Promise<void> {
  try {
    const db = await getDb();
    const createdAt = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO tasks (id, user_id, title, is_completed, synced, sync_action, created_at, expires_at, notification_id)
       VALUES (?, ?, ?, ?, 0, 'INSERT', ?, ?, ?)`,
      [payload.id, payload.user_id, payload.title, payload.is_completed ? 1 : 0, createdAt, payload.expires_at ?? null, payload.notification_id ?? null]
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown insert error';
    throw new Error(`[localDb] insertTask failed: ${message}`);
  }
}

export async function getTasksByUser(userId: string): Promise<TaskRow[]> {
  try {
    const db = await getDb();
    const rows = await db.getAllAsync<TaskRow>(
      `SELECT * FROM tasks WHERE user_id = ? AND sync_action != 'DELETE' ORDER BY created_at DESC`,
      [userId]
    );
    // Convert SQLite integer boolean back to boolean for JS
    return rows.map(r => ({ ...r, is_completed: Boolean(r.is_completed) }));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown query error';
    throw new Error(`[localDb] getTasksByUser failed: ${message}`);
  }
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

export async function deleteSavingRecord(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`UPDATE saving_records SET sync_action = 'DELETE', synced = 0 WHERE id = ?`, [id]);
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
      `INSERT INTO chat_history (id, sender, text, image_uri, is_preview, preview_data, created_at, session_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.id,
        payload.sender,
        payload.text,
        payload.image_uri ?? null,
        payload.is_preview ? 1 : 0,
        payload.preview_data ?? null,
        createdAt,
        payload.session_id ?? 'default',
      ],
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown insert error';
    throw new Error(`[localDb] insertChatMessage failed: ${message}`);
  }
}

export async function getChatHistory(limit: number = 50, session?: string): Promise<ChatMessage[]> {
  try {
    const db = await getDb();
    // Order by created_at DESC to get newest, but we might want them in ASC order later
    // The query returns descending, UI can reverse it
    const rows = await db.getAllAsync<ChatMessage>(
      `SELECT * FROM chat_history ${session ? `WHERE ${SESSION} = ?` : ''} ORDER BY created_at DESC LIMIT ?`,
      session ? [session, limit] : [limit]
    );
    return rows;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown query error';
    throw new Error(`[localDb] getChatHistory failed: ${message}`);
  }
}

// Pesan lama (sebelum ada sesi) dianggap milik sesi 'default'.
const SESSION = `COALESCE(session_id, 'default')`;

export type ChatSession = { id: string; title: string | null; last: string; total: number };

export async function getChatSessions(): Promise<ChatSession[]> {
  const db = await getDb();
  return db.getAllAsync<ChatSession>(
    `SELECT ${SESSION} AS id, MAX(created_at) AS last, COUNT(*) AS total,
       (SELECT text FROM chat_history u WHERE COALESCE(u.session_id, 'default') = COALESCE(h.session_id, 'default') AND u.sender = 'user' ORDER BY u.created_at LIMIT 1) AS title
     FROM chat_history h GROUP BY ${SESSION} ORDER BY last DESC`,
  );
}

export async function clearChatHistory(session?: string): Promise<void> {
  try {
    const db = await getDb();
    if (session) await db.runAsync(`DELETE FROM chat_history WHERE ${SESSION} = ?`, [session]);
    else await db.runAsync(`DELETE FROM chat_history`);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown delete error';
    throw new Error(`[localDb] clearChatHistory failed: ${message}`);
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
      DELETE FROM wallets;
      DELETE FROM transfers;
      DELETE FROM budgets;
      DELETE FROM recurring;
      DELETE FROM wishlist;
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

// ────────────────────────────────────────────────────────────
// Helper generik untuk tabel dompet / transfer / budget / berulang
// ────────────────────────────────────────────────────────────
type SimpleTable = 'wallets' | 'transfers' | 'budgets' | 'recurring' | 'wishlist';

/** Insert atau timpa satu baris, lalu tandai untuk disinkronkan. */
export async function saveRow(table: SimpleTable | 'transactions' | 'grab_logs' | 'saving_goals' | 'saving_records', row: Record<string, string | number | null>): Promise<void> {
  const db = await getDb();
  const full: Record<string, string | number | null> = {
    user_id: 'default-user',
    created_at: new Date().toISOString(),
    ...row,
    synced: 0,
    sync_action: 'INSERT',
  };
  const cols = Object.keys(full);
  await db.runAsync(
    `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    cols.map((c) => full[c]!),
  );
}

export async function listRows<T>(table: SimpleTable): Promise<T[]> {
  const db = await getDb();
  return db.getAllAsync<T>(`SELECT * FROM ${table} WHERE sync_action != 'DELETE' ORDER BY created_at ASC`);
}

/**
 * Versi sebelum 1.3.3 bisa mengisi data contoh. Fiturnya sudah tidak ada, jadi sisanya dibuang di sini.
 * Dompet dan target contoh yang dipakai catatan asli pengguna dibiarkan.
 */
export async function removeSampleData(): Promise<void> {
  const db = await getDb();
  const sample = `id LIKE 'dummy-%' AND sync_action != 'DELETE'`;
  const remove = (table: SyncableTable, where: string) =>
    db.runAsync(`UPDATE ${table} SET sync_action = 'DELETE', synced = 0 WHERE ${where}`);
  const unused = (table: SyncableTable, column: string) =>
    `NOT EXISTS (SELECT 1 FROM ${table} x WHERE x.${column} = wallets.id AND x.sync_action != 'DELETE')`;
  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM chat_history WHERE id LIKE 'dummy-%'`);
    for (const table of ['transactions', 'transfers', 'recurring', 'saving_records'] as const) await remove(table, sample);
    await remove('budgets', `created_at = '2000-01-01T00:00:00.000Z' AND sync_action != 'DELETE'`);
    await remove('saving_goals', `${sample} AND NOT EXISTS (SELECT 1 FROM saving_records x WHERE x.saving_goal_id = saving_goals.id AND x.sync_action != 'DELETE')`);
    await remove('wallets', `${sample} AND ${unused('transactions', 'wallet_id')} AND ${unused('recurring', 'wallet_id')} AND ${unused('transfers', 'from_wallet_id')} AND ${unused('transfers', 'to_wallet_id')}`);
  });
}

export async function removeRow(table: SimpleTable, id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`UPDATE ${table} SET sync_action = 'DELETE', synced = 0 WHERE id = ?`, [id]);
}

/** Menyimpan baris dari cloud. Baris yang punya perubahan lokal belum terkirim dibiarkan. */
export async function applyCloudRows(table: SyncableTable, rows: Record<string, string | number | null>[]): Promise<number> {
  if (rows.length === 0) return 0;
  const db = await getDb();
  const count = async () => (await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))!.n;
  const before = await count();
  await db.withTransactionAsync(async () => {
    for (const row of rows) {
      const full: Record<string, string | number | null> = {
        ...row,
        user_id: 'default-user',
        created_at: new Date(row.created_at ?? Date.now()).toISOString(),
        synced: 1,
        sync_action: 'INSERT',
      };
      const cols = Object.keys(full);
      await db.runAsync(
        `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})
         ON CONFLICT(id) DO UPDATE SET ${cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ')}
         WHERE ${table}.synced = 1`,
        cols.map((c) => full[c]!),
      );
    }
  });
  return (await count()) - before;
}

/** Setelah pindah akun atau proyek, semua data lokal perlu dikirim lagi ke tempat yang baru. */
export async function markAllPending(tables: SyncableTable[]): Promise<void> {
  const db = await getDb();
  for (const table of tables) await db.runAsync(`UPDATE ${table} SET synced = 0`);
}
