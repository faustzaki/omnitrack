import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { Alert } from 'react-native';
import { toast } from '../lib/toast';
import {
  getTransactionsByUser,
  getGrabLogsByUser,
  getTasksByUser,
  getSavingGoalsByUser,
  getSavingRecordsByUser,
  clearAllData,
  insertTransaction,
  insertGrabLog,
  insertTask,
  insertSavingGoal,
  insertSavingRecord,
  listRows,
  saveRow
} from './localDb';
import { tr } from '../lib/i18n';

export const exportBackupData = async () => {
  try {
    const userId = 'default-user';
    const transactions = await getTransactionsByUser(userId);
    const grabLogs = await getGrabLogsByUser(userId);
    const tasks = await getTasksByUser(userId);
    const savingGoals = await getSavingGoalsByUser(userId);
    const savingRecords = await getSavingRecordsByUser(userId);

    const backupData = {
      version: '1.0',
      timestamp: new Date().toISOString(),
      data: {
        transactions,
        grabLogs,
        tasks,
        savingGoals,
        savingRecords,
        wallets: await listRows('wallets'),
        transfers: await listRows('transfers'),
        budgets: await listRows('budgets'),
        recurring: await listRows('recurring'),
        wishlist: await listRows('wishlist')
      }
    };

    const fileUri = FileSystem.cacheDirectory + 'omnitrack_backup.json';
    await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(backupData), {
      encoding: FileSystem.EncodingType.UTF8
    });

    const isAvailable = await Sharing.isAvailableAsync();
    if (isAvailable) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'application/json',
        dialogTitle: tr('Simpan Cadangan OmniTrack')
      });
      toast.success(tr('File cadangan siap disimpan/dibagikan!'));
    } else {
      toast.error(tr('Gagal membagikan file pada perangkat ini.'));
    }
  } catch (error: any) {
    console.error('Export error:', error);
    toast.error(tr('Gagal mengekspor data: {0}', error.message));
  }
};

export const importBackupData = async (onSuccess: () => void) => {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/json', '*/*'],
      copyToCacheDirectory: true
    });

    if (result.canceled) return;
    
    const fileUri = result.assets[0]!.uri;
    const fileContent = await FileSystem.readAsStringAsync(fileUri, {
      encoding: FileSystem.EncodingType.UTF8
    });

    let backupData;
    try {
      backupData = JSON.parse(fileContent);
    } catch (e) {
      toast.error(tr('Gagal membaca file. Pastikan itu adalah file JSON cadangan yang valid.'));
      return;
    }

    if (!backupData.data || !backupData.version) {
      toast.error(tr('Format cadangan tidak dikenali atau rusak.'));
      return;
    }

    Alert.alert(
      tr('Konfirmasi Pulihkan Data'),
      tr('Tindakan ini akan menghapus semua data saat ini dan menimpanya dengan data dari file cadangan. Apakah Anda yakin?'),
      [
        { text: tr('Batal'), style: 'cancel' },
        {
          text: tr('Ya, Pulihkan'),
          style: 'destructive',
          onPress: async () => {
            try {
              // 1. Wipe existing data
              await clearAllData();

              // 2. Insert everything back
              const { transactions = [], grabLogs = [], tasks = [], savingGoals = [], savingRecords = [] } = backupData.data;

              // Force synced = 0 by default on insertTransaction payload so it triggers a sync with Supabase automatically
              for (const t of transactions) await insertTransaction({ ...t, user_id: 'default-user' });
              for (const g of grabLogs) await insertGrabLog({ ...g, user_id: 'default-user' });
              for (const task of tasks) await insertTask({ ...task, user_id: 'default-user' });
              for (const sg of savingGoals) await insertSavingGoal({ ...sg, user_id: 'default-user' });
              for (const sr of savingRecords) await insertSavingRecord({ ...sr, user_id: 'default-user' });

              for (const table of ['wallets', 'transfers', 'budgets', 'recurring', 'wishlist'] as const) {
                for (const row of backupData.data[table] ?? []) await saveRow(table, row);
              }

              toast.success(tr('Berhasil! Data berhasil dipulihkan.'));
              if (onSuccess) onSuccess();
            } catch (error: any) {
              console.error('Import process error:', error);
              toast.error(tr('Terjadi kesalahan saat memulihkan data.'));
            }
          }
        }
      ]
    );

  } catch (error: any) {
    console.error('Import file error:', error);
    toast.error(tr('Gagal mengimpor file.'));
  }
};
