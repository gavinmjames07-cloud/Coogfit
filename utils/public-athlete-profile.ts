import { Workout } from '@/context/WorkoutContext';
import { Badge, buildBadges } from './athlete-badges';
import { buildLeaderboardEntry, LeaderboardEntryPayload } from './leaderboard-score';

export type PublicBadgeRow = {
  id: string;
  title: string;
  icon: string;
  boost: number;
  difficulty: string;
};

export type PublicAchievementRow = {
  id: string;
  title: string;
  subtitle: string;
  date?: string;
};

export type PublicAthleteProfile = {
  userId: string;
  displayName: string;
  avatarUrl?: string | null;
  score: number;
  rank?: number;
  tag: string;
  metric: string;
  streak: number;
  runMiles: number;
  sessions: number;
  badgeBoost: number;
  unlockedBadges: PublicBadgeRow[];
  recentAchievements: PublicAchievementRow[];
  self?: boolean;
};

export function toPublicBadges(badges: Badge[]): PublicBadgeRow[] {
  return badges
    .filter((badge) => badge.unlocked)
    .sort((a, b) => b.boost - a.boost)
    .map((badge) => ({
      id: badge.id,
      title: badge.title,
      icon: badge.icon,
      boost: badge.boost,
      difficulty: badge.difficulty,
    }));
}

export function buildRecentAchievements(workouts: Workout[], badges: Badge[]): PublicAchievementRow[] {
  const achievements: PublicAchievementRow[] = [];

  for (const badge of badges.filter((item) => item.unlocked).sort((a, b) => b.boost - a.boost).slice(0, 3)) {
    achievements.push({
      id: `badge-${badge.id}`,
      title: badge.title,
      subtitle: `Badge earned • +${badge.boost} pts`,
    });
  }

  const recent = [...workouts]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 4);

  for (const workout of recent) {
    if (workout.type === 'run') {
      const miles = Number(workout.distance || 0);
      achievements.push({
        id: `workout-${workout.date}-${workout.type}`,
        title: miles > 0 ? `${miles.toFixed(1)} mi cardio` : 'Cardio session',
        subtitle: workout.time ? `${workout.time} min logged` : workout.cardioType || 'Campus cardio',
        date: workout.date,
      });
      continue;
    }

    const liftName =
      workout.liveSessionLifts?.[0]?.exercise ||
      workout.exercise ||
      'Lift session';
    achievements.push({
      id: `workout-${workout.date}-${workout.type}`,
      title: liftName,
      subtitle: workout.weight ? `${workout.weight} lb logged` : 'Strength session',
      date: workout.date,
    });
  }

  return achievements.slice(0, 6);
}

export function buildLeaderboardSyncPayload(input: {
  userId: string;
  displayName: string;
  workouts: Workout[];
  weeklyGoal: number;
  checkInDays?: string[];
}): LeaderboardEntryPayload {
  // Score / badgeBoost stay monthly via buildLeaderboardEntry.
  // Public badge collection stays all-time unlocked badges.
  const allTimeBadges = buildBadges(input.workouts, input.weeklyGoal);
  const entry = buildLeaderboardEntry({
    userId: input.userId,
    displayName: input.displayName,
    workouts: input.workouts,
    weeklyGoal: input.weeklyGoal,
    checkInDays: input.checkInDays,
  });

  return {
    ...entry,
    unlockedBadges: toPublicBadges(allTimeBadges),
    recentAchievements: buildRecentAchievements(input.workouts, allTimeBadges),
  };
}

export function leaderboardRowToPublicProfile(
  row: {
    userId: string;
    displayName: string;
    score: number;
    tag: string;
    metric: string;
    streak?: number;
    runMiles?: number;
    sessions?: number;
    badgeBoost?: number;
    avatarUrl?: string | null;
    rank?: number;
    unlockedBadges?: PublicBadgeRow[];
    recentAchievements?: PublicAchievementRow[];
    self?: boolean;
  },
): PublicAthleteProfile {
  const safeNumber = (value: unknown) => {
    const n = Number(value ?? 0);
    return Number.isFinite(n) ? n : 0;
  };

  return {
    userId: row.userId,
    displayName: row.displayName?.trim() || 'Coog Athlete',
    avatarUrl: row.avatarUrl ?? null,
    score: safeNumber(row.score),
    rank: row.rank,
    tag: row.tag || 'Campus Athlete',
    metric: row.metric || '',
    streak: safeNumber(row.streak),
    runMiles: safeNumber(row.runMiles),
    sessions: safeNumber(row.sessions),
    badgeBoost: safeNumber(row.badgeBoost),
    unlockedBadges: Array.isArray(row.unlockedBadges) ? row.unlockedBadges : [],
    recentAchievements: Array.isArray(row.recentAchievements) ? row.recentAchievements : [],
    self: row.self,
  };
}

export function buildSelfPublicProfile(input: {
  userId: string;
  displayName: string;
  avatarUrl?: string | null;
  score: number;
  rank?: number;
  tag: string;
  metric: string;
  streak: number;
  runMiles: number;
  sessions: number;
  badgeBoost: number;
  workouts: Workout[];
  weeklyGoal: number;
  checkInDays?: string[];
}): PublicAthleteProfile {
  const allTimeBadges = buildBadges(input.workouts, input.weeklyGoal);
  const safeNumber = (value: unknown) => {
    const n = Number(value ?? 0);
    return Number.isFinite(n) ? n : 0;
  };

  return {
    userId: input.userId,
    displayName: input.displayName?.trim() || 'Coog Athlete',
    avatarUrl: input.avatarUrl ?? null,
    score: safeNumber(input.score),
    rank: input.rank,
    tag: input.tag || 'Campus Athlete',
    metric: input.metric || '',
    streak: safeNumber(input.streak),
    runMiles: safeNumber(input.runMiles),
    sessions: safeNumber(input.sessions),
    // Monthly score breakdown value from the leaderboard row / live monthly scoring.
    badgeBoost: safeNumber(input.badgeBoost),
    unlockedBadges: toPublicBadges(allTimeBadges),
    recentAchievements: buildRecentAchievements(input.workouts, allTimeBadges),
    self: true,
  };
}
