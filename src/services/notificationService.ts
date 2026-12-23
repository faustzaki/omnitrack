import * as Notifications from 'expo-notifications';
import { getSavingGoalsWithCurrentAmount } from './localDb';
import type { TaskRow } from '../types';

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
            title: 'Ingat Menabung! 💰',
            body: `Jangan lupa menyisihkan uang untuk target "${goal.title}" hari ini.`,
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

/**
 * Schedules an alarm for a specific task based on due_date, due_time, and reminder_type.
 * If reminder is in the past, it will not be scheduled.
 */
export async function scheduleTaskAlarm(task: TaskRow) {
  try {
    const hasPermission = await requestPermissions();
    if (!hasPermission) return;

    // We need a due date to schedule anything
    // (If using old expires_at without due_date, we parse it as fallback)
    let targetDateStr = '';
    let targetTimeStr = '';

    if (task.due_date) {
      targetDateStr = task.due_date;
      targetTimeStr = task.due_time ?? '09:00'; // Default all-day reminder time
    } else if (task.expires_at) {
      const expDate = new Date(task.expires_at);
      targetDateStr = expDate.toISOString().split('T')[0];
      targetTimeStr = expDate.toTimeString().substring(0, 5);
    } else {
      // No due date, no alarm
      return;
    }

    // Combine to get base target time
    const targetTimeMs = new Date(`${targetDateStr}T${targetTimeStr}:00`).getTime();

    // Calculate offset based on reminder_type
    // If not set, use old reminder_advance if available (in days)
    let offsetMs = 0;
    if (task.reminder_type) {
      switch (task.reminder_type) {
        case 'none':
          return; // Explicitly no reminder
        case 'at_due':
          offsetMs = 0;
          break;
        case '10m':
          offsetMs = 10 * 60 * 1000;
          break;
        case '30m':
          offsetMs = 30 * 60 * 1000;
          break;
        case '1h':
          offsetMs = 60 * 60 * 1000;
          break;
        case '1d':
          offsetMs = 24 * 60 * 60 * 1000;
          break;
      }
    } else if (task.reminder_advance) {
      offsetMs = task.reminder_advance * 24 * 60 * 60 * 1000;
    } else {
      // no reminder set
      return;
    }

    const remindAtMs = targetTimeMs - offsetMs;

    // Do not schedule if it's already in the past
    if (remindAtMs <= Date.now()) {
      return;
    }

    // Decide wording based on offset
    let bodyText = `Tugas "${task.title}" telah mencapai tenggat waktu!`;
    if (offsetMs > 0) {
      if (offsetMs === 10 * 60 * 1000) bodyText = `Tugas "${task.title}" akan jatuh tempo dalam 10 menit!`;
      else if (offsetMs === 30 * 60 * 1000) bodyText = `Tugas "${task.title}" akan jatuh tempo dalam 30 menit!`;
      else if (offsetMs === 60 * 60 * 1000) bodyText = `Tugas "${task.title}" akan jatuh tempo dalam 1 jam!`;
      else if (offsetMs === 24 * 60 * 60 * 1000) bodyText = `Tugas "${task.title}" akan jatuh tempo besok!`;
    }

    await Notifications.scheduleNotificationAsync({
      identifier: `task-${task.id}`,
      content: {
        title: offsetMs === 0 ? 'Tenggat Waktu! ⏰' : 'Pengingat Tugas ⏰',
        body: bodyText,
        sound: 'omni_bell.wav',
        data: { taskId: task.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: remindAtMs,
        channelId: 'daily-reminders',
      } as Notifications.NotificationTriggerInput,
    });
  } catch (error) {
    console.error('Failed to schedule task alarm:', error);
  }
}

/**
 * Cancels a previously scheduled task alarm.
 */
export async function cancelTaskAlarm(taskId: string) {
  try {
    await Notifications.cancelScheduledNotificationAsync(`task-${taskId}`);
    // Also cancel old identifier format just in case
    await Notifications.cancelScheduledNotificationAsync(`task-adv-${taskId}`);
  } catch (error) {
    console.error('Failed to cancel task alarm:', error);
  }
}

/**
 * Cancels the old alarm and schedules a new one based on the current task data.
 */
export async function rescheduleTaskAlarm(task: TaskRow) {
  await cancelTaskAlarm(task.id);
  if (!task.is_completed) {
    await scheduleTaskAlarm(task);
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
          title: 'Tabungan Baru Dibuat! 💰',
          body: `Kamu berhasil membuat tabungan "${title}"!`,
          sound: 'omni_bell.wav',
        },
        trigger: null,
      });
      return;
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Tabungan Baru Dibuat! 💰',
        body: `Kamu berhasil membuat tabungan "${title}" notifikasi akan dikirim ${freqText} jam 8 malam!`,
        sound: 'omni_bell.wav',
      },
      trigger: null,
    });
  } catch (error) {
    console.error('Failed to send saving goal creation notification:', error);
  }
}

/**
 * Triggers an instant notification when a task is successfully created.
 */
export async function notifyTaskCreated(title: string, expiresAt: Date | null, reminderAdvance?: number | null) {
  try {
    const hasPermission = await requestPermissions();
    if (!hasPermission) return;

    if (!expiresAt) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Tugas Baru Dibuat! ⏰',
          body: `Kamu berhasil membuat tugas "${title}"!`,
          sound: 'omni_bell.wav',
        },
        trigger: null,
      });
      return;
    }

    const pad = (n: number) => n.toString().padStart(2, '0');
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];
    const formattedExpiry = `${days[expiresAt.getDay()]}, ${expiresAt.getDate()} ${months[expiresAt.getMonth()]} ${expiresAt.getFullYear()} ${pad(expiresAt.getHours())}:${pad(expiresAt.getMinutes())}`;

    let extraMsg = '';
    if (reminderAdvance) {
      const timeDesc = reminderAdvance === 1 ? 'besok' : 'lusa';
      extraMsg = ` Kami juga akan mengingatkanmu ${timeDesc} sebelum tenggat.`;
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Tugas Baru Dibuat! ⏰',
        body: `Tugas "${title}" (tenggat: ${formattedExpiry}) berhasil dibuat!${extraMsg}`,
        sound: 'omni_bell.wav',
      },
      trigger: null,
    });
  } catch (error) {
    console.error('Failed to send task creation notification:', error);
  }
}

// =============================================
// Daily Reminders — Finance & Grab Log
// =============================================

const DAILY_REMINDER_FINANCE_ID = 'daily-reminder-finance';
const DAILY_REMINDER_GRAB_ID = 'daily-reminder-grab';

/**
 * Menjadwalkan notifikasi pengingat harian berdasarkan preferensi pengguna.
 * Menerima waktu dalam format 'HH:mm' dan boolean per-kategori.
 * Sebelum menjadwalkan ulang, semua pengingat harian lama dibatalkan terlebih dahulu.
 */
export async function scheduleDailyReminders(
  time: string,
  financeEnabled: boolean,
  grabEnabled: boolean
): Promise<boolean> {
  try {
    const hasPermission = await requestPermissions();
    if (!hasPermission) return false;

    // Bersihkan jadwal lama
    await cancelDailyReminders();

    const [hourStr, minuteStr] = time.split(':');
    const hour = parseInt(hourStr ?? '20', 10);
    const minute = parseInt(minuteStr ?? '0', 10);

    if (financeEnabled) {
      await Notifications.scheduleNotificationAsync({
        identifier: DAILY_REMINDER_FINANCE_ID,
        content: {
          title: 'Catat Transaksi Hari Ini 📝',
          body: 'Jaga keuanganmu tetap terpantau. Ketuk untuk mencatat pengeluaran hari ini.',
          sound: 'omni_bell.wav',
          data: { screen: 'transactions' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
          repeats: true,
          channelId: 'daily-reminders',
        } as Notifications.NotificationTriggerInput,
      });
    }

    if (grabEnabled) {
      await Notifications.scheduleNotificationAsync({
        identifier: DAILY_REMINDER_GRAB_ID,
        content: {
          title: 'Catat Log Grab Hari Ini 🚗',
          body: 'Jangan lupa catat pendapatan dan kilometer perjalanan Grab Anda hari ini.',
          sound: 'omni_bell.wav',
          data: { screen: 'grab-log' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute: Math.min(minute + 5, 59), // Geser 5 menit agar tidak tumpuk
          repeats: true,
          channelId: 'daily-reminders',
        } as Notifications.NotificationTriggerInput,
      });
    }

    return true;
  } catch (error) {
    console.error('Failed to schedule daily reminders:', error);
    return false;
  }
}

/**
 * Membatalkan seluruh notifikasi pengingat harian (finance + grab).
 */
export async function cancelDailyReminders(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(DAILY_REMINDER_FINANCE_ID);
    await Notifications.cancelScheduledNotificationAsync(DAILY_REMINDER_GRAB_ID);
  } catch (error) {
    // Abaikan error jika notifikasi belum pernah dijadwalkan
    console.warn('cancelDailyReminders warning:', error);
  }
}

/**
 * Helper: Sinkronisasi pengingat berdasarkan state terbaru dari settingsStore.
 * Dipanggil dari UI setiap kali pengguna mengubah toggle atau waktu.
 */
export async function rescheduleRemindersFromStore(
  enabled: boolean,
  time: string,
  financeEnabled: boolean,
  grabEnabled: boolean
): Promise<boolean> {
  if (!enabled || (!financeEnabled && !grabEnabled)) {
    await cancelDailyReminders();
    return true;
  }
  return scheduleDailyReminders(time, financeEnabled, grabEnabled);
}
