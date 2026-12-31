import { Badge, badgePointsByDifficulty, buildBadges } from './athlete-badges';
import { Workout } from '@/context/WorkoutContext';
import type { PublicAchievementRow, PublicBadgeRow } from './public-athlete-profile';

export type LeaderboardScoring = {
  runMiles: number;
  liftSessions: number;
  runSessions: number;
  streak: number;
  checkIns: number;
  sessions: number;
  badgeBoost: number;
  workoutPoints: number;
  streakPoints: number;
  checkInPoints: number;
  score: number;
};

/** CoogFit campus points — workouts weigh most, then streak, check-ins, badges. */
export const SCORE_POINTS = {
  workoutSession: 100,
  streakDay: 50,
  checkInDay: 35,
} as const;

export type LeaderboardEntryPayload = {
  userId: string;
  displayName: string;
  score: number;
  tag: string;
  metric: string;
  runMiles: number;
  streak: number;
  sessions: number;
  checkIns?: number;
  badgeBoost: number;
  boardKey?: string;
  unlockedBadges?: PublicBadgeRow[];
  recentAchievements?: PublicAchievementRow[];
};

/** Monthly campus board id, e.g. campus:2026-06 — resets on the 1st. */
export function currentLeaderboardBoardKey(reference = new Date()) {
  const year = reference.getFullYear();
  const month = String(reference.getMonth() + 1).padStart(2, '0');
  return `campus:${year}-${month}`;
}

export function currentLeaderboardMonthLabel(reference = new Date()) {
  return reference.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function filterCheckInDaysToMonth(checkInDays: string[], reference = new Date()) {
  const year = reference.getFullYear();
  const month = String(reference.getMonth() + 1).padStart(2, '0');
  const prefix = `${year}-${month}`;
  return [...new Set(checkInDays.filter((day) => typeof day === 'string' && day.startsWith(prefix)))];
}

export function monthlyLeaderboardScope(
  workouts: Workout[],
  checkInDays: string[],
  weeklyGoal: number,
  reference = new Date(),
) {
  const monthWorkouts = filterWorkoutsByPeriod(workouts, 'month', reference);
  return {
    reference,
    boardKey: currentLeaderboardBoardKey(reference),
    monthWorkouts,
    monthCheckIns: filterCheckInDaysToMonth(checkInDays, reference),
    monthBadges: buildBadges(monthWorkouts, weeklyGoal),
  };
}

/** Local calendar day (YYYY-MM-DD) — one workout day regardless of session count. */
export function localDayKey(date: string | Date) {
  if (typeof date === 'string') {
    const trimmed = date.trim();
    // Already a calendar day key — do not re-parse as UTC midnight.
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  }
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Monday = 0 … Sunday = 6 */
export function weekIndex(date: string | Date) {
  const day = new Date(date).getDay();
  return day === 0 ? 6 : day - 1;
}

export function startOfWeek(reference = new Date()) {
  const d = new Date(reference);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - weekIndex(d));
  return d;
}

export function isInWeek(date: string | Date, weekStart: Date) {
  const key = localDayKey(date);
  if (!key) return false;
  const start = new Date(weekStart);
  start.setHours(0, 0, 0, 0);
  const startKey = localDayKey(start);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const endKey = localDayKey(end);
  return key >= startKey && key <= endKey;
}

export type StatsPeriod = 'week' | 'month' | 'all';

export function startOfMonth(reference = new Date()) {
  const d = new Date(reference);
  d.setHours(0, 0, 0, 0);
  d.setDate(1);
  return d;
}

export function isInMonth(date: string | Date, monthStart: Date) {
  const key = localDayKey(date);
  if (!key) return false;
  const start = new Date(monthStart);
  start.setHours(0, 0, 0, 0);
  const startKey = localDayKey(start);
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);
  end.setDate(0);
  const endKey = localDayKey(end);
  return key >= startKey && key <= endKey;
}

export function workoutsInWeek(
  workouts: { date: string; type?: string }[],
  options?: { type?: 'lift' | 'run'; reference?: Date },
) {
  const weekStart = startOfWeek(options?.reference ?? new Date());
  return workouts.filter((w) => {
    if (!w.date || !isInWeek(w.date, weekStart)) return false;
    if (options?.type && w.type !== options.type) return false;
    return true;
  });
}

export function filterWorkoutsByPeriod(
  workouts: { date: string; type?: string }[],
  period: StatsPeriod,
  reference = new Date(),
) {
  if (period === 'all') return workouts;
  if (period === 'week') {
    const weekStart = startOfWeek(reference);
    return workouts.filter((w) => w.date && isInWeek(w.date, weekStart));
  }
  const monthStart = startOfMonth(reference);
  return workouts.filter((w) => w.date && isInMonth(w.date, monthStart));
}

/** Consecutive training days within the selected period (all-time uses full streak). */
export function calculateStreakForPeriod(
  workouts: { date: string }[],
  period: StatsPeriod,
  reference = new Date(),
) {
  if (period === 'all') return calculateStreak(workouts);

  const scoped = filterWorkoutsByPeriod(workouts, period, reference);
  const daySet = new Set(scoped.map((w) => localDayKey(w.date)).filter(Boolean));
  if (daySet.size === 0) return 0;

  const periodStart = period === 'week' ? startOfWeek(reference) : startOfMonth(reference);
  const periodStartKey = localDayKey(periodStart);

  const check = new Date(reference);
  check.setHours(12, 0, 0, 0);

  if (!daySet.has(localDayKey(check))) {
    check.setDate(check.getDate() - 1);
  }

  let streak = 0;
  while (daySet.has(localDayKey(check))) {
    if (localDayKey(check) < periodStartKey) break;
    streak += 1;
    check.setDate(check.getDate() - 1);
  }

  return streak;
}

/** Unique Mon–Sun day indexes with a workout in the given week. */
export function activeWeekDayIndexes(workouts: { date: string }[], reference = new Date()) {
  const weekStart = startOfWeek(reference);
  return [
    ...new Set(
      workouts
        .filter((w) => w.date && isInWeek(w.date, weekStart))
        .map((w) => weekIndex(w.date)),
    ),
  ].sort((a, b) => a - b);
}

/** Session counts for Mon–Sun within the given week (index 0 = Monday). */
export function weekdayWorkoutCounts(workouts: { date: string }[], reference = new Date()) {
  const weekStart = startOfWeek(reference);
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const workout of workouts) {
    if (!workout.date || !isInWeek(workout.date, weekStart)) continue;
    counts[weekIndex(workout.date)] += 1;
  }
  return counts;
}

/** Shared weekly goal progress used by Home and Stats. */
export function computeWeeklyGoalProgress(
  workouts: { date: string }[],
  weeklyGoal: number,
  reference = new Date(),
) {
  const activeWeekDays = activeWeekDayIndexes(workouts, reference);
  const goal = Math.max(1, Number(weeklyGoal) || 1);
  const goalPercent = Math.min(100, Math.round((activeWeekDays.length / goal) * 100));
  return { activeWeekDays, goalPercent, byDay: weekdayWorkoutCounts(workouts, reference) };
}

/** Consecutive training days ending today, or yesterday if today is not logged yet. */
export function calculateStreak(workouts: { date: string }[]) {
  const daySet = new Set(workouts.map((w) => localDayKey(w.date)).filter(Boolean));
  if (daySet.size === 0) return 0;

  let streak = 0;
  const check = new Date();
  check.setHours(12, 0, 0, 0);

  if (!daySet.has(localDayKey(check))) {
    check.setDate(check.getDate() - 1);
  }

  while (daySet.has(localDayKey(check))) {
    streak += 1;
    check.setDate(check.getDate() - 1);
  }

  return streak;
}

export function computeLeaderboardScore(
  workouts: Workout[],
  badges: Badge[],
  checkInDays: string[] = [],
  reference = new Date(),
): LeaderboardScoring {
  const liftWorkouts = workouts.filter((w) => w.type === 'lift');
  const runWorkouts = workouts.filter((w) => w.type === 'run');
  const liftSessions = liftWorkouts.length;
  const runSessions = runWorkouts.length;
  const runMiles = runWorkouts.reduce((sum, w) => sum + Number(w.distance || 0), 0);
  const streak = calculateStreakForPeriod(workouts, 'month', reference);
  const checkIns = new Set(checkInDays.filter(Boolean)).size;
  const sessions = workouts.length;
  const badgeBoost = badges
    .filter((badge) => badge.unlocked)
    .reduce((sum, badge) => sum + badgePointsByDifficulty(badge.difficulty), 0);
  const workoutPoints = (liftSessions + runSessions) * SCORE_POINTS.workoutSession;
  const streakPoints = streak * SCORE_POINTS.streakDay;
  const checkInPoints = checkIns * SCORE_POINTS.checkInDay;
  const score = workoutPoints + streakPoints + checkInPoints + badgeBoost;

  return {
    runMiles,
    liftSessions,
    runSessions,
    streak,
    checkIns,
    sessions,
    badgeBoost,
    workoutPoints,
    streakPoints,
    checkInPoints,
    score,
  };
}

export function leaderboardTag(
  streak: number,
  liftSessions: number,
  runSessions: number,
  score: number,
) {
  if (score >= 2500) return 'Campus Pro';
  if (streak >= 10) return 'Streak Hunter';
  if (liftSessions >= 15 && runSessions >= 15) return 'Balanced Athlete';
  if (runSessions >= 10) return 'Cardio Coog';
  if (liftSessions >= 10) return 'Iron Coog';
  return 'Campus Athlete';
}

export function buildLeaderboardEntry(input: {
  userId: string;
  displayName: string;
  workouts: Workout[];
  weeklyGoal: number;
  checkInDays?: string[];
  reference?: Date;
}): LeaderboardEntryPayload {
  const scope = monthlyLeaderboardScope(
    input.workouts,
    input.checkInDays ?? [],
    input.weeklyGoal,
    input.reference,
  );
  const scoring = computeLeaderboardScore(
    scope.monthWorkouts,
    scope.monthBadges,
    scope.monthCheckIns,
    scope.reference,
  );
  const metricParts = [
    liftSessionsLabel(scoring.liftSessions),
    runSessionsLabel(scoring.runSessions),
  ].filter(Boolean);
  return {
    userId: input.userId,
    displayName: input.displayName.trim() || 'Coog Athlete',
    score: scoring.score,
    tag: leaderboardTag(scoring.streak, scoring.liftSessions, scoring.runSessions, scoring.score),
    metric: metricParts.join(' • ') || 'No workouts this month',
    runMiles: scoring.runMiles,
    streak: scoring.streak,
    sessions: scoring.sessions,
    checkIns: scoring.checkIns,
    badgeBoost: scoring.badgeBoost,
    boardKey: scope.boardKey,
  };
}

function liftSessionsLabel(count: number) {
  return count > 0 ? `${count} lift${count === 1 ? '' : 's'}` : '';
}

function runSessionsLabel(count: number) {
  return count > 0 ? `${count} cardio` : '';
}
