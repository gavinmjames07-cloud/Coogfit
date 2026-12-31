import { Workout } from '@/context/WorkoutContext';
import { slimProgressPhotosForCloud, type ProgressPhotoRecord } from './progress-photos';

export type CloudSavePayload = {
  userId: string;
  email?: string;
  profile?: Record<string, unknown>;
  workouts?: unknown[];
  favoriteWorkouts?: unknown[];
  badges?: unknown[];
  schedule?: unknown[];
  settings?: Record<string, unknown>;
};

const MAX_INTERVAL_SAMPLES = 80;

export type SlimCloudSaveOptions = {
  /** Drop per-round interval arrays (keeps avgIntervalMs). Use on 504 retry. */
  stripIntervals?: boolean;
};

export function slimWorkoutForCloud(workout: Workout, options?: SlimCloudSaveOptions): Workout {
  const { intervalTimesMs, ...rest } = workout;

  if (options?.stripIntervals || !intervalTimesMs?.length) {
    return rest;
  }

  if (intervalTimesMs.length <= MAX_INTERVAL_SAMPLES) {
    return { ...rest, intervalTimesMs };
  }

  return {
    ...rest,
    intervalTimesMs: intervalTimesMs.slice(-MAX_INTERVAL_SAMPLES),
    avgIntervalMs:
      rest.avgIntervalMs ??
      Math.round(intervalTimesMs.reduce((sum, ms) => sum + ms, 0) / intervalTimesMs.length),
  };
}

/** Smaller JSON for DynamoDB — badges are recomputed on device from workouts. */
export function prepareCloudSavePayload(
  payload: CloudSavePayload,
  options?: SlimCloudSaveOptions,
): CloudSavePayload {
  const profile = { ...(payload.profile || {}) };
  delete profile.favoriteWorkouts;
  delete profile.profilePhoto;

  const rawPhotos = profile.progressPhotos;
  if (Array.isArray(rawPhotos)) {
    profile.progressPhotos = slimProgressPhotosForCloud(rawPhotos as ProgressPhotoRecord[]);
  } else {
    delete profile.progressPhotos;
  }

  return {
    userId: payload.userId,
    email: payload.email,
    profile,
    workouts: (payload.workouts || []).map((w) => slimWorkoutForCloud(w as Workout, options)),
    favoriteWorkouts: (payload.favoriteWorkouts || []).map((w) =>
      slimWorkoutForCloud(w as Workout, options),
    ),
    schedule: payload.schedule || [],
    settings: payload.settings || {},
  };
}

export function cloudPayloadByteSize(payload: CloudSavePayload) {
  return new TextEncoder().encode(JSON.stringify(payload)).length;
}
