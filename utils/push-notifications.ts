import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const PREFS_KEY = 'coogfit:notificationPreferences';
const LEGACY_REMINDERS_KEY = 'coogfit:workoutRemindersEnabled';
const ANDROID_CHANNEL_ID = 'coogfit-notifications';

export type NotificationCategory = 'training' | 'goals' | 'campus' | 'wellness';

export type NotificationTypeId =
  | 'daily_workout'
  | 'morning_motivation'
  | 'schedule_prep'
  | 'streak_nudge'
  | 'feed_reminder'
  | 'weekly_goal'
  | 'midweek_goal'
  | 'monday_kickoff'
  | 'friday_leaderboard'
  | 'badge_watch'
  | 'pr_board'
  | 'rest_recovery';

export const NOTIFICATION_SECTIONS: { id: NotificationCategory; title: string }[] = [
  { id: 'training', title: 'TRAINING' },
  { id: 'goals', title: 'GOALS & PROGRESS' },
  { id: 'campus', title: 'CAMPUS & RANK' },
  { id: 'wellness', title: 'RECOVERY' },
];

export type NotificationTypeConfig = {
  enabled: boolean;
  hour: number;
  minute: number;
  /** 1 = Sunday … 7 = Saturday (expo-notifications weekly trigger) */
  weekday?: number;
};

export type NotificationPreferences = {
  types: Record<NotificationTypeId, NotificationTypeConfig>;
};

export type NotificationCatalogEntry = {
  id: NotificationTypeId;
  category: NotificationCategory;
  title: string;
  description: string;
  scheduleKind: 'daily' | 'weekly';
  defaultWeekday?: number;
  defaultHour: number;
  defaultMinute: number;
  notificationTitle: string;
  notificationBody: string;
};

export const NOTIFICATION_CATALOG: NotificationCatalogEntry[] = [
  {
    id: 'daily_workout',
    category: 'training',
    title: 'Daily Workout Check-In',
    description: 'Nudge To Log Today\'s Session And Keep Your Streak Alive.',
    scheduleKind: 'daily',
    defaultHour: 17,
    defaultMinute: 0,
    notificationTitle: 'CoogFit',
    notificationBody: 'Log today\'s workout and stay on your campus streak.',
  },
  {
    id: 'morning_motivation',
    category: 'training',
    title: 'Morning Training Kickoff',
    description: 'Start The Day With A Quick Reminder To Move.',
    scheduleKind: 'daily',
    defaultHour: 7,
    defaultMinute: 0,
    notificationTitle: 'Good morning, Coog',
    notificationBody: 'Plan your training for today — even 20 minutes counts.',
  },
  {
    id: 'schedule_prep',
    category: 'training',
    title: 'Today\'s Schedule',
    description: 'Reminder To Check Planned Workouts On Home.',
    scheduleKind: 'daily',
    defaultHour: 8,
    defaultMinute: 0,
    notificationTitle: 'Today\'s plan',
    notificationBody: 'Open Home and see what you scheduled for today.',
  },
  {
    id: 'streak_nudge',
    category: 'training',
    title: 'Streak Saver',
    description: 'Evening Reminder If You Still Have Time To Log A Workout Today.',
    scheduleKind: 'daily',
    defaultHour: 20,
    defaultMinute: 0,
    notificationTitle: 'Protect your streak',
    notificationBody: 'You still have time to log a workout before the day ends.',
  },
  {
    id: 'weekly_goal',
    category: 'goals',
    title: 'Weekly Goal Recap',
    description: 'Sunday Evening Reminder To Review Your Weekly Training Target.',
    scheduleKind: 'weekly',
    defaultWeekday: 1,
    defaultHour: 19,
    defaultMinute: 0,
    notificationTitle: 'CoogFit weekly check-in',
    notificationBody: 'See how close you are to your weekly workout goal.',
  },
  {
    id: 'midweek_goal',
    category: 'goals',
    title: 'Mid-Week Goal Check',
    description: 'Wednesday Pulse On Weekly Workout Progress.',
    scheduleKind: 'weekly',
    defaultWeekday: 4,
    defaultHour: 18,
    defaultMinute: 0,
    notificationTitle: 'Mid-week progress',
    notificationBody: 'You\'re halfway through the week — check your goal on Home.',
  },
  {
    id: 'badge_watch',
    category: 'goals',
    title: 'Badge Progress',
    description: 'Saturday Reminder To See Badges You\'re Close To Unlocking.',
    scheduleKind: 'weekly',
    defaultWeekday: 7,
    defaultHour: 11,
    defaultMinute: 0,
    notificationTitle: 'Badge hunt',
    notificationBody: 'Open Explore and see which campus badges you can unlock next.',
  },
  {
    id: 'pr_board',
    category: 'goals',
    title: 'PR Board Check-In',
    description: 'Thursday Reminder To Review Personal Records.',
    scheduleKind: 'weekly',
    defaultWeekday: 5,
    defaultHour: 19,
    defaultMinute: 0,
    notificationTitle: 'PR check-in',
    notificationBody: 'Log a lift or cardio session and chase a new personal record.',
  },
  {
    id: 'feed_reminder',
    category: 'campus',
    title: 'Campus Feed Check-In',
    description: 'Reminder To Share A Photo On The Daily Rank Feed.',
    scheduleKind: 'daily',
    defaultHour: 18,
    defaultMinute: 0,
    notificationTitle: 'Coog check-in',
    notificationBody: 'Post to the campus daily feed and show what you\'re working on.',
  },
  {
    id: 'friday_leaderboard',
    category: 'campus',
    title: 'Leaderboard Pulse',
    description: 'Friday Nudge To Check Campus Rankings On Rank.',
    scheduleKind: 'weekly',
    defaultWeekday: 6,
    defaultHour: 17,
    defaultMinute: 0,
    notificationTitle: 'Campus rankings',
    notificationBody: 'See where you stand on the CoogFit leaderboard this week.',
  },
  {
    id: 'monday_kickoff',
    category: 'campus',
    title: 'Week Kickoff',
    description: 'Monday Morning Reset For The New Training Week.',
    scheduleKind: 'weekly',
    defaultWeekday: 2,
    defaultHour: 8,
    defaultMinute: 0,
    notificationTitle: 'New week, new reps',
    notificationBody: 'Set your focus for the week and log your first session.',
  },
  {
    id: 'rest_recovery',
    category: 'wellness',
    title: 'Recovery Sunday',
    description: 'Gentle Reminder To Rest, Stretch, Or Take A Light Day.',
    scheduleKind: 'weekly',
    defaultWeekday: 1,
    defaultHour: 10,
    defaultMinute: 0,
    notificationTitle: 'Recovery day',
    notificationBody: 'Mobility, hydration, and sleep count — recharge for next week.',
  },
];

export type NotificationTimePreset = { label: string; hour: number; minute: number };

/** Hourly slots from 6:00 AM through 10:00 PM for notification time pickers. */
export const NOTIFICATION_TIME_PRESETS: NotificationTimePreset[] = Array.from(
  { length: 17 },
  (_, index) => {
    const hour = 6 + index;
    const date = new Date();
    date.setHours(hour, 0, 0, 0);
    return {
      label: date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
      hour,
      minute: 0,
    };
  },
);

const NOTIFICATION_TYPE_IDS = NOTIFICATION_CATALOG.map((entry) => entry.id);

function notificationIdentifier(type: NotificationTypeId) {
  return `coogfit-notif-${type}`;
}

function defaultTypeConfig(entry: NotificationCatalogEntry, enabled = false): NotificationTypeConfig {
  return {
    enabled,
    hour: entry.defaultHour,
    minute: entry.defaultMinute,
    ...(entry.scheduleKind === 'weekly' ? { weekday: entry.defaultWeekday ?? 1 } : {}),
  };
}

function defaultPreferences(enableDailyWorkout = false): NotificationPreferences {
  return {
    types: Object.fromEntries(
      NOTIFICATION_CATALOG.map((entry) => [
        entry.id,
        defaultTypeConfig(entry, entry.id === 'daily_workout' && enableDailyWorkout),
      ]),
    ) as Record<NotificationTypeId, NotificationTypeConfig>,
  };
}

export function formatNotificationTime(hour: number, minute: number) {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function formatNotificationSchedule(entry: NotificationCatalogEntry, config: NotificationTypeConfig) {
  const time = formatNotificationTime(config.hour, config.minute);
  if (entry.scheduleKind === 'weekly') {
    const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const day = weekdays[(config.weekday ?? entry.defaultWeekday ?? 1) - 1] || 'Sunday';
    return `${day}s At ${time}`;
  }
  return `Every Day At ${time}`;
}

export async function getNotificationPreferences(): Promise<NotificationPreferences> {
  const raw = await AsyncStorage.getItem(PREFS_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as NotificationPreferences;
      return mergeWithDefaults(parsed);
    } catch {
      // fall through to migration
    }
  }

  const legacy = await AsyncStorage.getItem(LEGACY_REMINDERS_KEY);
  const prefs = defaultPreferences(legacy === '1');
  await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  return prefs;
}

function mergeWithDefaults(partial: NotificationPreferences): NotificationPreferences {
  const base = defaultPreferences();
  for (const entry of NOTIFICATION_CATALOG) {
    const saved = partial.types?.[entry.id];
    base.types[entry.id] = {
      ...defaultTypeConfig(entry, false),
      ...saved,
      hour: Number.isFinite(saved?.hour) ? saved!.hour : entry.defaultHour,
      minute: Number.isFinite(saved?.minute) ? saved!.minute : entry.defaultMinute,
      ...(entry.scheduleKind === 'weekly'
        ? { weekday: saved?.weekday ?? entry.defaultWeekday ?? 1 }
        : {}),
    };
  }
  return base;
}

async function saveNotificationPreferences(prefs: NotificationPreferences) {
  await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

export function hasAnyNotificationTypeEnabled(prefs: NotificationPreferences) {
  return NOTIFICATION_TYPE_IDS.some((id) => prefs.types[id]?.enabled);
}

/** @deprecated Use hasAnyNotificationTypeEnabled after loading prefs */
export async function getWorkoutRemindersEnabled() {
  const prefs = await getNotificationPreferences();
  return hasAnyNotificationTypeEnabled(prefs);
}

export function configureNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export async function openNotificationSettings() {
  if (Platform.OS === 'web') return;
  try {
    await Linking.openSettings();
  } catch (error) {
    console.warn('[CoogFit] Could not open app settings:', error);
  }
}

export async function areNotificationPermissionsGranted() {
  if (Platform.OS === 'web') return false;
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted';
}

/** @deprecated */
export const areWorkoutReminderPermissionsGranted = areNotificationPermissionsGranted;

async function requestNotificationPermissions() {
  configureNotificationHandler();
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted') return true;
  if (current.status === 'denied' && current.canAskAgain === false) {
    return false;
  }
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;

  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: 'CoogFit reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

async function cancelAllCoogFitNotifications() {
  if (Platform.OS === 'web') return;
  await Promise.all(
    NOTIFICATION_TYPE_IDS.map((type) =>
      Notifications.cancelScheduledNotificationAsync(notificationIdentifier(type)),
    ),
  );
}

export async function syncNotificationScheduleFromStorage() {
  const prefs = await getNotificationPreferences();
  const granted = await areNotificationPermissionsGranted();
  if (!granted || !hasAnyNotificationTypeEnabled(prefs)) {
    await cancelAllCoogFitNotifications();
    return false;
  }
  return applyNotificationSchedule(prefs);
}

async function applyNotificationSchedule(prefs: NotificationPreferences) {
  if (Platform.OS === 'web') return false;

  configureNotificationHandler();
  await ensureAndroidChannel();

  if (!Device.isDevice) {
    console.log('[CoogFit] Notifications require a physical device');
    return false;
  }

  const granted = await requestNotificationPermissions();
  if (!granted) {
    return false;
  }

  await cancelAllCoogFitNotifications();

  for (const entry of NOTIFICATION_CATALOG) {
    const config = prefs.types[entry.id];
    if (!config?.enabled) continue;

    const trigger =
      entry.scheduleKind === 'weekly'
        ? {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday: config.weekday ?? entry.defaultWeekday ?? 1,
            hour: config.hour,
            minute: config.minute,
            channelId: ANDROID_CHANNEL_ID,
          }
        : {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: config.hour,
            minute: config.minute,
            channelId: ANDROID_CHANNEL_ID,
          };

    await Notifications.scheduleNotificationAsync({
      identifier: notificationIdentifier(entry.id),
      content: {
        title: entry.notificationTitle,
        body: entry.notificationBody,
        ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
      },
      trigger,
    });
  }

  return true;
}

export async function requestNotificationAccess() {
  if (Platform.OS === 'web') return false;
  const granted = await requestNotificationPermissions();
  if (!granted) return false;
  return syncNotificationScheduleFromStorage();
}

export async function setNotificationTypeEnabled(
  typeId: NotificationTypeId,
  enabled: boolean,
): Promise<{ prefs: NotificationPreferences; scheduled: boolean }> {
  const prefs = await getNotificationPreferences();
  prefs.types[typeId] = { ...prefs.types[typeId], enabled };
  await saveNotificationPreferences(prefs);

  const granted = await areNotificationPermissionsGranted();
  if (!granted) {
    return { prefs, scheduled: false };
  }

  const scheduled = await applyNotificationSchedule(prefs);
  return { prefs, scheduled };
}

export async function setNotificationTypeTime(
  typeId: NotificationTypeId,
  hour: number,
  minute: number,
): Promise<{ prefs: NotificationPreferences; scheduled: boolean }> {
  const prefs = await getNotificationPreferences();
  prefs.types[typeId] = { ...prefs.types[typeId], hour, minute };
  await saveNotificationPreferences(prefs);

  if (!prefs.types[typeId].enabled) {
    return { prefs, scheduled: true };
  }

  const granted = await areNotificationPermissionsGranted();
  if (!granted) {
    return { prefs, scheduled: false };
  }

  const scheduled = await applyNotificationSchedule(prefs);
  return { prefs, scheduled };
}

/** @deprecated Use syncNotificationScheduleFromStorage */
export const syncWorkoutRemindersFromStorage = syncNotificationScheduleFromStorage;

/** @deprecated */
export async function setWorkoutRemindersEnabled(enabled: boolean) {
  const prefs = await getNotificationPreferences();
  prefs.types.daily_workout = { ...prefs.types.daily_workout, enabled };
  await saveNotificationPreferences(prefs);
  if (!enabled) {
    const granted = await areNotificationPermissionsGranted();
    if (granted) await applyNotificationSchedule(prefs);
    else await cancelAllCoogFitNotifications();
    return true;
  }
  return syncNotificationScheduleFromStorage();
}

/** @deprecated */
export async function enableWorkoutReminders() {
  return syncNotificationScheduleFromStorage();
}

/** @deprecated */
export async function disableWorkoutReminders() {
  await cancelAllCoogFitNotifications();
}
