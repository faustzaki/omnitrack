import * as Notifications from 'expo-notifications';
import { getSavingGoalsWithCurrentAmount } from './localDb';
import { parseDate, rupiah } from '../lib/format';
import type { Recurring } from '../types';
import { tr, trName } from '../lib/i18n';

// Set handler behavior globally
Notifications.setNotificationHandler({
  handleNotification: async () => {
    return {
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    };
  },
});

export async function requestPermissions() {
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus === 'granted') {
    // Create channel for Android
    await Notifications.setNotificationChannelAsync('daily-reminders', {
      name: 'Reminders & Alarms',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'omni_bell.wav',
    });
  }
  return finalStatus === 'granted';
}

/**
 * Syncs saving reminders dynamically based on active goals.
 * It will cancel any outdated saving reminders and schedule new ones
 * based on frequency and created_at date.
 */
export async function syncSavingReminders() {
  try {
    const hasPermission = await requestPermissions();
    if (!hasPermission) return;

    // 1. Get all currently scheduled notifications
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    
    // 2. Cancel only saving notifications (identifier starts with 'saving-goal-')
    for (const notif of scheduled) {
      if (notif.identifier.startsWith('saving-goal-')) {
        await Notifications.cancelScheduledNotificationAsync(notif.identifier);
      }
    }

    // 3. Get active saving goals from database
    // "Active" means current_amount < target_amount
    // We assume default user is 'default-user' as used across the app
    const allGoals = await getSavingGoalsWithCurrentAmount('default-user');
    const activeGoals = allGoals.filter(g => g.current_amount < g.target_amount);

    // 4. Schedule new notifications for active goals based on their frequency
    for (const goal of activeGoals) {
      const freq = goal.frequency;
      if (!freq || freq === 'Tidak Ada') continue; // Skip if no frequency

      const createdDate = goal.created_at ? new Date(goal.created_at) : new Date();
      
      let triggerType: Notifications.SchedulableTriggerInputTypes | null = null;
      let triggerOptions: any = { 
        hour: 20, 
        minute: 0, 
        repeats: true 
      };

      if (freq === 'Harian' || freq === 'Daily') {
        triggerType = Notifications.SchedulableTriggerInputTypes.DAILY;
      } else if (freq === 'Mingguan' || freq === 'Weekly') {
        triggerType = Notifications.SchedulableTriggerInputTypes.WEEKLY;
        // getDay() is 0 (Sun) to 6 (Sat). expo-notifications weekday is 1 (Sun) to 7 (Sat)
        triggerOptions.weekday = createdDate.getDay() + 1;
      } else if (freq === 'Bulanan' || freq === 'Monthly') {
        triggerType = Notifications.SchedulableTriggerInputTypes.MONTHLY;
        triggerOptions.day = createdDate.getDate();
      }

      if (triggerType) {
        await Notifications.scheduleNotificationAsync({
          identifier: `saving-goal-${goal.id}`,
          content: {
            title: tr('Ingat Menabung! 💰'),
            body: tr('Jangan lupa menyisihkan uang untuk target "{0}" hari ini.', goal.title),
            sound: 'omni_bell.wav',
          },
          trigger: {
            type: triggerType,
            channelId: 'daily-reminders',
            ...triggerOptions
          } as Notifications.NotificationTriggerInput,
        });
      }
    }
  } catch (error) {
    console.error('Failed to sync saving reminders:', error);
  }
}

/** Pengingat tagihan / pemasukan rutin jam 9 pagi di tanggal jatuh tempo. */
export async function syncRecurringReminders(items: Recurring[]) {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of scheduled) {
      // 'task-' adalah sisa fitur tugas yang sudah dihapus.
      if (n.identifier.startsWith('recurring-') || n.identifier.startsWith('task-')) {
        await Notifications.cancelScheduledNotificationAsync(n.identifier);
      }
    }
    if (items.length === 0 || !(await requestPermissions())) return;
    for (const item of items) {
      const date = parseDate(item.next_date);
      date.setHours(9, 0, 0, 0);
      if (date.getTime() <= Date.now()) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: `recurring-${item.id}`,
        content: {
          title: tr({ expense: 'Tagihan jatuh tempo', income: 'Pemasukan rutin', transfer: 'Waktunya pindah dana' }[item.type]),
          body: `${item.note || (item.type === 'transfer' ? tr('Pindah dana') : trName(item.category))}: ${rupiah(item.amount)}`,
          sound: 'omni_bell.wav',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: date.getTime(),
          channelId: 'daily-reminders',
        } as Notifications.NotificationTriggerInput,
      });
    }
  } catch (error) {
    console.error('Failed to sync recurring reminders:', error);
  }
}

/**
 * Triggers an instant notification when a saving goal is successfully created.
 */
export async function notifySavingGoalCreated(title: string, frequency: string) {
  try {
    const hasPermission = await requestPermissions();
    if (!hasPermission) return;

    let freqText = 'setiap hari';
    if (frequency === 'Mingguan' || frequency === 'Weekly') {
      freqText = 'setiap minggu';
    } else if (frequency === 'Bulanan' || frequency === 'Monthly') {
      freqText = 'setiap bulan';
    } else if (frequency === 'Tidak Ada') {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: tr('Tabungan Baru Dibuat! 💰'),
          body: tr('Kamu berhasil membuat tabungan "{0}"!', title),
          sound: 'omni_bell.wav',
        },
        trigger: null,
      });
      return;
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: tr('Tabungan Baru Dibuat! 💰'),
        body: tr('Kamu berhasil membuat tabungan "{0}" notifikasi akan dikirim {1} jam 8 malam!', title, freqText),
        sound: 'omni_bell.wav',
      },
      trigger: null,
    });
  } catch (error) {
    console.error('Failed to send saving goal creation notification:', error);
  }
}
