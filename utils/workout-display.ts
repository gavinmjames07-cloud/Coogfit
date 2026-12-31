import type { Workout } from '@/context/WorkoutContext';

function formatStopwatch(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function joinParts(parts: Array<string | null | undefined>, separator = ' · ') {
  return parts.filter(Boolean).join(separator);
}

function summarizeNames(names: string[]) {
  const cleaned = names.map((name) => name.trim()).filter(Boolean);
  if (cleaned.length === 0) return '';
  if (cleaned.length === 1) return cleaned[0];
  if (cleaned.length === 2) return `${cleaned[0]} + ${cleaned[1]}`;
  return `${cleaned[0]} + ${cleaned.length - 1} more`;
}

export function workoutKindLabel(workout: Workout) {
  if (workout.type === 'run') return workout.liveCardio ? 'LIVE CARDIO' : 'CARDIO';
  return workout.liveSession ? 'LIVE LIFT' : 'LIFT';
}

export function workoutTitle(workout: Workout) {
  if (workout.type === 'run') {
    if (workout.liveCardio) {
      const segments = workout.liveCardioSegments;
      if (segments?.length) {
        const summary = summarizeNames(segments.map((segment) => segment.name));
        return summary ? `Live Cardio · ${summary}` : `Live Cardio · ${segments.length} blocks`;
      }
      return `Live Cardio · ${workout.cardioType || 'Session'}`;
    }
    return workout.cardioType || 'Cardio Session';
  }

  if (workout.liveSession && workout.liveSessionLifts?.length) {
    const summary = summarizeNames(workout.liveSessionLifts.map((lift) => lift.exercise));
    return summary ? `Live Lift · ${summary}` : `Live Lift · ${workout.liveSessionLifts.length} lifts`;
  }

  if (workout.liveSession) return 'Live Lift · Session';
  return workout.exercise?.trim() || 'Lift Session';
}

export function workoutSub(workout: Workout, unit = 'mi') {
  if (workout.type === 'run') {
    if (workout.liveCardio && workout.liveCardioSegments?.length) {
      const segments = workout.liveCardioSegments;
      const totalRounds = segments.reduce((sum, segment) => sum + Number(segment.rounds || 0), 0);
      const blockDetails = segments
        .slice(0, 2)
        .map((segment) => {
          const rounds = Number(segment.rounds || 0);
          return rounds > 0 ? `${segment.name} (${rounds}r)` : segment.name;
        })
        .join(' · ');
      const extraBlocks = segments.length > 2 ? ` · +${segments.length - 2} blocks` : '';
      const duration = workout.sessionDurationSeconds ? formatStopwatch(workout.sessionDurationSeconds) : '';
      return joinParts([
        blockDetails + extraBlocks,
        totalRounds > 0 ? `${totalRounds} total rounds` : null,
        duration,
      ]);
    }

    const intervalNote =
      workout.liveCardio && workout.intervalTimesMs?.length
        ? `${workout.intervalTimesMs.length} intervals`
        : null;
    return joinParts([
      workout.cardioType || 'Cardio',
      workout.distance ? `${workout.distance} ${unit}` : null,
      workout.time ? `${workout.time} min` : null,
      intervalNote,
    ]);
  }

  if (workout.liveSession && workout.liveSessionLifts?.length) {
    const lifts = workout.liveSessionLifts;
    const liftDetails = lifts
      .slice(0, 2)
      .map((lift) => {
        const weight = lift.weight ? ` @ ${lift.weight} lb` : '';
        return `${lift.exercise} ${lift.sets}x${lift.reps}${weight}`;
      })
      .join(' · ');
    const extraLifts = lifts.length > 2 ? ` · +${lifts.length - 2} lifts` : '';
    const totalSets = lifts.reduce((sum, lift) => sum + Number(lift.sets || 0), 0);
    const duration = workout.sessionDurationSeconds ? formatStopwatch(workout.sessionDurationSeconds) : '';
    return joinParts([
      liftDetails + extraLifts,
      totalSets > 0 ? `${totalSets} sets` : null,
      duration,
    ]);
  }

  const weight = workout.weight ? ` @ ${workout.weight} lb` : '';
  return `${workout.sets || 0}x${workout.reps || 0}${weight}`;
}

export function formatWorkoutDate(dateIso: string) {
  const d = new Date(dateIso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return `Today · ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) {
    return `Yesterday · ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
  }
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
