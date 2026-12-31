import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCurrentUser } from 'aws-amplify/auth';
import { Hub } from 'aws-amplify/utils';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CloudSavePayload, deleteProgressPhotoCloud, isLeaderboardConfigured, isProgressPhotoCloudConfigured, loadUserData, saveUserData, syncLeaderboardEntry, uploadProgressPhoto } from '../api';
import { buildBadges, type Badge } from '../utils/athlete-badges';
import { buildLeaderboardSyncPayload } from '../utils/public-athlete-profile';
import { localDayKey } from '../utils/leaderboard-score';
import { cloudToLocalSnapshot, LocalOwnerSnapshot, mergeOwnerSnapshots, ownerSyncFingerprint } from '../utils/cloud-state-merge';
import { syncFeedProfilePhoto } from '../utils/feed-profile-sync';
import { resolveProfilePhotoUri } from '../utils/profile-photo';
import {
  deleteProgressPhotoFile,
  resolveProgressPhotos,
  sortProgressPhotos,
} from '../utils/progress-photos';
import { backupProgressPhotosToCloud } from '../utils/progress-photo-cloud';

const HYDRATION_SETTLE_MS = 1200;
const CLOUD_LOAD_RETRY_MS = 30_000;
const AUTO_SYNC_DEBOUNCE_MS = 2000;
import { brandBorders, darkGraySurfaces, electricSurfaces, ELECTRIC_RED, UH_COUGAR_BLUE } from '../constants/brand';

export type ThemeMode = 'cream' | 'dark';
export type GoalType = 'Fat Loss' | 'Muscle Gain' | 'Endurance' | 'Athleticism' | 'Hybrid';
export type ExperienceLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type LiveSessionLiftEntry = {
  exercise: string;
  sets: string;
  reps: string;
  weight?: string;
};

export type LiveCardioSegmentEntry = {
  name: string;
  rounds: number;
  workSeconds: number;
  restSeconds: number;
  distance?: string;
};

export type Workout = {
  type: 'lift' | 'run';
  date: string;
  exercise?: string;
  sets?: string;
  reps?: string;
  weight?: string;
  distance?: string;
  time?: string;
  durationSeconds?: number;
  cardioType?: string;
  liveSession?: boolean;
  liveSessionLifts?: LiveSessionLiftEntry[];
  sessionDurationSeconds?: number;
  liveCardio?: boolean;
  intervalTimesMs?: number[];
  avgIntervalMs?: number;
  liveCardioSegments?: LiveCardioSegmentEntry[];
};

export type ScheduledWorkout = {
  id: string;
  day: string;
  title: string;
  type: 'lift' | 'run';
  exercise?: string;
  sets?: string;
  reps?: string;
  weight?: string;
  distance?: string;
  time?: string;
  cardioType?: string;
};

export type AthleteProfile = {
  name: string;
  age: string;
  height: string;
  weight: string;
  goalWeight: string;
  goalType: GoalType;
  experience: ExperienceLevel;
  weeklyAvailability: string;
  targetDate: string;
  limitations: string;
  trainingStyle: string;
};

export type ProgressPhoto = {
  id: string;
  uri: string;
  date: string;
  cloudKey?: string;
};

export type { Badge } from '../utils/athlete-badges';

export type AppPalette = {
  mode: ThemeMode;
  red: string;
  maroon: string;
  gold: string;
  cougarBlue: string;
  electric: string;
  coral: string;
  charcoal: string;
  cream: string;
  bg: string;
  bg2: string;
  card: string;
  card2: string;
  field: string;
  field2: string;
  text: string;
  text2: string;
  muted: string;
  muted2: string;
  border: string;
  border2: string;
  softRed: string;
  softGold: string;
  softInk: string;
  shadow: string;
  shadowSoft: string;
  shadowHard: string;
};

type WorkoutContextType = {
  workouts: Workout[];
  addWorkout: (workout: Workout) => void;
  editWorkout: (index: number, workout: Workout) => void;
  deleteWorkout: (index: number) => void;
  favoriteWorkouts: Workout[];
  toggleFavoriteWorkout: (workout: Workout) => void;
  isFavoriteWorkout: (workout: Workout) => boolean;
  schedule: ScheduledWorkout[];
  addScheduledWorkout: (workout: ScheduledWorkout) => void;
  deleteScheduledWorkout: (id: string) => void;
  weeklyGoal: number;
  setWeeklyGoal: (goal: number) => void;
  unit: 'miles' | 'km';
  setUnit: (unit: 'miles' | 'km') => void;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  theme: AppPalette;
  badges: Badge[];
  athleteProfile: AthleteProfile;
  setAthleteProfile: (profile: AthleteProfile) => void;
  profilePhoto: string | null;
  setProfilePhoto: (uri: string | null) => void;
  progressPhotos: ProgressPhoto[];
  addProgressPhoto: (photo: ProgressPhoto) => void;
  deleteProgressPhoto: (id: string) => void;
  coogCheckInDays: string[];
  recordCoogCheckIn: (date?: string | Date) => void;
  currentOwner: string;
  isSignedIn: boolean;
  cloudSyncStatus: 'idle' | 'syncing' | 'saved' | 'error';
  cloudSyncMessage: string | null;
  syncToCloud: () => Promise<void>;
  reconnectAccount: () => Promise<void>;
};

const palettes: Record<ThemeMode, AppPalette> = {
  cream: {
    mode: 'cream',
    red: '#C8102E',
    maroon: '#6B0F1A',
    gold: '#F4C95D',
    cougarBlue: UH_COUGAR_BLUE,
    electric: ELECTRIC_RED,
    coral: '#FF6B6B',
    charcoal: '#141112',
    cream: electricSurfaces.cream,
    bg: electricSurfaces.bg,
    bg2: electricSurfaces.bg2,
    card: electricSurfaces.card,
    card2: electricSurfaces.card2,
    field: electricSurfaces.field,
    field2: electricSurfaces.field2,
    text: '#1B120C',
    text2: '#2A1C13',
    muted: '#8A4E5C',
    muted2: '#A66B78',
    border: brandBorders.cream.border,
    border2: brandBorders.cream.border2,
    softRed: electricSurfaces.softRed,
    softGold: electricSurfaces.softGray,
    softInk: '#1B120C10',
    shadow: '#3A2419',
    shadowSoft: '#3A241920',
    shadowHard: '#3A241940',
  },
  dark: {
    mode: 'dark',
    red: '#C8102E',
    maroon: '#5A0C1A',
    gold: '#F4C95D',
    cougarBlue: UH_COUGAR_BLUE,
    electric: ELECTRIC_RED,
    coral: '#FF6B6B',
    charcoal: '#0A0A0E',
    cream: '#FFF8ED',
    bg: '#07080C',
    bg2: '#0D0E14',
    card: 'rgba(21, 20, 30, 0.74)',
    card2: 'rgba(27, 26, 39, 0.70)',
    field: 'rgba(36, 34, 51, 0.72)',
    field2: 'rgba(45, 42, 65, 0.68)',
    text: '#FFF8ED',
    text2: '#EDE4D7',
    muted: '#AFA5B4',
    muted2: '#867D92',
    border: brandBorders.dark.border,
    border2: brandBorders.dark.border2,
    softRed: '#421421',
    softGold: darkGraySurfaces.softGray,
    softInk: '#FFFFFF10',
    shadow: '#000000',
    shadowSoft: '#00000055',
    shadowHard: '#000000AA',
  },
};

export const defaultAthleteProfile: AthleteProfile = {
  name: '',
  age: '',
  height: '',
  weight: '',
  goalWeight: '',
  goalType: 'Hybrid',
  experience: 'Intermediate',
  weeklyAvailability: '4',
  targetDate: '',
  limitations: '',
  trainingStyle: 'Strength + running',
};

const WorkoutContext = createContext<WorkoutContextType | undefined>(undefined);

function workoutKey(workout: Workout) {
  return JSON.stringify({
    type: workout.type,
    exercise: workout.exercise || '',
    sets: workout.sets || '',
    reps: workout.reps || '',
    weight: workout.weight || '',
    distance: workout.distance || '',
    time: workout.time || '',
    liveSession: workout.liveSession || false,
    liveSessionLifts: workout.liveSessionLifts || [],
    sessionDurationSeconds: workout.sessionDurationSeconds || 0,
  });
}
export function WorkoutProvider({ children }: { children: React.ReactNode }) {
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [favoriteWorkouts, setFavoriteWorkouts] = useState<Workout[]>([]);
  const [schedule, setSchedule] = useState<ScheduledWorkout[]>([]);
  const [weeklyGoal, setWeeklyGoal] = useState<number>(4);
  const [unit, setUnit] = useState<'miles' | 'km'>('miles');
  const [themeMode, setThemeMode] = useState<ThemeMode>('cream');
  const [athleteProfile, setAthleteProfile] = useState<AthleteProfile>(defaultAthleteProfile);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [progressPhotos, setProgressPhotos] = useState<ProgressPhoto[]>([]);
  const [coogCheckInDays, setCoogCheckInDays] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [currentOwner, setCurrentOwner] = useState('guest');
  const [currentEmail, setCurrentEmail] = useState<string | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'syncing' | 'saved' | 'error'>('idle');
  const [cloudSyncMessage, setCloudSyncMessage] = useState<string | null>(null);

  const hydrationReadyRef = useRef(false);
  const lastSyncedFingerprintRef = useRef<string | null>(null);
  const syncInFlightRef = useRef(false);
  const pendingRepairRef = useRef(false);
  /** False until this owner's cloud data has loaded. Saving replaces the whole cloud record, so never save before then. */
  const cloudLoadedRef = useRef(false);
  const cloudRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [cloudRetryCount, setCloudRetryCount] = useState(0);
  const autoSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeOwnerRef = useRef('guest');
  const loadedRef = useRef(false);

  const scopedKey = (owner: string, key: string) => `coogfit:${owner}:${key}`;
  const readJson = async <T,>(owner: string, key: string, fallback: T): Promise<T> => {
    const raw = await AsyncStorage.getItem(scopedKey(owner, key));
    if (!raw) return fallback;
    try { return JSON.parse(raw); } catch { return fallback; }
  };

  const loadLocalSnapshot = async (owner: string): Promise<LocalOwnerSnapshot> => {
    const localProfile = await readJson<AthleteProfile>(owner, 'athleteProfile', defaultAthleteProfile);
    return {
      workouts: await readJson<Workout[]>(owner, 'workouts', []),
      favoriteWorkouts: await readJson<Workout[]>(owner, 'favoriteWorkouts', []),
      schedule: await readJson<ScheduledWorkout[]>(owner, 'workoutSchedule', []),
      weeklyGoal: Number((await AsyncStorage.getItem(scopedKey(owner, 'weeklyGoal'))) || 4),
      unit: (await AsyncStorage.getItem(scopedKey(owner, 'unit'))) === 'km' ? 'km' : 'miles',
      themeMode: (await AsyncStorage.getItem(scopedKey(owner, 'themeMode'))) === 'dark' ? 'dark' : 'cream',
      athleteProfile: { ...defaultAthleteProfile, ...localProfile },
      profilePhoto: await resolveProfilePhotoUri(await AsyncStorage.getItem(scopedKey(owner, 'profilePhoto'))),
      progressPhotos: await resolveProgressPhotos(await readJson<ProgressPhoto[]>(owner, 'progressPhotos', []), owner),
      coogCheckInDays: await readJson<string[]>(owner, 'coogCheckInDays', []),
    };
  };

  const buildCloudSavePayload = (
    owner: string,
    email: string | null | undefined,
    snapshot: LocalOwnerSnapshot,
  ): CloudSavePayload => ({
    userId: owner,
    email: email || undefined,
    profile: {
      ...(snapshot.athleteProfile as unknown as Record<string, unknown>),
      coogCheckInDays: snapshot.coogCheckInDays,
      progressPhotos: snapshot.progressPhotos,
    },
    workouts: snapshot.workouts,
    favoriteWorkouts: snapshot.favoriteWorkouts,
    schedule: snapshot.schedule,
    settings: {
      weeklyGoal: snapshot.weeklyGoal,
      unit: snapshot.unit,
      themeMode: snapshot.themeMode,
    },
  });

  const applyLoadedState = (data: {
    workouts?: Workout[];
    favoriteWorkouts?: Workout[];
    schedule?: ScheduledWorkout[];
    weeklyGoal?: number;
    unit?: 'miles' | 'km';
    themeMode?: ThemeMode;
    athleteProfile?: AthleteProfile;
    profilePhoto?: string | null;
    progressPhotos?: ProgressPhoto[];
    coogCheckInDays?: string[];
  }) => {
    setWorkouts(Array.isArray(data.workouts) ? data.workouts : []);
    setFavoriteWorkouts(Array.isArray(data.favoriteWorkouts) ? data.favoriteWorkouts : []);
    setSchedule(Array.isArray(data.schedule) ? data.schedule : []);
    setWeeklyGoal(Number(data.weeklyGoal || 4));
    setUnit(data.unit === 'km' ? 'km' : 'miles');
    setThemeMode(data.themeMode === 'dark' ? 'dark' : 'cream');
    setAthleteProfile({ ...defaultAthleteProfile, ...(data.athleteProfile || {}) });
    setProfilePhoto(data.profilePhoto || null);
    setProgressPhotos(Array.isArray(data.progressPhotos) ? data.progressPhotos : []);
    setCoogCheckInDays(Array.isArray(data.coogCheckInDays) ? data.coogCheckInDays : []);
  };

  const recordCoogCheckIn = useCallback((date: string | Date = new Date()) => {
    const dayKey = localDayKey(date);
    if (!dayKey) return;
    setCoogCheckInDays((prev) => (prev.includes(dayKey) ? prev : [...prev, dayKey].sort()));
  }, []);

  const pushLeaderboardSync = async (
    owner: string,
    email: string | null | undefined,
    profile: AthleteProfile,
    workoutList: Workout[],
    goal: number,
    checkInDays: string[],
  ) => {
    if (owner === 'guest' || !isLeaderboardConfigured()) return;

    const displayName =
      profile.name.trim() ||
      email?.split('@')[0] ||
      'Coog Athlete';
    await syncLeaderboardEntry(
      buildLeaderboardSyncPayload({
        userId: owner,
        displayName,
        workouts: workoutList,
        weeklyGoal: goal,
        checkInDays,
      }),
    );
    console.log('[CoogFit] Leaderboard synced for', owner, displayName);
  };

  const currentSnapshot = useCallback(
    (): LocalOwnerSnapshot => ({
      workouts,
      favoriteWorkouts,
      schedule,
      weeklyGoal,
      unit,
      themeMode,
      athleteProfile,
      profilePhoto,
      progressPhotos,
      coogCheckInDays,
    }),
    [
      workouts,
      favoriteWorkouts,
      schedule,
      weeklyGoal,
      unit,
      themeMode,
      athleteProfile,
      profilePhoto,
      progressPhotos,
      coogCheckInDays,
    ],
  );

  const loadStateForOwner = useCallback(async (owner: string, email?: string | null) => {
    const sameOwnerSession = activeOwnerRef.current === owner && loadedRef.current;

    if (sameOwnerSession) {
      setCurrentEmail(email || null);
      return;
    }

    hydrationReadyRef.current = false;
    if (autoSyncTimerRef.current) {
      clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = null;
    }

    if (cloudRetryTimerRef.current) {
      clearTimeout(cloudRetryTimerRef.current);
      cloudRetryTimerRef.current = null;
    }

    setLoaded(false);
    loadedRef.current = false;
    cloudLoadedRef.current = false;

    const local = await loadLocalSnapshot(owner);
    let cloud: Record<string, unknown> | null = null;

    if (owner !== 'guest') {
      try {
        cloud = (await loadUserData(owner)) as Record<string, unknown> | null;
        cloudLoadedRef.current = true;
      } catch (error) {
        console.log('Cloud load skipped or failed:', error);
      }
    }

    const guestBackup = owner !== 'guest' ? await loadLocalSnapshot('guest') : null;
    const { shouldRepairCloud, ...merged } = mergeOwnerSnapshots(local, cloud, guestBackup, defaultAthleteProfile);
    merged.profilePhoto = await resolveProfilePhotoUri(merged.profilePhoto);
    merged.progressPhotos = await resolveProgressPhotos(merged.progressPhotos, owner);

    applyLoadedState(merged);

    setCurrentOwner(owner);
    activeOwnerRef.current = owner;
    setCurrentEmail(email || null);
    setLoaded(true);
    loadedRef.current = true;

    lastSyncedFingerprintRef.current = ownerSyncFingerprint(merged);
    pendingRepairRef.current = owner !== 'guest' && shouldRepairCloud;

    setTimeout(() => {
      hydrationReadyRef.current = owner !== 'guest';
    }, HYDRATION_SETTLE_MS);

    if (owner !== 'guest' && cloudLoadedRef.current && isLeaderboardConfigured()) {
      try {
        await pushLeaderboardSync(owner, email, merged.athleteProfile, merged.workouts, merged.weeklyGoal, merged.coogCheckInDays);
      } catch (error) {
        console.warn('[CoogFit] Leaderboard sync on sign-in failed:', error);
      }
    }
  }, []);

  const refreshAuthenticatedOwner = useCallback(async () => {
    try {
      const user = await getCurrentUser();
      const owner = user.userId || user.username;
      const email = user.signInDetails?.loginId || user.username;
      await loadStateForOwner(owner, email);
    } catch {
      await loadStateForOwner('guest', null);
    }
  }, [loadStateForOwner]);

  useEffect(() => {
    refreshAuthenticatedOwner();
    const cancel = Hub.listen('auth', ({ payload }) => {
      if (['signedIn', 'signedOut', 'autoSignIn'].includes(payload.event)) {
        refreshAuthenticatedOwner();
      }
    });
    return cancel;
  }, [refreshAuthenticatedOwner]);

  useEffect(() => { if (loaded) AsyncStorage.setItem(scopedKey(currentOwner, 'workouts'), JSON.stringify(workouts)); }, [workouts, loaded, currentOwner]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(scopedKey(currentOwner, 'favoriteWorkouts'), JSON.stringify(favoriteWorkouts)); }, [favoriteWorkouts, loaded, currentOwner]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(scopedKey(currentOwner, 'workoutSchedule'), JSON.stringify(schedule)); }, [schedule, loaded, currentOwner]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(scopedKey(currentOwner, 'weeklyGoal'), String(weeklyGoal)); }, [weeklyGoal, loaded, currentOwner]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(scopedKey(currentOwner, 'unit'), unit); }, [unit, loaded, currentOwner]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(scopedKey(currentOwner, 'themeMode'), themeMode); }, [themeMode, loaded, currentOwner]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(scopedKey(currentOwner, 'athleteProfile'), JSON.stringify(athleteProfile)); }, [athleteProfile, loaded, currentOwner]);
  useEffect(() => { if (loaded) profilePhoto ? AsyncStorage.setItem(scopedKey(currentOwner, 'profilePhoto'), profilePhoto) : AsyncStorage.removeItem(scopedKey(currentOwner, 'profilePhoto')); }, [profilePhoto, loaded, currentOwner]);
  useEffect(() => {
    if (!loaded || currentOwner === 'guest' || !profilePhoto) return;
    const displayName = athleteProfile.name.trim() || 'Coog Athlete';
    void syncFeedProfilePhoto({ userId: currentOwner, displayName, photoUri: profilePhoto })
      .then((avatarUrl) => {
        if (avatarUrl && avatarUrl !== profilePhoto) {
          setProfilePhoto(avatarUrl);
        }
      })
      .catch((err) => console.warn('[CoogFit] Feed profile sync:', err));
  }, [profilePhoto, loaded, currentOwner, athleteProfile.name]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(scopedKey(currentOwner, 'progressPhotos'), JSON.stringify(progressPhotos)); }, [progressPhotos, loaded, currentOwner]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(scopedKey(currentOwner, 'coogCheckInDays'), JSON.stringify(coogCheckInDays)); }, [coogCheckInDays, loaded, currentOwner]);

  const addWorkout = (workout: Workout) => setWorkouts((prev) => [...prev, workout]);
  const editWorkout = (index: number, workout: Workout) => setWorkouts((prev) => prev.map((item, i) => (i === index ? workout : item)));
  const deleteWorkout = (index: number) => setWorkouts((prev) => prev.filter((_, i) => i !== index));
  const isFavoriteWorkout = (workout: Workout) => favoriteWorkouts.some((item) => workoutKey(item) === workoutKey(workout));
  const toggleFavoriteWorkout = (workout: Workout) => setFavoriteWorkouts((prev) => isFavoriteWorkout(workout) ? prev.filter((item) => workoutKey(item) !== workoutKey(workout)) : [{ ...workout, date: new Date().toISOString() }, ...prev].slice(0, 12));
  const addScheduledWorkout = (workout: ScheduledWorkout) => setSchedule((prev) => [workout, ...prev]);
  const deleteScheduledWorkout = (id: string) => setSchedule((prev) => prev.filter((item) => item.id !== id));
  const addProgressPhoto = (photo: ProgressPhoto) =>
    setProgressPhotos((prev) => sortProgressPhotos([photo, ...prev.filter((item) => item.id !== photo.id)]));
  const deleteProgressPhoto = (id: string) => {
    setProgressPhotos((prev) => {
      const target = prev.find((photo) => photo.id === id);
      if (target?.uri) {
        deleteProgressPhotoFile(target.uri).catch(() => null);
      }
      if (target?.cloudKey && currentOwner !== 'guest' && isProgressPhotoCloudConfigured()) {
        deleteProgressPhotoCloud(currentOwner, id, target.cloudKey).catch((error) => {
          console.warn('[CoogFit] Progress photo cloud delete failed:', error);
        });
      }
      return prev.filter((photo) => photo.id !== id);
    });
  };
  const theme = palettes[themeMode];
  const badges = useMemo(() => buildBadges(workouts, weeklyGoal), [workouts, weeklyGoal]);

  const liveSnapshotRef = useRef(currentSnapshot);
  useEffect(() => {
    liveSnapshotRef.current = currentSnapshot;
  }, [currentSnapshot]);

  useEffect(() => () => {
    if (cloudRetryTimerRef.current) clearTimeout(cloudRetryTimerRef.current);
  }, []);

  /** Retry a failed cloud load and merge it with what is on this device. Returns null if it still fails. */
  const recoverCloudState = useCallback(async (): Promise<LocalOwnerSnapshot | null> => {
    let cloud: Record<string, unknown> | null;
    try {
      cloud = (await loadUserData(currentOwner)) as Record<string, unknown> | null;
    } catch (error) {
      console.log('Cloud load retry failed:', error);
      return null;
    }
    if (activeOwnerRef.current !== currentOwner) return null;

    const { shouldRepairCloud, ...merged } = mergeOwnerSnapshots(liveSnapshotRef.current(), cloud, null, defaultAthleteProfile);
    applyLoadedState(merged);
    cloudLoadedRef.current = true;
    pendingRepairRef.current = shouldRepairCloud;
    lastSyncedFingerprintRef.current = cloud ? ownerSyncFingerprint(cloudToLocalSnapshot(cloud, defaultAthleteProfile)) : null;
    return merged;
  }, [currentOwner]);

  const resolveSnapshotForSave = useCallback(async (): Promise<LocalOwnerSnapshot> => {
    const live = currentSnapshot();
    if (live.workouts.length > 0) return live;

    const local = await loadLocalSnapshot(currentOwner);
    const guest = await loadLocalSnapshot('guest');
    const merged = mergeOwnerSnapshots(local, null, guest, defaultAthleteProfile);

    if (merged.workouts.length === 0) return live;

    return {
      ...merged,
      weeklyGoal: live.weeklyGoal,
      unit: live.unit,
      themeMode: live.themeMode,
      athleteProfile: live.athleteProfile,
      profilePhoto: live.profilePhoto || merged.profilePhoto,
      progressPhotos: live.progressPhotos.length ? live.progressPhotos : merged.progressPhotos,
    };
  }, [currentSnapshot, currentOwner]);

  const runCloudSync = useCallback(
    async (options?: { force?: boolean; throwOnError?: boolean }) => {
      if (!loaded || currentOwner === 'guest' || !hydrationReadyRef.current) {
        if (options?.throwOnError) {
          throw new Error('Sign in and wait a moment for your data to load before syncing.');
        }
        return;
      }

      if (syncInFlightRef.current) return;

      let recovered: LocalOwnerSnapshot | null = null;
      if (!cloudLoadedRef.current) {
        syncInFlightRef.current = true;
        try {
          recovered = await recoverCloudState();
        } finally {
          syncInFlightRef.current = false;
        }

        if (!recovered) {
          if (activeOwnerRef.current !== currentOwner) return;
          const message = 'Could not load your saved data, so nothing was uploaded. New entries stay on this device while CoogFit keeps trying.';
          setCloudSyncStatus('error');
          setCloudSyncMessage(message);
          if (cloudRetryTimerRef.current) clearTimeout(cloudRetryTimerRef.current);
          cloudRetryTimerRef.current = setTimeout(() => setCloudRetryCount((count) => count + 1), CLOUD_LOAD_RETRY_MS);
          if (options?.throwOnError) throw new Error(message);
          return;
        }
        setCloudSyncStatus('idle');
        setCloudSyncMessage(null);
      }

      const snapshot = recovered ?? (await resolveSnapshotForSave());
      const fingerprint = ownerSyncFingerprint(snapshot);

      if (!options?.force && fingerprint === lastSyncedFingerprintRef.current) {
        return;
      }

      if (snapshot.workouts.length === 0 && snapshot.progressPhotos.length === 0) {
        console.warn('[CoogFit] Skipping cloud save — no workouts or progress photos on device');
        if (options?.throwOnError) {
          throw new Error('Log at least one workout on this device before syncing to the cloud.');
        }
        return;
      }

      syncInFlightRef.current = true;
      setCloudSyncStatus('syncing');
      setCloudSyncMessage(null);

      let saveError: string | null = null;
      let boardError: string | null = null;
      let syncedSnapshot = snapshot;

      try {
        if (isProgressPhotoCloudConfigured() && snapshot.progressPhotos.length > 0) {
          const backedUp = await backupProgressPhotosToCloud(currentOwner, snapshot.progressPhotos);
          if (backedUp !== snapshot.progressPhotos) {
            syncedSnapshot = { ...snapshot, progressPhotos: backedUp };
            setProgressPhotos(backedUp);
          }
        }

        await saveUserData(buildCloudSavePayload(currentOwner, currentEmail, syncedSnapshot));
        console.log('[CoogFit] Cloud save success for', currentOwner);
      } catch (error) {
        saveError = error instanceof Error ? error.message : 'Cloud save failed';
        console.warn('[CoogFit] Cloud save failed:', error);
      }

      try {
        await pushLeaderboardSync(
          currentOwner,
          currentEmail,
          syncedSnapshot.athleteProfile,
          syncedSnapshot.workouts,
          syncedSnapshot.weeklyGoal,
          syncedSnapshot.coogCheckInDays,
        );
      } catch (error) {
        boardError = error instanceof Error ? error.message : 'Leaderboard sync failed';
        console.warn('[CoogFit] Leaderboard sync failed:', error);
      }

      syncInFlightRef.current = false;

      if (saveError) {
        setCloudSyncStatus('error');
        setCloudSyncMessage(saveError);
        if (options?.throwOnError) throw new Error(saveError);
        return;
      }

      lastSyncedFingerprintRef.current = ownerSyncFingerprint(syncedSnapshot);
      pendingRepairRef.current = false;
      setCloudSyncStatus('saved');
      setCloudSyncMessage(
        boardError
          ? `Saved to cloud. Leaderboard: ${boardError}`
          : syncedSnapshot.workouts.length
            ? `Auto-saved (${syncedSnapshot.workouts.length} workouts)`
            : `Auto-saved (${syncedSnapshot.progressPhotos.length} progress photos)`,
      );
    },
    [loaded, currentOwner, currentEmail, resolveSnapshotForSave, recoverCloudState],
  );

  const syncToCloud = async () => runCloudSync({ force: true, throwOnError: true });

  useEffect(() => {
    if (!loaded || currentOwner === 'guest') return;

    if (autoSyncTimerRef.current) clearTimeout(autoSyncTimerRef.current);

    autoSyncTimerRef.current = setTimeout(() => {
      if (pendingRepairRef.current) {
        runCloudSync({ force: true }).catch(() => null);
        return;
      }
      runCloudSync().catch(() => null);
    }, AUTO_SYNC_DEBOUNCE_MS);

    return () => {
      if (autoSyncTimerRef.current) clearTimeout(autoSyncTimerRef.current);
    };
  }, [
    loaded,
    currentOwner,
    currentEmail,
    workouts,
    favoriteWorkouts,
    schedule,
    weeklyGoal,
    unit,
    themeMode,
    athleteProfile,
    profilePhoto,
    progressPhotos,
    coogCheckInDays,
    cloudRetryCount,
    runCloudSync,
  ]);

  return (
    <WorkoutContext.Provider value={{ workouts, addWorkout, editWorkout, deleteWorkout, favoriteWorkouts, toggleFavoriteWorkout, isFavoriteWorkout, schedule, addScheduledWorkout, deleteScheduledWorkout, weeklyGoal, setWeeklyGoal, unit, setUnit, themeMode, setThemeMode, theme, badges, athleteProfile, setAthleteProfile, profilePhoto, setProfilePhoto, progressPhotos, addProgressPhoto, deleteProgressPhoto, coogCheckInDays, recordCoogCheckIn, currentOwner, isSignedIn: currentOwner !== 'guest', cloudSyncStatus, cloudSyncMessage, syncToCloud, reconnectAccount: refreshAuthenticatedOwner }}>
      {children}
    </WorkoutContext.Provider>
  );
}

export function useWorkouts() {
  const context = useContext(WorkoutContext);
  if (!context) throw new Error('useWorkouts must be used inside WorkoutProvider');
  return context;
}
