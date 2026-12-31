import { Workout } from '@/context/WorkoutContext';

export type PrFilter = 'all' | 'lifts' | 'cardio' | 'volume' | 'sessions';

export type PrRecord = {
  id: string;
  filter: Exclude<PrFilter, 'all'>;
  title: string;
  value: string;
  detail: string;
  icon: string;
};

function parseNum(value?: string): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function parseMinutes(time?: string, durationSeconds?: number): number {
  if (durationSeconds && durationSeconds > 0) return durationSeconds / 60;
  if (!time) return 0;
  const raw = String(time).trim();
  if (raw.includes(':')) {
    const [mins, secs] = raw.split(':').map((part) => Number(part));
    return (Number.isFinite(mins) ? mins : 0) + (Number.isFinite(secs) ? secs : 0) / 60;
  }
  return parseNum(raw);
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function liftVolume(workout: Workout): number {
  return parseNum(workout.sets) * parseNum(workout.reps) * parseNum(workout.weight);
}

function liftReps(workout: Workout): number {
  return parseNum(workout.sets) * parseNum(workout.reps);
}

function weekKey(date: string) {
  const d = new Date(date);
  const start = new Date(d);
  start.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  start.setHours(0, 0, 0, 0);
  return start.toISOString().slice(0, 10);
}

function computeStreak(workouts: Workout[]): number {
  const days = [...new Set(workouts.map((w) => new Date(w.date).toDateString()))].sort(
    (a, b) => new Date(b).getTime() - new Date(a).getTime(),
  );
  if (days.length === 0) return 0;
  let streak = 1;
  for (let i = 1; i < days.length; i += 1) {
    const prev = new Date(days[i - 1]);
    const curr = new Date(days[i]);
    const diffDays = Math.round((prev.getTime() - curr.getTime()) / 86400000);
    if (diffDays === 1) streak += 1;
    else break;
  }
  return streak;
}

function bestBy<T>(items: T[], score: (item: T) => number): T | undefined {
  if (items.length === 0) return undefined;
  return items.reduce((best, item) => (score(item) > score(best) ? item : best));
}

function record(
  id: string,
  filter: PrRecord['filter'],
  title: string,
  value: string,
  detail: string,
  icon: string,
): PrRecord {
  return { id, filter, title, value, detail, icon };
}

/** One slug per exercise name (Pushups vs pushups → same key). */
function exerciseSlug(name: string) {
  return name.toLowerCase().trim().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') || 'lift';
}

export const PR_FILTERS: { id: PrFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'lifts', label: 'Lifts' },
  { id: 'cardio', label: 'Cardio' },
  { id: 'volume', label: 'Volume' },
  { id: 'sessions', label: 'Sessions' },
];

export function computePrRecords(workouts: Workout[]): PrRecord[] {
  if (workouts.length === 0) return [];

  const runs = workouts.filter((w) => w.type === 'run');
  const lifts = workouts.filter((w) => w.type === 'lift');
  const records: PrRecord[] = [];

  const bestLift = bestBy(lifts, (w) => parseNum(w.weight));
  if (bestLift) {
    records.push(
      record(
        'heaviest-lift',
        'lifts',
        'Heaviest lift',
        `${parseNum(bestLift.weight)} lb`,
        `${bestLift.exercise || 'Lift'} • ${formatDate(bestLift.date)}`,
        'barbell',
      ),
    );
  }

  const bestSets = bestBy(lifts, (w) => parseNum(w.sets));
  if (bestSets && parseNum(bestSets.sets) > 0) {
    records.push(
      record(
        'most-sets',
        'lifts',
        'Most sets (session)',
        `${parseNum(bestSets.sets)} sets`,
        `${bestSets.exercise || 'Lift'} • ${formatDate(bestSets.date)}`,
        'layers-outline',
      ),
    );
  }

  const bestRepsSingle = bestBy(lifts, (w) => parseNum(w.reps));
  if (bestRepsSingle && parseNum(bestRepsSingle.reps) > 0) {
    records.push(
      record(
        'most-reps-set',
        'lifts',
        'Most reps (single set)',
        `${parseNum(bestRepsSingle.reps)} reps`,
        `${bestRepsSingle.exercise || 'Lift'} @ ${parseNum(bestRepsSingle.weight)} lb`,
        'repeat',
      ),
    );
  }

  const exerciseMax = new Map<string, { title: string; workout: Workout }>();
  for (const workout of lifts) {
    const name = (workout.exercise || 'Lift').trim();
    const slug = exerciseSlug(name);
    const prev = exerciseMax.get(slug);
    if (!prev || parseNum(workout.weight) > parseNum(prev.workout.weight)) {
      exerciseMax.set(slug, { title: name, workout });
    }
  }
  for (const [slug, { title, workout }] of [...exerciseMax.entries()].sort((a, b) =>
    a[1].title.localeCompare(b[1].title),
  )) {
    records.push(
      record(
        `lift-${slug}`,
        'lifts',
        title,
        `${parseNum(workout.weight)} lb`,
        `${parseNum(workout.sets) || '—'}×${parseNum(workout.reps) || '—'} • ${formatDate(workout.date)}`,
        'dumbbell',
      ),
    );
  }

  const liveMax = new Map<string, { title: string; weight: number; workout: Workout }>();
  for (const workout of lifts) {
    for (const entry of workout.liveSessionLifts || []) {
      const name = (entry.exercise || 'Live lift').trim();
      const slug = exerciseSlug(name);
      const weight = parseNum(entry.weight);
      if (weight <= 0) continue;
      const prev = liveMax.get(slug);
      if (!prev || weight > prev.weight) {
        liveMax.set(slug, { title: name, weight, workout });
      }
    }
  }
  for (const [slug, peak] of liveMax.entries()) {
    records.push(
      record(
        `live-${slug}`,
        'lifts',
        `${peak.title} (live)`,
        `${peak.weight} lb`,
        `Live session • ${formatDate(peak.workout.date)}`,
        'flash',
      ),
    );
  }

  const bestRun = bestBy(runs, (w) => parseNum(w.distance));
  if (bestRun && parseNum(bestRun.distance) > 0) {
    records.push(
      record(
        'longest-cardio',
        'cardio',
        'Longest distance',
        `${parseNum(bestRun.distance).toFixed(2)} mi`,
        `${bestRun.cardioType || 'Cardio'} • ${formatDate(bestRun.date)}`,
        'map-marker-distance',
      ),
    );
  }

  const bestDuration = bestBy(runs, (w) => parseMinutes(w.time, w.durationSeconds));
  if (bestDuration && parseMinutes(bestDuration.time, bestDuration.durationSeconds) > 0) {
    const mins = Math.round(parseMinutes(bestDuration.time, bestDuration.durationSeconds));
    records.push(
      record(
        'longest-cardio-time',
        'cardio',
        'Longest cardio time',
        `${mins} min`,
        `${bestDuration.cardioType || 'Cardio'} • ${formatDate(bestDuration.date)}`,
        'timer-outline',
      ),
    );
  }

  const pacedRuns = runs.filter((w) => parseNum(w.distance) >= 0.25);
  const bestPace = pacedRuns.reduce<Workout | undefined>((best, workout) => {
    const dist = parseNum(workout.distance);
    const mins = parseMinutes(workout.time, workout.durationSeconds);
    if (dist <= 0 || mins <= 0) return best;
    const pace = mins / dist;
    if (!best) return workout;
    const bestDist = parseNum(best.distance);
    const bestMins = parseMinutes(best.time, best.durationSeconds);
    const bestVal = bestMins / bestDist;
    return pace < bestVal ? workout : best;
  }, undefined);
  if (bestPace) {
    const dist = parseNum(bestPace.distance);
    const pace = parseMinutes(bestPace.time, bestPace.durationSeconds) / dist;
    records.push(
      record(
        'fastest-pace',
        'cardio',
        'Fastest pace',
        `${pace.toFixed(2)} min/mi`,
        `${dist.toFixed(2)} mi • ${formatDate(bestPace.date)}`,
        'speedometer',
      ),
    );
  }

  const intervalRuns = runs.filter((w) => w.avgIntervalMs && w.avgIntervalMs > 0);
  const bestInterval = intervalRuns.reduce<Workout | undefined>(
    (best, workout) =>
      !best || (workout.avgIntervalMs || 0) < (best.avgIntervalMs || 0) ? workout : best,
    undefined,
  );
  if (bestInterval?.avgIntervalMs) {
    const secs = (bestInterval.avgIntervalMs / 1000).toFixed(1);
    records.push(
      record(
        'fastest-interval',
        'cardio',
        'Fastest avg interval',
        `${secs}s`,
        `${bestInterval.cardioType || 'Intervals'} • ${formatDate(bestInterval.date)}`,
        'sync',
      ),
    );
  }

  const cardioTypes = [...new Set(runs.map((w) => (w.cardioType || 'Cardio').trim()))];
  for (const type of cardioTypes) {
    const typed = runs.filter((w) => (w.cardioType || 'Cardio').trim() === type);
    const best = bestBy(typed, (w) => parseNum(w.distance));
    if (best && parseNum(best.distance) > 0) {
      records.push(
        record(
          `cardio-type-${type.toLowerCase().replace(/\s+/g, '-')}`,
          'cardio',
          `Best ${type}`,
          `${parseNum(best.distance).toFixed(2)} mi`,
          formatDate(best.date),
          'run-fast',
        ),
      );
    }
  }

  const bestVolume = bestBy(lifts, liftVolume);
  if (bestVolume && liftVolume(bestVolume) > 0) {
    records.push(
      record(
        'best-session-volume',
        'volume',
        'Best session volume',
        `${Math.round(liftVolume(bestVolume)).toLocaleString()} lb`,
        `${bestVolume.exercise || 'Lift'} • ${formatDate(bestVolume.date)}`,
        'analytics',
      ),
    );
  }

  const bestReps = bestBy(lifts, liftReps);
  if (bestReps && liftReps(bestReps) > 0) {
    records.push(
      record(
        'most-reps-session',
        'volume',
        'Most reps (session)',
        `${liftReps(bestReps)} reps`,
        `${bestReps.exercise || 'Lift'} • ${formatDate(bestReps.date)}`,
        'fitness',
      ),
    );
  }

  const bestLoad = bestBy(lifts, (w) => parseNum(w.sets) * parseNum(w.weight));
  if (bestLoad && parseNum(bestLoad.sets) * parseNum(bestLoad.weight) > 0) {
    records.push(
      record(
        'heaviest-total-load',
        'volume',
        'Heaviest total load',
        `${Math.round(parseNum(bestLoad.sets) * parseNum(bestLoad.weight))} lb`,
        `${bestLoad.exercise || 'Lift'} × ${parseNum(bestLoad.sets)} sets`,
        'weight-lifter',
      ),
    );
  }

  const totalVolume = lifts.reduce((sum, w) => sum + liftVolume(w), 0);
  if (totalVolume > 0) {
    records.push(
      record(
        'lifetime-volume',
        'volume',
        'Lifetime lift volume',
        `${Math.round(totalVolume).toLocaleString()} lb`,
        `Across ${lifts.length} logged lift sessions`,
        'trending-up',
      ),
    );
  }

  const totalMiles = runs.reduce((sum, w) => sum + parseNum(w.distance), 0);
  if (totalMiles > 0) {
    records.push(
      record(
        'lifetime-miles',
        'volume',
        'Lifetime cardio miles',
        `${totalMiles.toFixed(1)} mi`,
        `Across ${runs.length} logged cardio sessions`,
        'map-outline',
      ),
    );
  }

  const liveSessions = workouts.filter((w) => w.sessionDurationSeconds && w.sessionDurationSeconds > 0);
  const longestLive = bestBy(liveSessions, (w) => w.sessionDurationSeconds || 0);
  if (longestLive?.sessionDurationSeconds) {
    const mins = Math.round(longestLive.sessionDurationSeconds / 60);
    records.push(
      record(
        'longest-live-session',
        'sessions',
        'Longest live session',
        `${mins} min`,
        `${longestLive.type === 'run' ? 'Cardio' : longestLive.exercise || 'Lift'} • ${formatDate(longestLive.date)}`,
        'radio',
      ),
    );
  }

  const weekCounts: Record<string, number> = {};
  for (const workout of workouts) {
    const key = weekKey(workout.date);
    weekCounts[key] = (weekCounts[key] || 0) + 1;
  }
  const bestWeek = Object.entries(weekCounts).sort((a, b) => b[1] - a[1])[0];
  if (bestWeek && bestWeek[1] > 0) {
    records.push(
      record(
        'best-week',
        'sessions',
        'Most workouts (week)',
        `${bestWeek[1]} sessions`,
        `Week of ${formatDate(bestWeek[0])}`,
        'calendar-number',
      ),
    );
  }

  const streak = computeStreak(workouts);
  if (streak > 0) {
    records.push(
      record(
        'longest-streak',
        'sessions',
        'Current log streak',
        `${streak} day${streak === 1 ? '' : 's'}`,
        'Consecutive days with a logged workout',
        'flame',
      ),
    );
  }

  records.push(
    record(
      'total-sessions',
      'sessions',
      'Total logged sessions',
      `${workouts.length}`,
      `${lifts.length} lifts • ${runs.length} cardio`,
      'trophy',
    ),
  );

  const liveCount = workouts.filter((w) => w.liveSession || w.liveCardio).length;
  if (liveCount > 0) {
    records.push(
      record(
        'live-sessions',
        'sessions',
        'Live sessions logged',
        `${liveCount}`,
        'Workouts started in live mode',
        'flash',
      ),
    );
  }

  return records;
}

export function filterPrRecords(records: PrRecord[], filter: PrFilter): PrRecord[] {
  if (filter === 'all') return records;
  return records.filter((item) => item.filter === filter);
}
