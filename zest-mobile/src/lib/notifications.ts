import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { getMeta, setMeta } from './db';

const SYNC_REMINDER_CHANNEL_ID = 'zest-sync-reminders';
const SYNC_REMINDER_META_KEY = 'sync_reminder_notification_id';
const TWENTY_FOUR_HOURS_SECONDS = 24 * 60 * 60;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function ensureNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(SYNC_REMINDER_CHANNEL_ID, {
      name: 'Sync Reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 150],
      lightColor: '#F59E0B',
    });
  }

  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;

  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export async function cancelSyncReminder(): Promise<void> {
  try {
    const previousId = await getMeta(SYNC_REMINDER_META_KEY);
    if (previousId) {
      await Notifications.cancelScheduledNotificationAsync(previousId);
    }
  } catch {
    // Ignore if already dismissed or absent
  }
}

/**
 * Cancels any pending unsynced reminder and schedules a fresh local notification
 * for 24 hours from now.
 */
export async function reschedule24HourSyncReminder(): Promise<void> {
  const granted = await ensureNotificationPermissions();
  if (!granted) return;

  await cancelSyncReminder();

  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Zest Sync Reminder',
      body: "Zest hasn't synced in 24 hours — open on Wi-Fi to back up your transactions.",
      sound: false,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: TWENTY_FOUR_HOURS_SECONDS,
      repeats: false,
      channelId: Platform.OS === 'android' ? SYNC_REMINDER_CHANNEL_ID : undefined,
    },
  });

  await setMeta(SYNC_REMINDER_META_KEY, id);
}
