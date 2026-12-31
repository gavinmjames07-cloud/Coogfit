import { AthleteProfile, ProgressPhoto, ScheduledWorkout, Workout } from '@/context/WorkoutContext';
import { mergeProgressPhotoRecords } from './progress-photos';

export type LocalOwnerSnapshot = {
  workouts: Workout[];
  favoriteWorkouts: Workout[];
  schedule: ScheduledWorkout[];
  weeklyGoal: number;
  unit: 'miles' | 'km';
  themeMode: 'cream' | 'dark';
  athleteProfile: AthleteProfile;
  profilePhoto: string | null;
  progressPhotos: ProgressPhoto[];
  coogCheckInDays: string[];
};

export type CloudUserSnapshot = {
  profile?: Record<string, unknown>;
  workouts?: unknown[];
  favoriteWorkouts?: unknown[];
  schedule?: unknown[];
  settings?: { weeklyGoal?: number; unit?: string; themeMode?: string };
};

export function workoutIdentityKey(workout: Workout) {
  return [
    workout.type,
    workout.date,
    workout.exercise || '',
    workout.distance || '',
    workout.time || '',
    workout.weight || '',
    workout.sets || '',
    workout.reps || '',
  ].join('|');
}

function asWorkouts(value: unknown): Workout[] {
  return Array.isArray(value) ? (value as Workout[]) : [];
}

function asSchedule(value: unknown): ScheduledWorkout[] {
  return Array.isArray(value) ? (value as ScheduledWorkout[]) : [];
}

function mergeWorkouts(...lists: Workout[][]) {
  const map = new Map<string, Workout>();
  for (const list of lists) {
    for (const workout of list) {
      map.set(workoutIdentityKey(workout), workout);
    }
  }
  return [...map.values()].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

function mergeById<T extends { id: string }>(...lists: T[][]) {
  const map = new Map<string, T>();
  for (const list of lists) {
    for (const item of list) {
      map.set(item.id, item);
    }
  }
  return [...map.values()];
}

function profileHasData(profile: AthleteProfile) {
  return Boolean(profile.name.trim() || profile.age.trim() || profile.weight.trim());
}

function pickProfile(...profiles: AthleteProfile[]) {
  return profiles.find(profileHasData) || profiles[0];
}

function mergeDayKeys(...lists: string[][]) {
  return [...new Set(lists.flat().filter(Boolean))].sort();
}

export function cloudToLocalSnapshot(cloud: CloudUserSnapshot, defaults: AthleteProfile): LocalOwnerSnapshot {
  const profile = (cloud.profile || {}) as Record<string, unknown>;
  return {
    workouts: asWorkouts(cloud.workouts),
    favoriteWorkouts: asWorkouts(cloud.favoriteWorkouts?.length ? cloud.favoriteWorkouts : profile.favoriteWorkouts),
    schedule: asSchedule(cloud.schedule),
    weeklyGoal: Number(cloud.settings?.weeklyGoal || 4),
    unit: cloud.settings?.unit === 'km' ? 'km' : 'miles',
    themeMode: cloud.settings?.themeMode === 'dark' ? 'dark' : 'cream',
    athleteProfile: { ...defaults, ...(profile as Partial<AthleteProfile>) },
    profilePhoto: typeof profile.profilePhoto === 'string' ? profile.profilePhoto : null,
    progressPhotos: Array.isArray(profile.progressPhotos) ? (profile.progressPhotos as ProgressPhoto[]) : [],
    coogCheckInDays: Array.isArray(profile.coogCheckInDays)
      ? profile.coogCheckInDays.filter((day): day is string => typeof day === 'string')
      : [],
  };
}

/** Stable string for “did user data change since last cloud save?” */
export function ownerSyncFingerprint(snapshot: LocalOwnerSnapshot) {
  return [
    snapshot.workouts.map(workoutIdentityKey).join('\n'),
    snapshot.favoriteWorkouts.map(workoutIdentityKey).join('\n'),
    snapshot.schedule.map((item) => item.id).join('\n'),
    snapshot.weeklyGoal,
    snapshot.unit,
    snapshot.themeMode,
    JSON.stringify(snapshot.athleteProfile),
    snapshot.profilePhoto || '',
    snapshot.progressPhotos
      .map((photo) => `${photo.id}:${photo.cloudKey || ''}`)
      .join('\n'),
    snapshot.coogCheckInDays.join('\n'),
  ].join('|');
}

export function mergeOwnerSnapshots(
  local: LocalOwnerSnapshot,
  cloud: CloudUserSnapshot | null | undefined,
  guest: LocalOwnerSnapshot | null | undefined,
  defaults: AthleteProfile,
): LocalOwnerSnapshot & { shouldRepairCloud: boolean } {
  const cloudSnap = cloud ? cloudToLocalSnapshot(cloud, defaults) : null;
  const guestSnap = guest || null;

  const mergedWorkouts = mergeWorkouts(
    local.workouts,
    cloudSnap?.workouts || [],
    guestSnap?.workouts || [],
  );

  const localCount = local.workouts.length;
  const cloudCount = cloudSnap?.workouts.length || 0;
  const guestCount = guestSnap?.workouts.length || 0;
  const shouldRepairCloud = Boolean(cloud) && cloudCount < mergedWorkouts.length;

  const richest =
    localCount >= cloudCount && localCount >= guestCount
      ? local
      : guestCount >= cloudCount && guestSnap
        ? guestSnap
        : cloudSnap || local;

  return {
    workouts: mergedWorkouts,
    favoriteWorkouts: mergeWorkouts(local.favoriteWorkouts, cloudSnap?.favoriteWorkouts || [], guestSnap?.favoriteWorkouts || []),
    schedule: mergeById(local.schedule, cloudSnap?.schedule || [], guestSnap?.schedule || []),
    weeklyGoal: Math.max(local.weeklyGoal, cloudSnap?.weeklyGoal || 0, guestSnap?.weeklyGoal || 0) || 4,
    unit: richest.unit,
    themeMode: richest.themeMode,
    athleteProfile: pickProfile(local.athleteProfile, cloudSnap?.athleteProfile || defaults, guestSnap?.athleteProfile || defaults),
    profilePhoto: local.profilePhoto || cloudSnap?.profilePhoto || guestSnap?.profilePhoto || null,
    progressPhotos: mergeProgressPhotoRecords(
      local.progressPhotos,
      cloudSnap?.progressPhotos || [],
      guestSnap?.progressPhotos || [],
    ),
    coogCheckInDays: mergeDayKeys(
      local.coogCheckInDays,
      cloudSnap?.coogCheckInDays || [],
      guestSnap?.coogCheckInDays || [],
    ),
    shouldRepairCloud,
  };
}
