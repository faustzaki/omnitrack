// ============================================================
// OmniTrack — Sync Queue Manager
// Flushes locally-queued rows (synced=0) to Supabase,
// then marks them synced=1 in local SQLite.
// ============================================================

import { useEffect, useRef } from 'react';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from './supabase';
import {
  getPendingSync,
  markAsSynced,
  purgeDeletedRows,
} from './localDb';
import { retryWithBackoff, HttpError } from './networkUtils';
import type {
  BaseRow,
  SyncableTable,
} from '../types';

// ────────────────────────────────────────────────────────────
// Internal helpers
// ────────────────────────────────────────────────────────────

/** Shape of a row after stripping local-only sync metadata */
type SupabasePayload = Record<string, string | number | null>;

/**
 * Strips the local-only sync columns before sending data to Supabase.
 * Supabase tables don't have `synced` or `sync_action` columns.
 */
function stripSyncColumns(row: BaseRow): SupabasePayload {
  const { synced: _s, sync_action: _sa, ...rest } = row;
  return rest as SupabasePayload;
}

/**
 * Processes pending rows for a single table:
 * 1. Upsert INSERT/UPDATE rows to Supabase
 * 2. Delete DELETE-marked rows from Supabase
 * 3. Mark all processed rows as synced locally
 * 4. Purge hard-deleted rows from local DB
 */
async function syncTable(supabase: SupabaseClient, table: SyncableTable): Promise<void> {
  const pending = await getPendingSync<BaseRow>(table);
  if (pending.length === 0) return;

  // Separate by action
  const toUpsert = pending.filter(
    (r) => r.sync_action === 'INSERT' || r.sync_action === 'UPDATE',
  );
  const toDelete = pending.filter((r) => r.sync_action === 'DELETE');

  // ── Upsert ───────────────────────────────────────────────
  if (toUpsert.length > 0) {
    const cleanRows = toUpsert.map((r) => stripSyncColumns(r));

    await retryWithBackoff(
      async () => {
        const { error: upsertError } = await supabase
          .from(table)
          .upsert(cleanRows, { onConflict: 'id' });

        if (upsertError) {
          const httpStatus = typeof (upsertError as unknown as Record<string, unknown>)['status'] === 'number'
            ? (upsertError as unknown as Record<string, unknown>)['status'] as number
            : 500;
          throw new HttpError(
            `[syncQueue] Upsert to "${table}" failed: ${upsertError.message}`,
            httpStatus
          );
        }
      },
      { maxRetries: 3, initialDelayMs: 2000, retryOnStatus: [429, 503] }
    );

    await markAsSynced(
      table,
      toUpsert.map((r) => r.id),
    );
  }

  // ── Delete ───────────────────────────────────────────────
  if (toDelete.length > 0) {
    const deleteIds = toDelete.map((r) => r.id);

    await retryWithBackoff(
      async () => {
        const { error: deleteError } = await supabase
          .from(table)
          .delete()
          .in('id', deleteIds);

        if (deleteError) {
          const httpStatus = typeof (deleteError as unknown as Record<string, unknown>)['status'] === 'number'
            ? (deleteError as unknown as Record<string, unknown>)['status'] as number
            : 500;
          throw new HttpError(
            `[syncQueue] Delete from "${table}" failed: ${deleteError.message}`,
            httpStatus
          );
        }
      },
      { maxRetries: 3, initialDelayMs: 2000, retryOnStatus: [429, 503] }
    );

    await markAsSynced(table, deleteIds);
    await purgeDeletedRows(table);
  }
}

// ────────────────────────────────────────────────────────────
// 1. flushToSupabase — Push all pending local rows
// ────────────────────────────────────────────────────────────

/**
 * Fetches all rows with `synced = 0` from both `transactions` and
 * `grab_logs`, upserts/deletes them on Supabase, then marks them
 * as synced locally.
 *
 * Safe to call multiple times; it's a no-op when nothing is pending.
 * Returns false when no database is connected or a table could not be synced.
 */
export async function flushToSupabase(): Promise<boolean> {
  const supabase = await getSupabase();
  if (!supabase) return false;
  let ok = true;
  const tables: SyncableTable[] = [
    'wallets', 'transactions', 'transfers', 'budgets', 'recurring',
    'grab_logs', 'tasks', 'saving_goals', 'saving_records', 'settings',
  ];
  // Satu tabel gagal (mis. migrasi Supabase belum dijalankan) tidak boleh menahan yang lain.
  // Baris yang gagal tetap synced=0 dan dicoba lagi nanti.
  for (const table of tables) {
    try {
      await syncTable(supabase, table);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown flush error';
      console.error(`[syncQueue] ${table}: ${message}`);
      ok = false;
    }
  }
  return ok;
}

// ────────────────────────────────────────────────────────────
// 2. useAutoSync — React hook for automatic sync on reconnect
// ────────────────────────────────────────────────────────────

/**
 * React hook that subscribes to NetInfo connectivity changes.
 * When the device transitions from offline → online, it triggers
 * `flushToSupabase()` automatically.
 *
 * Usage:
 * ```tsx
 * function App() {
 *   useAutoSync();
 *   return <MainScreen />;
 * }
 * ```
 */
export function useAutoSync(): void {
  const wasConnected = useRef<boolean | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(
      (state: NetInfoState): void => {
        const isOnline = state.isConnected ?? false;

        // Only flush when transitioning from offline → online
        if (wasConnected.current === false && isOnline) {
          flushToSupabase().catch((err: unknown) => {
            const message =
              err instanceof Error ? err.message : 'Unknown auto-sync error';
            console.error(`[useAutoSync] ${message}`);
          });
        }

        wasConnected.current = isOnline;
      },
    );

    return () => {
      unsubscribe();
    };
  }, []);
}
