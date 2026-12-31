import type { Workout } from '@/context/WorkoutContext';
import type { WorkoutSharePayload } from '@/components/share/workout-share-card';
import { workoutTitle } from '@/utils/workout-display';

function formatStopwatch(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatStopwatchMs(ms: number) {
  const safe = Math.max(0, Math.floor(ms));
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const centis = Math.floor((safe % 1000) / 10);
  return `${mins}:${secs.toString().padStart(2, '0')}.${centis.toString().padStart(2, '0')}`;
}

function durationToMinutes(value: string) {
  if (value.includes(':')) {
    const [mins, secs] = value.split(':').map((part) => Number(part));
    return (Number.isFinite(mins) ? mins : 0) + ((Number.isFinite(secs) ? secs : 0) / 60);
  }
  const direct = Number(value);
  return Number.isFinite(direct) ? direct : 0;
}

function paceLabel(pace: number) {
  if (pace <= 0) return '—';
  return `${Math.floor(pace)}:${Math.round((pace % 1) * 60).toString().padStart(2, '0')}`;
}

function formatShareDate(dateIso: string) {
  return new Date(dateIso).toLocaleString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function priorLiftWeights(others: Workout[], exercise: string) {
  const weights: number[] = [];
  for (const wk of others) {
    if (wk.type !== 'lift') continue;
    if (wk.exercise === exercise) weights.push(Number(wk.weight || 0));
    wk.liveSessionLifts?.forEach((lift) => {
      if (lift.exercise === exercise) weights.push(Number(lift.weight || 0));
    });
  }
  return weights;
}

type BuildShareOptions = {
  workout: Workout;
  allWorkouts: Workout[];
  unit?: string;
  athleteName?: string;
};

const MAX_BREAKDOWN_ROWS = 5;
const MAX_SPLIT_LINES = 4;
const MAX_PR_LINES = 3;

function trimSharePayload(payload: WorkoutSharePayload): WorkoutSharePayload {
  let breakdown = payload.breakdown;
  if (breakdown.length > MAX_BREAKDOWN_ROWS) {
    const hidden = breakdown.length - (MAX_BREAKDOWN_ROWS - 1);
    breakdown = [
      ...breakdown.slice(0, MAX_BREAKDOWN_ROWS - 1),
      { label: 'More', value: `+${hidden} more in CoogFit` },
    ];
  }

  let intervalLines = payload.intervalLines;
  if (intervalLines && intervalLines.length > MAX_SPLIT_LINES) {
    const hidden = intervalLines.length - (MAX_SPLIT_LINES - 1);
    intervalLines = [
      ...intervalLines.slice(0, MAX_SPLIT_LINES - 1),
      `+${hidden} more rounds`,
    ];
  }

  const prLines = payload.prLines?.slice(0, MAX_PR_LINES);

  return { ...payload, breakdown, intervalLines, prLines };
}

export function buildWorkoutSharePayload({
  workout,
  allWorkouts,
  unit = 'mi',
  athleteName,
}: BuildShareOptions): WorkoutSharePayload {
  const workoutIndex = allWorkouts.findIndex((item) => item.date === workout.date && item.type === workout.type);
  const others = workoutIndex >= 0 ? allWorkouts.filter((_, index) => index !== workoutIndex) : allWorkouts;
  const athlete = athleteName?.trim();
  const dateLabel = formatShareDate(workout.date);
  const prLines: string[] = [];
  const breakdown: WorkoutSharePayload['breakdown'] = [];
  const heroStats: WorkoutSharePayload['heroStats'] = [];

  if (workout.type === 'run') {
    const dist = Number(workout.distance || 0);
    const mins = durationToMinutes(workout.time || '0');
    const pace = dist > 0 ? mins / dist : 0;
    const prevRuns = others.filter((w) => w.type === 'run');
    const prevLongest = prevRuns.reduce((max, w) => Math.max(max, Number(w.distance || 0)), 0);
    const prevFastest = prevRuns.reduce((best, w) => {
      const d = Number(w.distance || 0);
      const t = durationToMinutes(w.time || '0');
      if (!d || !t) return best;
      const next = t / d;
      return best === 0 ? next : Math.min(best, next);
    }, 0);
    if (dist > prevLongest && dist > 0) prLines.push('New Distance PR');
    if (pace > 0 && (prevFastest === 0 || pace < prevFastest)) prLines.push('New Pace PR');

    const sessionLabel = workout.liveCardio ? 'LIVE CARDIO' : 'CARDIO';
    heroStats.push(
      { label: 'DISTANCE', value: dist.toFixed(2), unit },
      { label: 'TIME', value: workout.time || formatStopwatch(Math.round(mins * 60)) },
      { label: 'PACE', value: pace > 0 ? `${paceLabel(pace)}/${unit}` : '—' },
    );
    if (workout.sessionDurationSeconds) {
      heroStats.push({ label: 'SESSION', value: formatStopwatch(workout.sessionDurationSeconds) });
    } else if (workout.intervalTimesMs?.length) {
      heroStats.push({ label: 'ROUNDS', value: String(workout.intervalTimesMs.length) });
    } else {
      heroStats.push({ label: 'TYPE', value: (workout.cardioType || 'Cardio').split(' ')[0] });
    }

    breakdown.push(
      { label: 'Cardio type', value: workout.cardioType || 'Cardio session' },
      { label: 'Logged distance', value: `${dist.toFixed(2)} ${unit}` },
      { label: 'Elapsed time', value: workout.time || '—' },
      { label: 'Average pace', value: pace > 0 ? `${paceLabel(pace)} per ${unit}` : '—' },
    );
    if (workout.sessionDurationSeconds) {
      breakdown.push({ label: 'Session clock', value: formatStopwatch(workout.sessionDurationSeconds) });
    }

    if (workout.liveCardioSegments?.length) {
      workout.liveCardioSegments.forEach((seg, index) => {
        const effort = seg.workSeconds > 0
          ? `${formatStopwatch(seg.workSeconds)} work`
          : seg.distance?.trim()
            ? `${seg.distance} ${unit}`
            : 'Open effort';
        breakdown.push({
          label: `Block ${index + 1}`,
          value: `${seg.name} · ${seg.rounds} rounds · ${effort}`,
        });
      });
    }

    const intervalLines: string[] = [];
    if (workout.intervalTimesMs?.length) {
      const avg = workout.avgIntervalMs
        ?? Math.round(workout.intervalTimesMs.reduce((sum, value) => sum + value, 0) / workout.intervalTimesMs.length);
      workout.intervalTimesMs.slice(0, 6).forEach((ms, index) => {
        intervalLines.push(`Round ${index + 1}: ${formatStopwatchMs(ms)}`);
      });
      if (workout.intervalTimesMs.length > 6) {
        intervalLines.push(`+${workout.intervalTimesMs.length - 6} more rounds`);
      }
      breakdown.push({ label: 'Avg interval', value: formatStopwatchMs(avg) });
      breakdown.push({ label: 'Fastest', value: formatStopwatchMs(Math.min(...workout.intervalTimesMs)) });
      breakdown.push({ label: 'Slowest', value: formatStopwatchMs(Math.max(...workout.intervalTimesMs)) });
    }

    return trimSharePayload({
      kind: 'cardio',
      sessionLabel,
      headline: workoutTitle(workout),
      subline: workout.liveCardio ? 'Interval session saved to history' : 'Cardio session complete',
      dateLabel,
      athleteLabel: athlete ? `${athlete.toUpperCase()}'S SESSION` : undefined,
      heroStats,
      breakdown,
      intervalLines: intervalLines.length ? intervalLines : undefined,
      prLines: prLines.length ? prLines : undefined,
    });
  }

  if (workout.liveSession && workout.liveSessionLifts?.length) {
    const totalSets = workout.liveSessionLifts.reduce((sum, lift) => sum + Number(lift.sets || 0), 0);
    const topWeight = workout.liveSessionLifts.reduce((max, lift) => Math.max(max, Number(lift.weight || 0)), 0);

    heroStats.push(
      { label: 'EXERCISES', value: String(workout.liveSessionLifts.length) },
      { label: 'SETS', value: String(totalSets) },
      { label: 'TOP WEIGHT', value: topWeight > 0 ? `${topWeight} lb` : '—' },
    );
    if (workout.sessionDurationSeconds) {
      heroStats.push({ label: 'DURATION', value: formatStopwatch(workout.sessionDurationSeconds) });
    } else {
      heroStats.push({ label: 'MODE', value: 'LIVE' });
    }

    workout.liveSessionLifts.forEach((lift) => {
      const liftWeight = Number(lift.weight || 0);
      const prevBest = priorLiftWeights(others, lift.exercise).reduce((max, value) => Math.max(max, value), 0);
      const isPr = liftWeight > 0 && liftWeight > prevBest;
      if (isPr) prLines.push(`${lift.exercise} PR`);
      breakdown.push({
        label: lift.exercise,
        value: `${lift.sets}×${lift.reps}${lift.weight ? ` @ ${lift.weight} lb` : ''}`,
        highlight: isPr,
      });
    });

    if (workout.sessionDurationSeconds) {
      breakdown.push({ label: 'Session duration', value: formatStopwatch(workout.sessionDurationSeconds) });
    }
    breakdown.push({ label: 'Total working sets', value: String(totalSets) });

    return trimSharePayload({
      kind: 'lift',
      sessionLabel: 'LIVE LIFT',
      headline: workoutTitle(workout),
      subline: `${workout.liveSessionLifts.length} exercises · ${totalSets} working sets`,
      dateLabel,
      athleteLabel: athlete ? `${athlete.toUpperCase()}'S SESSION` : undefined,
      heroStats,
      breakdown,
      prLines: prLines.length ? [...new Set(prLines)] : undefined,
    });
  }

  const exerciseName = workout.exercise || 'Lift';
  const liftWeight = Number(workout.weight || 0);
  const prevExerciseBest = priorLiftWeights(others, exerciseName).reduce((max, value) => Math.max(max, value), 0);
  if (liftWeight > 0 && liftWeight > prevExerciseBest) prLines.push(`${exerciseName} PR`);

  heroStats.push(
    { label: 'SETS', value: String(workout.sets || 0) },
    { label: 'REPS', value: String(workout.reps || 0) },
    { label: 'WEIGHT', value: liftWeight > 0 ? `${liftWeight} lb` : '—' },
    { label: 'VOLUME', value: liftWeight > 0 ? `${Number(workout.sets || 0) * Number(workout.reps || 0) * liftWeight} lb` : '—' },
  );

  breakdown.push(
    { label: 'Exercise', value: exerciseName },
    { label: 'Prescription', value: `${workout.sets || 0} sets × ${workout.reps || 0} reps` },
    { label: 'Load', value: workout.weight ? `${workout.weight} lb` : 'Not logged' },
  );

  return trimSharePayload({
    kind: 'lift',
    sessionLabel: 'LIFT',
    headline: exerciseName,
    subline: `${workout.sets || 0}×${workout.reps || 0}${workout.weight ? ` @ ${workout.weight} lb` : ''}`,
    dateLabel,
    athleteLabel: athlete ? `${athlete.toUpperCase()}'S SESSION` : undefined,
    heroStats,
    breakdown,
    prLines: prLines.length ? prLines : undefined,
  });
}
