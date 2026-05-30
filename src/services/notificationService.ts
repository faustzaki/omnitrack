import * as Notifications from 'expo-notifications';
import { getSavingGoalsWithCurrentAmount } from './localDb';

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
 * Schedules an alarm for a specific task.
 */
export async function scheduleTaskAlarm(taskId: string, title: string, expiresAt: Date) {
  try {
    const hasPermission = await requestPermissions();
    if (!hasPermission) return;

    // Ensure date is in the future
    if (expiresAt.getTime() <= new Date().getTime()) {
      return;
    }

    await Notifications.scheduleNotificationAsync({
      identifier: `task-${taskId}`,
      content: {
        title: 'Pengingat Tugas! ⏰',
        body: `Tugas "${title}" telah mencapai tenggat waktu!`,
        sound: 'omni_bell.wav',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: expiresAt.getTime(),
        channelId: 'daily-reminders'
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
  } catch (error) {
    console.error('Failed to cancel task alarm:', error);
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
export async function notifyTaskCreated(title: string, expiresAt: Date | null) {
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

    const formattedExpiry = expiresAt.toLocaleString('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Tugas Baru Dibuat! ⏰',
        body: `Kamu berhasil membuat tugas "${title}" dengan tenggat waktu ${formattedExpiry}, kami akan memberi tahu ketika sudah waktunya`,
        sound: 'omni_bell.wav',
      },
      trigger: null,
    });
  } catch (error) {
    console.error('Failed to send task creation notification:', error);
  }
}
