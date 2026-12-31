import { Workout } from '@/context/WorkoutContext';
import { activeWeekDayIndexes, calculateStreak, weekIndex } from './leaderboard-score';

export type Badge = {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  unlocked: boolean;
  progress: number;
  boost: number;
  difficulty: 'Bronze' | 'Silver' | 'Gold' | 'Elite';
};

export const BADGE_POINTS_BY_DIFFICULTY: Record<Badge['difficulty'], number> = {
  Bronze: 25,
  Silver: 75,
  Gold: 150,
  Elite: 300,
};

export function badgePointsByDifficulty(difficulty: Badge['difficulty']) {
  return BADGE_POINTS_BY_DIFFICULTY[difficulty];
}

export function buildBadges(workouts: Workout[], weeklyGoal: number): Badge[] {
  const runWorkouts = workouts.filter((w) => w.type === 'run');
  const liftWorkouts = workouts.filter((w) => w.type === 'lift');
  const totalMiles = runWorkouts.reduce((sum, w) => sum + Number(w.distance || 0), 0);
  const longestRun = runWorkouts.reduce((max, w) => Math.max(max, Number(w.distance || 0)), 0);
  const totalRunMinutes = runWorkouts.reduce((sum, w) => sum + Number(w.time || 0), 0);
  const liftVolumeForWorkout = (w: Workout) => {
    if (w.liveSessionLifts?.length) {
      return w.liveSessionLifts.reduce(
        (sum, lift) => sum + Number(lift.weight || 0) * Number(lift.sets || 0) * Number(lift.reps || 0),
        0,
      );
    }
    return Number(w.weight || 0) * Number(w.sets || 0) * Number(w.reps || 0);
  };
  const maxWeightForWorkout = (w: Workout) => {
    if (w.liveSessionLifts?.length) {
      return w.liveSessionLifts.reduce((max, lift) => Math.max(max, Number(lift.weight || 0)), 0);
    }
    return Number(w.weight || 0);
  };
  const totalLiftVolume = liftWorkouts.reduce((sum, w) => sum + liftVolumeForWorkout(w), 0);
  const maxWeight = liftWorkouts.reduce((max, w) => Math.max(max, maxWeightForWorkout(w)), 0);
  const uniqueExercises = new Set(
    liftWorkouts.flatMap((w) => {
      if (w.liveSessionLifts?.length) {
        return w.liveSessionLifts.map((lift) => lift.exercise.trim().toLowerCase()).filter(Boolean);
      }
      const name = (w.exercise || '').trim().toLowerCase();
      return name ? [name] : [];
    }),
  ).size;
  const activeWeekDays = activeWeekDayIndexes(workouts).length;
  const streak = calculateStreak(workouts);
  const morningSessions = workouts.filter((w) => new Date(w.date).getHours() < 10).length;
  const nightSessions = workouts.filter((w) => new Date(w.date).getHours() >= 20).length;
  const weekendSessions = workouts.filter((w) => [0, 6].includes(new Date(w.date).getDay())).length;
  const scheduledDays = new Set(workouts.map((w) => weekIndex(w.date))).size;
  const bestPace = runWorkouts.reduce((best, w) => {
    const distance = Number(w.distance || 0);
    const mins = Number(w.time || 0);
    if (!distance || !mins) return best;
    const pace = mins / distance;
    return best === 0 ? pace : Math.min(best, pace);
  }, 0);
  const make = (
    id: string,
    title: string,
    subtitle: string,
    icon: string,
    current: number,
    target: number,
    difficulty: Badge['difficulty'],
  ): Badge => ({
    id,
    title,
    subtitle,
    icon,
    boost: badgePointsByDifficulty(difficulty),
    difficulty,
    unlocked: current >= target,
    progress: Math.max(0, Math.min(1, current / Math.max(0.01, target))),
  });

  return [
    make('first', 'First Rep', 'Log your first workout', 'sparkles', workouts.length, 1, 'Bronze'),
    make('five', 'Getting Warm', 'Complete 5 workouts', 'flame', workouts.length, 5, 'Bronze'),
    make('ten', 'Ten Deep', 'Complete 10 workouts', 'medal', workouts.length, 10, 'Silver'),
    make('twentyfive', 'Locked In', 'Complete 25 workouts', 'ribbon', workouts.length, 25, 'Gold'),
    make('fifty', 'Campus Legend', 'Complete 50 workouts', 'trophy', workouts.length, 50, 'Elite'),
    make('runner5', 'Road Starter', 'Run 5 total miles', 'run-fast', totalMiles, 5, 'Bronze'),
    make('runner10', 'Road Work', 'Run 10 total miles', 'run-fast', totalMiles, 10, 'Silver'),
    make('runner25', 'Distance Dealer', 'Run 25 total miles', 'map-marker-distance', totalMiles, 25, 'Gold'),
    make('runner50', 'Mileage Monster', 'Run 50 total miles', 'map-marker-distance', totalMiles, 50, 'Elite'),
    make('long3', 'Three Mile Club', 'Log a 3 mile run', 'map', longestRun, 3, 'Silver'),
    make('long5', 'Five Mile Finisher', 'Log a 5 mile run', 'map', longestRun, 5, 'Gold'),
    make('long10', 'Ten Mile Beast', 'Log a 10 mile run', 'map', longestRun, 10, 'Elite'),
    make('runTime60', 'Hour Runner', 'Log 60 run minutes', 'timer', totalRunMinutes, 60, 'Silver'),
    make('runTime180', 'Cardio Engine', 'Log 180 run minutes', 'timer', totalRunMinutes, 180, 'Gold'),
    make('pace10', 'Smooth Pace', 'Run under 10:00/mi pace', 'speedometer', bestPace ? 10 - bestPace : 0, bestPace ? 0.01 : 1, 'Gold'),
    make('weekly', 'Goal Crusher', 'Hit your weekly goal', 'trophy', activeWeekDays, weeklyGoal, 'Silver'),
    make('streak3', 'Hot Streak', 'Train 3 days in a row', 'fire', streak, 3, 'Silver'),
    make('streak7', 'Seven Strong', 'Train 7 days in a row', 'fire', streak, 7, 'Gold'),
    make('streak14', 'No Days Off', 'Train 14 days in a row', 'fire', streak, 14, 'Elite'),
    make('balanced', 'Balanced Athlete', 'Log 3 runs and 3 lifts', 'sync', Math.min(runWorkouts.length, liftWorkouts.length), 3, 'Gold'),
    make('lift5', 'Iron Starter', 'Complete 5 lift sessions', 'dumbbell', liftWorkouts.length, 5, 'Bronze'),
    make('lift15', 'Iron Mode', 'Complete 15 lift sessions', 'dumbbell', liftWorkouts.length, 15, 'Silver'),
    make('volume10k', 'Volume Builder', 'Reach 10k lift volume', 'barbell', totalLiftVolume, 10000, 'Silver'),
    make('volume50k', 'Volume King', 'Reach 50k lift volume', 'barbell', totalLiftVolume, 50000, 'Gold'),
    make('heavy185', 'Plate Club', 'Lift 185 lb or more', 'weight-lifter', maxWeight, 185, 'Silver'),
    make('heavy225', 'Two Plate Power', 'Lift 225 lb or more', 'weight-lifter', maxWeight, 225, 'Gold'),
    make('variety5', 'Exercise Explorer', 'Log 5 unique lifts', 'compass', uniqueExercises, 5, 'Silver'),
    make('morning5', 'Morning Grind', 'Complete 5 morning workouts', 'sunny', morningSessions, 5, 'Silver'),
    make('night5', 'Night Shift', 'Complete 5 night workouts', 'moon', nightSessions, 5, 'Silver'),
    make('weekend5', 'Weekend Warrior', 'Complete 5 weekend workouts', 'calendar', weekendSessions, 5, 'Silver'),
    make('fullWeek', 'Full Week Map', 'Train on every weekday slot', 'calendar-number', scheduledDays, 7, 'Gold'),
  ];
}
