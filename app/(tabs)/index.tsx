import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { AppIcon } from '@/components/ui/app-icon';
import { confirmSignUp, getCurrentUser, signIn, signOut, signUp } from 'aws-amplify/auth';
import * as Print from 'expo-print';
import { router, useFocusEffect } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Modal, Platform, ScrollView, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { generateAIPlan } from '../../api';
import { PressableScale } from '../../components/ui/pressable-scale';
import { Atmosphere } from '../../components/ui/atmosphere';
import { CoogFitMark } from '@/components/brand/coogfit-mark';
import { CoogFitWordmark } from '@/components/brand/coogfit-wordmark';
import { fontSport, fontTitle, typeSize, typeLine } from '@/constants/typography';
import { useTabScreenPadding } from '@/hooks/use-tab-screen-padding';
import { useTabScrollToTop } from '@/hooks/use-tab-scroll-to-top';
import { RecentActivityCard } from '@/components/ui/recent-activity-card';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { ListMotionRow } from '@/components/ui/list-motion-row';
import { ProgressRing } from '@/components/ui/progress-ring';
import { SegmentControl } from '@/components/ui/segment-control';
import { StatTile } from '@/components/ui/stat-tile';
import { TabCrossfade } from '@/components/ui/tab-crossfade';
import { EmptyState } from '@/components/ui/empty-state';
import { StaggeredFadeIn } from '@/components/ui/staggered-fade-in';
import { impactHaptic, tapHaptic, warningHaptic } from '../../utils/haptics';
import { animateListInsert, animateListRemove } from '../../utils/layout-animation';
import {
  calculateStreak,
  calculateStreakForPeriod,
  computeWeeklyGoalProgress,
  filterWorkoutsByPeriod,
  startOfWeek,
  type StatsPeriod,
} from '../../utils/leaderboard-score';
import { AthleteProfile, ExperienceLevel, GoalType, ScheduledWorkout, useWorkouts, Workout } from '@/context/WorkoutContext';
import { workoutKindLabel, workoutSub, workoutTitle } from '@/utils/workout-display';
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const GOALS: GoalType[] = ['Fat Loss', 'Muscle Gain', 'Endurance', 'Athleticism', 'Hybrid'];
const LEVELS: ExperienceLevel[] = ['Beginner', 'Intermediate', 'Advanced'];
const MISSIONS = [
  'Earn the day.', 'Move with purpose.', 'Stack one win.', 'Train your mind too.', 'Show up strong.', 'Small work compounds.', 'Make future you proud.', 'Win the next rep.', 'Discipline beats mood.', 'Start before ready.', 'Outwork yesterday.', 'Keep your promise.', 'Chase clean effort.', 'Build quiet confidence.', 'Stay dangerous.', 'One session closer.', 'Pressure makes power.', 'Control the controllable.', 'Finish what you start.', 'Consistency creates results.', 'Lock in and go.', 'Make the standard higher.', 'No wasted reps.', 'Train like it matters.', 'Progress over perfection.', 'Get better on purpose.', 'Be hard to stop.', 'Respect the routine.', 'The work remembers.', 'Bring the energy.', 'Win your warmup.', 'Choose the hard thing.', 'Build momentum today.', 'Be proud after.', 'Attack the plan.', 'Turn effort into proof.', 'Your pace still counts.', 'Stay patient, stay hungry.', 'Do the next right thing.', 'Make it count.', 'Strong habits win.', 'Keep climbing.', 'Energy follows action.', 'Be consistent, not perfect.', 'One more good choice.', 'Train for tomorrow.', 'No shortcuts today.', 'Show up anyway.', 'Leave stronger.', 'Commit to the rep.'
];

function safeNum(value: string, fallback: number) { const n = Number(value); return Number.isFinite(n) && n > 0 ? n : fallback; }

function scheduledWorkoutFromFavorite(workout: Workout, day: string): ScheduledWorkout {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    day,
    title: workoutTitle(workout),
    type: workout.type,
    exercise: workout.exercise || '',
    sets: workout.sets || '',
    reps: workout.reps || '',
    weight: workout.weight || '',
    distance: workout.distance || '',
    time: workout.time || '',
    cardioType: workout.type === 'run' ? workout.cardioType : undefined,
  };
}
function roadmapStorageKey(userEmail: string | null) { return `coogfit:ai-roadmap:${(userEmail || 'local').toLowerCase()}`; }

function buildRoadmap(profile: AthleteProfile, stats: { miles: number; totalWorkouts: number; streak: number; liftDays: number }) {
  const days = Math.max(3, Math.min(6, safeNum(profile.weeklyAvailability, 4)));
  const goal = profile.goalType;
  const level = profile.experience;
  const runBias = goal === 'Endurance' ? 3 : goal === 'Fat Loss' || goal === 'Hybrid' ? 2 : 1;
  const liftBias = goal === 'Muscle Gain' ? 4 : goal === 'Athleticism' || goal === 'Hybrid' ? 3 : 2;
  const intensity = level === 'Beginner' ? 'controlled fundamentals' : level === 'Intermediate' ? 'progressive overload with conditioning' : 'high-output blocks with measured recovery';
  const cardio = runBias >= 3 ? '3 run days: one easy base run, one interval/speed session, and one longer endurance run.' : runBias === 2 ? '2 run days: one easy zone-2 run and one faster interval or tempo day.' : '1-2 short conditioning runs after lift days.';
  const strength = liftBias >= 4 ? '4 lift focuses: push, pull, legs, and hypertrophy accessory day.' : liftBias === 3 ? '3 lift focuses: upper strength, lower strength, and full-body power.' : '2 full-body lift days to maintain strength and protect joints.';
  return {
    title: `${profile.name || 'Athlete'} — 14 Day ${goal} Roadmap`,
    summary: `Current baseline: ${stats.totalWorkouts} logged workouts, ${stats.miles.toFixed(1)} miles, ${stats.liftDays} lift sessions, ${stats.streak}-day streak. Plan style: ${intensity}.`,
    weeks: [
      { title: 'Week 1 — Baseline & Rhythm', points: [`Train ${days} days and leave 1-2 reps in reserve.`, cardio, strength, 'Track every session so the app can compare your progress next week.'] },
      { title: 'Week 2 — Build Pressure', points: ['Add 5 lb to main lifts OR add 1-2 reps per set when form is clean.', 'Add 0.25-0.5 miles to one run or trim 15-30 seconds from a repeat.', 'Keep one recovery day fully low intensity.'] },
      { title: 'Week 3 — Performance Push', points: ['Make this the hardest week: one PR attempt, one strong run, one high-quality recovery session.', 'For fat loss: keep cardio steady and tighten snack/drink choices. For muscle: increase protein and sleep consistency.', 'Use the rest timer to keep lifts focused and repeatable.'] },
      { title: 'Week 4 — Test & Lock In', points: ['Retest one run metric and one lift metric.', 'Reduce volume slightly if soreness is high but keep intensity sharp.', 'Review badges, streaks, and schedule your next 14-day block.'] },
    ],
    milestones: ['7 days: consistent schedule set', '14 days: measurable stamina improvement', '14 days: new baseline and next roadmap'],
  };
}

function parseAiRoadmapDays(text: string) {
  const cleaned = text.replace(/\r/g, '').trim();
  if (!cleaned) return [];

  const lines = cleaned
    .split('\n')
    .map((line) => line.replace(/^#+\s*/, '').trim())
    .filter(Boolean);

  const days: { day: number; title: string; items: string[] }[] = [];
  let current: { day: number; title: string; items: string[] } | null = null;

  for (const rawLine of lines) {
    const line = rawLine.replace(/^[-•]\s*/, '').trim();
    const match = line.match(/^DAY\s*(\d{1,2})\s*(?:[—-]\s*)?(.*)$/i);

    if (match) {
      if (current) days.push(current);
      const day = Math.max(1, Math.min(14, Number(match[1])));
      const rest = (match[2] || '').trim();
      const [titlePart, ...detailParts] = rest.split(':');
      const title = (titlePart || `Day ${day}`).trim();
      const detail = detailParts.join(':').trim();
      current = { day, title: title || `Day ${day}`, items: [] };
      if (detail) {
        detail
          .split(';')
          .map((item) => item.trim())
          .filter(Boolean)
          .forEach((item) => current?.items.push(item));
      }
    } else if (current) {
      line
        .split(';')
        .map((item) => item.trim())
        .filter(Boolean)
        .forEach((item) => current?.items.push(item));
    }
  }

  if (current) days.push(current);

  const uniqueDays = new Map<number, { day: number; title: string; items: string[] }>();
  days.forEach((day) => {
    if (!uniqueDays.has(day.day)) uniqueDays.set(day.day, day);
  });

  return Array.from(uniqueDays.values()).sort((a, b) => a.day - b.day).slice(0, 14);
}

function AiRoadmapSections({ text, styles }: { text: string; styles: any }) {
  const days = parseAiRoadmapDays(text);
  const hasDays = days.length > 0;

  if (!hasDays) {
    return (
      <View style={styles.structuredPlanWrap}>
        <View style={styles.aiSectionCard}>
          <Text style={styles.aiSectionKicker}>Personalized Plan</Text>
          {text.split('\n').filter(Boolean).slice(0, 12).map((line, index) => (
            <View key={`${line}-${index}`} style={styles.aiDetailRow}>
              <View style={styles.aiDot} />
              <Text style={styles.aiDetailText}>{line.trim()}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.structuredPlanWrap}>
      {days.map((day) => (
        <View key={`day-${day.day}`} style={styles.aiSectionCard}>
          <View style={styles.aiDayHeaderRow}>
            <Text style={styles.aiDayBadge}>DAY {day.day}</Text>
            <Text style={styles.aiSectionKicker}>{day.title}</Text>
          </View>
          {day.items.length > 0 ? day.items.map((item, itemIndex) => (
            <View key={`${day.day}-${itemIndex}-${item}`} style={styles.aiDetailRow}>
              <View style={styles.aiDot} />
              <Text style={styles.aiDetailText}>{item}</Text>
            </View>
          )) : (
            <Text style={styles.aiDetailText}>Generate a new plan to fill this training day.</Text>
          )}
        </View>
      ))}
      {days.length < 14 && (
        <View style={styles.aiSectionCard}>
          <Text style={styles.aiSectionKicker}>Plan Note</Text>
          <Text style={styles.aiDetailText}>The AI returned {days.length} days. Tap GENERATE NEW PLAN for a fuller 14-day version.</Text>
        </View>
      )}
    </View>
  );
}

function hasUsableAiRoadmap(text: string) {
  return Boolean(text && text.trim().length > 80);
}

function normalizeAiRoadmap(text: string) {
  const cleaned = text.trim();
  if (!cleaned) return '';
  const hasWeekOne = /week\s*1/i.test(cleaned);
  const hasDayOne = /day\s*1/i.test(cleaned);
  if (hasWeekOne || hasDayOne) return cleaned;
  return `PROFILE-BASED ROADMAP\n${cleaned}`;
}

type HomeAiIcon = 'sparkles' | 'flash' | 'run-fast' | 'barbell';

type HomeAiRecommendation = {
  title: string;
  subtitle: string;
  icon: HomeAiIcon;
};

function buildFallbackHomeRecommendation(stats: {
  totalWorkouts: number;
  liftDays: number;
  miles: number;
}): HomeAiRecommendation {
  if (stats.totalWorkouts === 0) {
    return { title: 'Starter Strength', subtitle: 'Build your first live lift stack and complete 3 controlled movements today.', icon: 'sparkles' };
  }
  if (stats.liftDays < Math.max(1, Math.floor(stats.totalWorkouts / 2))) {
    return { title: 'Strength Balance', subtitle: 'Add a full-body lift today: squat pattern, push, pull, and core.', icon: 'barbell' };
  }
  if (stats.miles < 3) {
    return { title: 'Cardio Reset', subtitle: 'Try 15-20 minutes of easy cardio to build consistency without overtraining.', icon: 'run-fast' };
  }
  return { title: 'Performance Builder', subtitle: 'Pair explosive movement with controlled strength work based on your profile goals.', icon: 'sparkles' };
}

function parseHomeAiRecommendation(text: string, fallback: HomeAiRecommendation): HomeAiRecommendation {
  const titleMatch = text.match(/TITLE:\s*(.+)/i);
  const subtitleMatch = text.match(/SUBTITLE:\s*(.+)/i);
  const typeMatch = text.match(/TYPE:\s*(lift|cardio|mixed)/i);
  const title = titleMatch?.[1]?.trim() || fallback.title;
  const subtitle = subtitleMatch?.[1]?.trim() || fallback.subtitle;
  const type = typeMatch?.[1]?.toLowerCase();
  const icon: HomeAiIcon =
    type === 'cardio' ? 'run-fast' : type === 'lift' ? 'barbell' : type === 'mixed' ? 'sparkles' : fallback.icon;
  return { title, subtitle, icon };
}

function HomeRecommendationIcon({ icon, color }: { icon: HomeAiIcon; color: string }) {
  if (icon === 'barbell') return <AppIcon name="dumbbell" size={26} color={color} weight="semibold" />;
  if (icon === 'run-fast') return <AppIcon name="cardio" size={26} color={color} weight="semibold" />;
  return <AppIcon name={icon === 'sparkles' ? 'sparkles' : 'flash'} size={26} color={color} weight="semibold" />;
}

function heroCtaLabel(rec: HomeAiRecommendation) {
  if (rec.icon === 'run-fast') return 'LOG CARDIO';
  if (rec.icon === 'barbell') return 'START LIFT';
  return 'START WORKOUT';
}

export default function HomeScreen() {
  const { workouts, weeklyGoal, schedule, favoriteWorkouts, badges, theme, athleteProfile, setAthleteProfile } = useWorkouts();
  const styles = makeStyles(theme);
  const screenPadding = useTabScreenPadding();
  const [mission, setMission] = useState('Earn the day.');
  const [tab, setTab] = useState<'dashboard' | 'profile'>('dashboard');
  const [profileTab, setProfileTab] = useState<'profile' | 'schedule' | 'roadmap'>('profile');
  const [aiRoadmapText, setAiRoadmapText] = useState('');
  const [aiRoadmapLoading, setAiRoadmapLoading] = useState(false);
  const [aiRoadmapGeneratedAt, setAiRoadmapGeneratedAt] = useState('');
  const [roadmapStorageLoaded, setRoadmapStorageLoaded] = useState(false);
  const [profileEditedTick, setProfileEditedTick] = useState(0);
  const lastRoadmapSignature = useRef('');
  const autoRoadmapRequested = useRef(false);
  const [authMode, setAuthMode] = useState<'signup' | 'confirm' | 'signin'>('signup');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authCode, setAuthCode] = useState('');
  const [authUserEmail, setAuthUserEmail] = useState<string | null>(null);
  const [authPromptVisible, setAuthPromptVisible] = useState(false);
  const [homeAiRecommendation, setHomeAiRecommendation] = useState<HomeAiRecommendation>(() =>
    buildFallbackHomeRecommendation({ totalWorkouts: 0, liftDays: 0, miles: 0 }),
  );
  const [homeAiLoading, setHomeAiLoading] = useState(false);
  const [weekAnchor, setWeekAnchor] = useState(() => startOfWeek().getTime());
  const [statsPeriod, setStatsPeriod] = useState<StatsPeriod>('week');
  const homeAiFetchInFlight = useRef(false);
  const homeScrollRef = useRef<ScrollView>(null);
  useTabScrollToTop(homeScrollRef);
  const shouldScrollToScheduleBuilder = useRef(false);

  const openWeeklyScheduleBuilder = () => {
    tapHaptic();
    shouldScrollToScheduleBuilder.current = true;
    setTab('profile');
    setProfileTab('schedule');
  };

  const openWeeklyGoalSettings = () => {
    tapHaptic();
    router.push({ pathname: '/settings', params: { focus: 'weeklyGoal' } });
  };

  const openBadgesProgress = () => {
    tapHaptic();
    router.push({ pathname: '/explore', params: { tab: 'badges' } });
  };

  const handleScheduleBuilderLayout = (y: number) => {
    if (!shouldScrollToScheduleBuilder.current) return;
    shouldScrollToScheduleBuilder.current = false;
    requestAnimationFrame(() => {
      homeScrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });
    });
  };

  useEffect(() => {
    getCurrentUser()
      .then((user) => {
        setAuthUserEmail(user.signInDetails?.loginId || user.username);
        setAuthPromptVisible(false);
      })
      .catch(() => {
        setAuthUserEmail(null);
        setAuthPromptVisible(false);
      });
  }, []);

  useEffect(() => {
    let active = true;
    autoRoadmapRequested.current = false;
    setRoadmapStorageLoaded(false);
    AsyncStorage.getItem(roadmapStorageKey(authUserEmail))
      .then((saved) => {
        if (!active) return;
        if (saved) {
          const parsed = JSON.parse(saved);
          const savedText = parsed.text || '';
          if (savedText && hasUsableAiRoadmap(savedText)) {
            setAiRoadmapText(savedText);
            setAiRoadmapGeneratedAt(parsed.generatedAt || '');
            lastRoadmapSignature.current = parsed.signature || '';
          } else {
            setAiRoadmapText('');
            setAiRoadmapGeneratedAt('');
            lastRoadmapSignature.current = '';
            AsyncStorage.removeItem(roadmapStorageKey(authUserEmail)).catch(() => null);
          }
        } else {
          setAiRoadmapText('');
          setAiRoadmapGeneratedAt('');
          lastRoadmapSignature.current = '';
        }
      })
      .catch((error) => console.log('AI roadmap load error:', error))
      .finally(() => { if (active) setRoadmapStorageLoaded(true); });
    return () => { active = false; };
  }, [authUserEmail]);

  async function handleSignup() {
    const email = authEmail.trim().toLowerCase();
    if (!email || !authPassword) {
      Alert.alert('Missing info', 'Enter an email and password first.');
      return;
    }
    try {
      await signUp({
        username: email,
        password: authPassword,
        options: { userAttributes: { email } },
      });
      impactHaptic();
      Alert.alert('Check your email', 'We sent you a verification code. Enter it here to confirm your account.');
      setAuthMode('confirm');
    } catch (error: any) {
      console.log('Signup error:', error);
      Alert.alert('Signup failed', error?.message || String(error));
    }
  }

  async function handleConfirmSignup() {
    const email = authEmail.trim().toLowerCase();
    if (!email || !authCode.trim()) {
      Alert.alert('Missing code', 'Enter the verification code from your email.');
      return;
    }
    try {
      await confirmSignUp({ username: email, confirmationCode: authCode.trim() });
      impactHaptic();
      Alert.alert('Account confirmed', 'Now sign in with your email and password.');
      setAuthMode('signin');
      setAuthCode('');
    } catch (error: any) {
      console.log('Confirm signup error:', error);
      Alert.alert('Verification failed', error?.message || String(error));
    }
  }

  async function handleSignin() {
    const email = authEmail.trim().toLowerCase();
    if (!email || !authPassword) {
      Alert.alert('Missing info', 'Enter your email and password.');
      return;
    }
    try {
      const result = await signIn({
        username: email,
        password: authPassword,
        options: { authFlowType: 'USER_PASSWORD_AUTH' },
      });
      console.log('Signin success:', JSON.stringify(result, null, 2));
      impactHaptic();
      setAuthUserEmail(email);
      setAuthPromptVisible(false);
      Alert.alert('Signed in', 'Your CoogFit account is active.');
    } catch (error: any) {
      console.log('FULL SIGNIN ERROR:', error?.name, error?.message, JSON.stringify(error, null, 2));
      const message = error?.message || error?.name || String(error);
      Alert.alert('Signin failed', message.toLowerCase().includes('unknown') ? 'Cognito rejected the request. Check password and app client auth flows.' : message);
    }
  }

  async function handleSignout() {
    try {
      await signOut();
      tapHaptic();
      setAuthUserEmail(null);
      setAuthMode('signin');
      setAuthPromptVisible(false);
      Alert.alert('Signed out', 'You are signed out of CoogFit.');
    } catch (error: any) {
      console.log('Signout error:', error);
      Alert.alert('Signout failed', error?.message || String(error));
    }
  }
  useEffect(() => { setMission(MISSIONS[Math.floor(Math.random() * MISSIONS.length)]); }, []);

  const stats = useMemo(() => {
    const totalWorkouts = workouts.length;
    const miles = workouts.filter((w) => w.type === 'run').reduce((total, workout) => total + Number(workout.distance || 0), 0);
    const liftDays = workouts.filter((w) => w.type === 'lift').length;
    const weekly = computeWeeklyGoalProgress(workouts, weeklyGoal, new Date(weekAnchor));
    const streak = calculateStreak(workouts);
    return {
      totalWorkouts,
      miles,
      liftDays,
      activeWeekDays: weekly.activeWeekDays,
      streak,
      goalPercent: weekly.goalPercent,
    };
  }, [workouts, weeklyGoal, weekAnchor]);

  const periodStats = useMemo(() => {
    const reference = new Date(weekAnchor);
    const scoped = filterWorkoutsByPeriod(workouts, statsPeriod, reference);
    const miles = scoped
      .filter((w) => w.type === 'run')
      .reduce((total, workout) => total + Number(workout.distance || 0), 0);
    const lifts = scoped.filter((w) => w.type === 'lift').length;
    const streak = calculateStreakForPeriod(workouts, statsPeriod, reference);
    return { miles, lifts, streak };
  }, [workouts, statsPeriod, weekAnchor]);

  const roadmap = useMemo(() => buildRoadmap(athleteProfile, stats), [athleteProfile, stats]);
  const recentActivity = useMemo(() => [...workouts].slice(-5).reverse(), [workouts]);
  const weekTileIndex = 2 + (recentActivity.length === 0 ? 1 : recentActivity.length);
  const heroCta = heroCtaLabel(homeAiRecommendation);

  const statsRef = useRef(stats);
  const workoutsRef = useRef(workouts);
  const athleteProfileRef = useRef(athleteProfile);
  const weeklyGoalRef = useRef(weeklyGoal);
  const scheduleLengthRef = useRef(schedule.length);
  statsRef.current = stats;
  workoutsRef.current = workouts;
  athleteProfileRef.current = athleteProfile;
  weeklyGoalRef.current = weeklyGoal;
  scheduleLengthRef.current = schedule.length;

  const refreshHomeAiRecommendation = useCallback(async () => {
    if (homeAiFetchInFlight.current) return;
    homeAiFetchInFlight.current = true;
    setHomeAiLoading(true);
    const currentStats = statsRef.current;
    const currentWorkouts = workoutsRef.current;
    const profile = athleteProfileRef.current;
    const goal = weeklyGoalRef.current;
    const plannedCount = scheduleLengthRef.current;
    const fallback = buildFallbackHomeRecommendation(currentStats);
    const recentHistory = currentWorkouts.slice(-6).map((workout, index) => {
      if (workout.type === 'run') {
        return `${index + 1}. Cardio (${workout.cardioType || 'Session'}): ${workout.distance || 0} mi, ${workout.time || '—'}`;
      }
      if (workout.liveSession && workout.liveSessionLifts?.length) {
        return `${index + 1}. Live lift session: ${workout.liveSessionLifts.length} exercises`;
      }
      return `${index + 1}. Lift: ${workout.exercise || 'Lift'}, ${workout.sets || 0}x${workout.reps || 0}${workout.weight ? ` @ ${workout.weight} lb` : ''}`;
    }).join('\n') || 'No workouts logged yet.';

    const prompt = `You are CoogFit AI Coach. Give ONE fresh training recommendation for today based on this athlete.

Respond in EXACTLY this format (plain text, no markdown):
TITLE: short headline (max 6 words)
SUBTITLE: one specific actionable sentence for today (max 28 words)
TYPE: lift|cardio|mixed

Athlete profile:
- Goal: ${profile.goalType}
- Experience: ${profile.experience}
- Weekly availability: ${profile.weeklyAvailability || 'Not set'} days
- Training style: ${profile.trainingStyle || 'Not set'}
- Limitations: ${profile.limitations || 'None listed'}

App stats:
- Total workouts: ${currentStats.totalWorkouts}
- Lift sessions: ${currentStats.liftDays}
- Cardio miles: ${currentStats.miles.toFixed(1)}
- Weekly goal progress: ${currentStats.activeWeekDays.length}/${goal} days
- Current streak: ${currentStats.streak} days
- Scheduled sessions: ${plannedCount}

Recent history:
${recentHistory}

Make it different from a generic gym tip. Be specific to their goal and recent training balance.`;

    try {
      const raw = await generateAIPlan({ prompt });
      setHomeAiRecommendation(parseHomeAiRecommendation(String(raw), fallback));
    } catch (error) {
      console.log('Home AI recommendation error:', error);
      setHomeAiRecommendation(fallback);
    } finally {
      setHomeAiLoading(false);
      homeAiFetchInFlight.current = false;
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => refreshHomeAiRecommendation(), 350);
    return () => clearTimeout(timer);
  }, [refreshHomeAiRecommendation, authUserEmail]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        setWeekAnchor(startOfWeek().getTime());
        refreshHomeAiRecommendation();
      }
    });
    return () => subscription.remove();
  }, [refreshHomeAiRecommendation]);

  useFocusEffect(
    useCallback(() => {
      setWeekAnchor(startOfWeek().getTime());
    }, []),
  );

  const updateProfile = (key: keyof AthleteProfile, value: string) => {
    setAthleteProfile({ ...athleteProfile, [key]: value });
    setProfileEditedTick((tick) => tick + 1);
  };
  const exportRoadmap = async () => {
    impactHaptic();
    const fallbackText = `${roadmap.title}\n\n${roadmap.summary}\n\n${roadmap.weeks.map((w) => `${w.title}\n${w.points.map((p) => `• ${p}`).join('\n')}`).join('\n\n')}\n\nMilestones\n${roadmap.milestones.map((m) => `• ${m}`).join('\n')}`;
    const text = aiRoadmapText || fallbackText;
    const safeAiText = aiRoadmapText.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const html = `<html><body style="font-family: Arial; padding: 28px; color: #221A14;"><h1 style="color:#C8102E; text-transform:uppercase;">${roadmap.title}</h1><p><strong>${aiRoadmapText ? 'Personalized AI roadmap generated from athlete profile.' : roadmap.summary}</strong></p>${aiRoadmapText ? `<pre style="white-space:pre-wrap; font-family: Arial; line-height:1.45; font-size:14px;">${safeAiText}</pre>` : roadmap.weeks.map((w) => `<section style="margin-top:22px; padding:16px; border:1px solid #E4D1B9; border-radius:16px;"><h2>${w.title}</h2><ul>${w.points.map((p) => `<li>${p}</li>`).join('')}</ul></section>`).join('')}<h2>Milestones</h2>${aiRoadmapText ? '' : `<ul>${roadmap.milestones.map((m) => `<li>${m}</li>`).join('')}</ul>`}</body></html>`;
    try {
      const file = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', dialogTitle: 'Share your CoogFit roadmap' });
      else await Share.share({ title: roadmap.title, message: text });
    } catch {
      try { await Share.share({ title: roadmap.title, message: text }); }
      catch { Alert.alert('Roadmap ready', text); }
    }
  };

  const generatePersonalizedRoadmap = async (silent = false) => {
    if (!silent) impactHaptic();
    setAiRoadmapLoading(true);
    const recentWorkouts = workouts.slice(-8).map((workout) => workout.type === 'run'
      ? `${workout.cardioType || 'Cardio'} — ${workout.distance || 'no distance'} miles, ${workout.time || 'no time'} on ${new Date(workout.date).toLocaleDateString()}`
      : `${workout.exercise || 'Lift'} — ${workout.sets || '?'}x${workout.reps || '?'}${workout.weight ? ` @ ${workout.weight} lb` : ''} on ${new Date(workout.date).toLocaleDateString()}`
    ).join('\n');
    const weeklySchedule = schedule.length === 0
      ? 'No weekly schedule saved yet.'
      : schedule.map((item) => `${item.day}: ${item.title} (${item.type === 'run' ? item.cardioType || 'Cardio' : item.exercise || 'Lift'})`).join('\n');

    const prompt = `You are CoogFit AI Coach. Create a COMPLETE, concise 14-day roadmap based DIRECTLY on this user's profile and app data.

ABSOLUTE RULES:
- The user's Training Style is the main instruction. If it says plyometrics, the plan must be mostly plyometrics, jumping mechanics, bounds, sprint mechanics, landing mechanics, mobility, and recovery — NOT generic running/lifting.
- Do not default to running/lifting unless the profile asks for it or it directly supports the training style.
- Be specific: every training day must include exercises, sets, reps/time, rest time, and intensity cue.
- Keep every day concise so the full 14 days fits in one response.
- You MUST include Day 1 through Day 14. Do not stop early. Do not say repeat. Each day must include exact exercises, sets/reps or timed work, rest times, and intensity cues.

FORMAT EXACTLY LIKE THIS AND NOTHING ELSE BEFORE IT:
DAY 1 — [Workout Type]: Exercise 1 — sets/reps/time, rest, intensity; Exercise 2 — sets/reps/time, rest, intensity; Coaching cue.
DAY 2 — [Workout Type]: exact concise plan.
DAY 3 — [Workout Type]: exact concise plan.
DAY 4 — [Workout Type]: exact concise plan.
DAY 5 — [Workout Type]: exact concise plan.
DAY 6 — [Workout Type]: exact concise plan.
DAY 7 — Recovery: exact mobility/recovery/sleep target.
DAY 8 — [Workout Type]: exact progression from week 1.
DAY 9 — [Workout Type]: exact progression from week 1.
DAY 10 — [Workout Type]: exact progression from week 1.
DAY 11 — [Workout Type]: exact progression from week 1.
DAY 12 — [Workout Type]: exact progression from week 1.
DAY 13 — [Workout Type]: exact progression from week 1.
DAY 14 — Test/Check-in: exact benchmark, recovery guidance, and next-step recommendation.

Do not include PROFILE READ, MAIN STRATEGY, RECOVERY RULES, markdown tables, or extra sections. Only return Day 1 through Day 14.

ATHLETE PROFILE
Name: ${athleteProfile.name || 'Not entered'}
Age: ${athleteProfile.age || 'Not entered'}
Height: ${athleteProfile.height || 'Not entered'}
Current Weight: ${athleteProfile.weight || 'Not entered'}
Goal Weight: ${athleteProfile.goalWeight || 'Not entered'}
Main Goal: ${athleteProfile.goalType}
Experience: ${athleteProfile.experience}
Weekly Availability: ${athleteProfile.weeklyAvailability || 'Not entered'} days/week
Target Date: ${athleteProfile.targetDate || 'Not entered'}
Training Style: ${athleteProfile.trainingStyle || 'Not entered'}
Limitations/Injuries: ${athleteProfile.limitations || 'None entered'}

CURRENT APP STATS
Total Workouts: ${stats.totalWorkouts}
Cardio Miles: ${stats.miles.toFixed(1)}
Lift Days: ${stats.liftDays}
Current Streak: ${stats.streak}
Weekly Goal Completion: ${stats.goalPercent}%

SAVED WEEKLY SCHEDULE
${weeklySchedule}

RECENT WORKOUTS
${recentWorkouts || 'No recent workouts logged.'}`;

    const signature = JSON.stringify({
      athleteProfile,
      scheduleCount: schedule.length,
      workoutCount: workouts.length,
      totalWorkouts: stats.totalWorkouts,
      miles: stats.miles,
      liftDays: stats.liftDays,
      generatedFor: authUserEmail || 'local',
    });

    try {
      const rawResult = await generateAIPlan({ prompt });
      const result = normalizeAiRoadmap(rawResult);
      if (!hasUsableAiRoadmap(result)) {
        throw new Error('The AI did not return enough roadmap detail. Try GENERATE NEW PLAN again.');
      }
      const generatedAt = new Date().toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
      setAiRoadmapText(result);
      setAiRoadmapGeneratedAt(generatedAt);
      lastRoadmapSignature.current = signature;
      await AsyncStorage.setItem(roadmapStorageKey(authUserEmail), JSON.stringify({ text: result, generatedAt, signature }));
    } catch (error: any) {
      console.log('AI roadmap error:', error);
      if (!silent) Alert.alert('AI roadmap failed', error?.message || String(error));
    } finally {
      setAiRoadmapLoading(false);
    }
  };


  useEffect(() => {
    if (!roadmapStorageLoaded || aiRoadmapLoading || aiRoadmapText || autoRoadmapRequested.current) return;

    const hasUsefulProfileInput = Boolean(
      athleteProfile.goalType ||
      athleteProfile.experience ||
      athleteProfile.weeklyAvailability.trim() ||
      athleteProfile.trainingStyle.trim() ||
      athleteProfile.limitations.trim() ||
      athleteProfile.age.trim() ||
      athleteProfile.height.trim() ||
      athleteProfile.weight.trim() ||
      athleteProfile.goalWeight.trim() ||
      athleteProfile.targetDate.trim()
    );
    if (!hasUsefulProfileInput) return;

    autoRoadmapRequested.current = true;
    const timer = setTimeout(() => {
      generatePersonalizedRoadmap(true);
    }, 700);

    return () => clearTimeout(timer);
  }, [roadmapStorageLoaded, aiRoadmapText, aiRoadmapLoading, authUserEmail]);


  return (
    <>
      <Modal visible={authPromptVisible && !authUserEmail} transparent animationType="fade" onRequestClose={() => setAuthPromptVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.accountModal}>
            <View style={styles.modalIcon}><CoogFitMark size={34} /></View>
            <Text style={styles.modalKicker}>COOGFIT ACCOUNT</Text>
            <Text style={styles.modalTitle}>{authMode === 'signup' ? 'Create your CoogFit account' : authMode === 'confirm' ? 'Verify your email' : 'Sign in to CoogFit'}</Text>
            <Text style={styles.modalSub}>Save your training, AI coaching, photos, and progress to your account.</Text>
            <TextInput style={styles.authInput} placeholder="Email" placeholderTextColor={theme.muted} value={authEmail} onChangeText={setAuthEmail} autoCapitalize="none" keyboardType="email-address" />
            {authMode !== 'confirm' && <TextInput style={styles.authInput} placeholder="Password" placeholderTextColor={theme.muted} value={authPassword} onChangeText={setAuthPassword} secureTextEntry />}
            {authMode === 'confirm' && <TextInput style={styles.authInput} placeholder="Verification code" placeholderTextColor={theme.muted} value={authCode} onChangeText={setAuthCode} keyboardType="number-pad" />}
            <PressableScale
              style={styles.primaryButtonFull}
              contentStyle={styles.primaryButtonContent}
              onPress={authMode === 'signup' ? handleSignup : authMode === 'confirm' ? handleConfirmSignup : handleSignin}
            >
              <Ionicons name={authMode === 'confirm' ? 'checkmark-circle' : 'person-add'} size={18} color="white" />
              <Text style={styles.primaryButtonText}>{authMode === 'signup' ? 'CREATE ACCOUNT' : authMode === 'confirm' ? 'VERIFY CODE' : 'SIGN IN'}</Text>
            </PressableScale>
            <View style={styles.authSwitchRow}>
              <TouchableOpacity onPress={() => { tapHaptic(); setAuthMode(authMode === 'signin' ? 'signup' : 'signin'); }}><Text style={styles.authSwitch}>{authMode === 'signin' ? 'Create account' : 'Sign in instead'}</Text></TouchableOpacity>
              {authMode !== 'confirm' && <TouchableOpacity onPress={() => { tapHaptic(); setAuthMode('confirm'); }}><Text style={styles.authSwitch}>Enter code</Text></TouchableOpacity>}
            </View>
            <TouchableOpacity style={styles.notNowButton} onPress={() => { tapHaptic(); setAuthPromptVisible(false); }}>
              <Text style={styles.notNowText}>NOT RIGHT NOW</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <View style={styles.screen}>
      <Atmosphere variant={theme.mode === 'dark' ? 'dark' : 'light'} />
      <ScrollView
        ref={homeScrollRef}
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingTop: screenPadding.top, paddingBottom: screenPadding.bottom }]}
        showsVerticalScrollIndicator={false}
      >
      <View>
        <StaggeredFadeIn index={0} resetKey={tab}>
          <View style={styles.brandHero}>
            <CoogFitWordmark />
          </View>
        </StaggeredFadeIn>
        <SegmentControl
          style={styles.homeSegment}
          theme={theme}
          value={tab}
          onChange={setTab}
          options={[
            { id: 'dashboard', label: 'DASHBOARD' },
            { id: 'profile', label: 'ATHLETE PROFILE' },
          ]}
        />
        <TabCrossfade activeKey={tab}>
        {tab === 'dashboard' ? <>
          <StaggeredFadeIn index={0} resetKey="dashboard">
          <View style={styles.heroCard}>
            <View style={styles.heroGlow} />
            <Text style={styles.heroLabel}>TODAY&apos;S MISSION</Text>
            <Text style={styles.heroTitle}>{mission}</Text>
            <Text style={styles.heroSubtitle}>
              {stats.streak > 0 ? `${stats.streak}-day streak active. Keep it alive.` : 'Start a streak with one workout today.'}
            </Text>
            <View style={styles.heroActions}>
              <PressableScale style={styles.heroPrimaryButton} onPress={() => { impactHaptic(); router.push('/workout'); }}>
                <View style={styles.heroPrimaryButtonInner}>
                  <Text style={styles.heroPrimaryButtonText}>{heroCta}</Text>
                </View>
              </PressableScale>
              <PressableScale
                style={styles.heroProfileButton}
                contentStyle={styles.heroProfileButtonContent}
                onPress={() => { tapHaptic(); setTab('profile'); }}
              >
                <Ionicons name="person" size={22} color={theme.mode === 'dark' ? theme.text : 'white'} />
              </PressableScale>
            </View>
          </View>
          </StaggeredFadeIn>
          <View style={styles.recentSection}>
            <StaggeredFadeIn index={1} resetKey="dashboard">
              <View style={styles.cardHeader}>
                <Text style={styles.sectionTitle}>RECENT ACTIVITY</Text>
                <TouchableOpacity onPress={() => { tapHaptic(); router.push('/workout'); }}>
                  <Text style={styles.goalText}>SEE ALL</Text>
                </TouchableOpacity>
              </View>
            </StaggeredFadeIn>
            {recentActivity.length === 0 ? (
              <StaggeredFadeIn index={2} resetKey="dashboard">
                <EmptyState
                  icon="dumbbell"
                  title="No Sessions Yet"
                  subtitle="Log your first workout to build your activity feed."
                  theme={theme}
                  actionLabel="START WORKOUT"
                  onAction={() => { impactHaptic(); router.push('/workout'); }}
                />
              </StaggeredFadeIn>
            ) : (
              recentActivity.map((workout, activityIndex) => (
                <StaggeredFadeIn
                  key={`${workout.date}-${workout.type}-${workout.exercise || workout.cardioType || 'session'}`}
                  index={2 + activityIndex}
                  resetKey="dashboard"
                >
                  <RecentActivityCard
                    workout={workout}
                    theme={theme}
                    onPress={() => router.push('/workout')}
                  />
                </StaggeredFadeIn>
              ))
            )}
          </View>
          <StaggeredFadeIn index={weekTileIndex} resetKey="dashboard">
          <PressableScale style={styles.weekCard} onPress={openWeeklyGoalSettings}>
            <View style={styles.weekCardTop}>
              <View style={styles.weekCardCopy}>
                <Text style={styles.sectionTitle}>THIS WEEK</Text>
                <AnimatedNumber value={stats.goalPercent} suffix="%" style={styles.weekGoalValue} />
                <Text style={styles.weekGoalSub}>{stats.activeWeekDays.length}/{weeklyGoal} workout days</Text>
              </View>
              <ProgressRing
                progress={stats.goalPercent / 100}
                color={theme.red}
                trackColor={theme.field}
                size={78}
                stroke={6}
              >
                <AppIcon
                  name={stats.goalPercent >= 100 ? 'trophy' : 'pulse'}
                  size={24}
                  color={theme.red}
                  weight="semibold"
                />
              </ProgressRing>
            </View>
            <View style={styles.daysRow}>
              {DAYS.map((day, index) => {
                const isActive = stats.activeWeekDays.includes(index);
                return (
                  <View key={`${day}-${index}`} style={styles.dayItem}>
                    <View style={[styles.dayCircle, isActive && styles.activeDay]}>
                      {isActive && <Ionicons name="checkmark" size={18} color="white" />}
                    </View>
                    <Text style={[styles.dayText, isActive && styles.dayTextActive]}>{day}</Text>
                  </View>
                );
              })}
            </View>
          </PressableScale>
          </StaggeredFadeIn>
          <StaggeredFadeIn index={weekTileIndex + 1} resetKey="dashboard">
          <SegmentControl
            style={styles.statsPeriodWrap}
            theme={theme}
            value={statsPeriod}
            onChange={setStatsPeriod}
            options={[
              { id: 'week', label: 'This Week' },
              { id: 'month', label: 'This Month' },
              { id: 'all', label: 'All Time' },
            ]}
          />
          </StaggeredFadeIn>
          <View style={styles.statsRow}>
            <StatTile icon="flame" value={periodStats.streak} label="Streak" theme={theme} index={weekTileIndex + 2} resetKey="dashboard" />
            <StatTile icon="distance" value={periodStats.miles.toFixed(1)} label="Miles" theme={theme} index={weekTileIndex + 3} resetKey="dashboard" />
            <StatTile icon="dumbbell" value={periodStats.lifts} label="Lift" theme={theme} index={weekTileIndex + 4} resetKey="dashboard" />
          </View>
          <StaggeredFadeIn index={weekTileIndex + 5} resetKey="dashboard">
          <View style={styles.sessionCard}>
            <View style={styles.sessionIcon}>
              <HomeRecommendationIcon icon={homeAiRecommendation.icon} color={theme.red} />
            </View>
            <View style={styles.sessionText}>
              <Text style={styles.sectionTitle}>AI RECOMMENDATION</Text>
              <Text style={styles.sessionTitle}>{homeAiLoading ? 'Refreshing…' : homeAiRecommendation.title}</Text>
              <Text style={styles.sessionSubtitle}>
                {homeAiLoading ? 'Building a fresh suggestion for today…' : homeAiRecommendation.subtitle}
              </Text>
            </View>
          </View>
          </StaggeredFadeIn>
          <StaggeredFadeIn index={weekTileIndex + 6} resetKey="dashboard">
          <PressableScale style={styles.badgesPreview} onPress={openBadgesProgress}>
            <View style={styles.cardHeader}>
              <Text style={styles.sectionTitle}>BADGES</Text>
              <View style={styles.weekCardHeaderRight}>
                <View style={styles.badgeCountRow}>
                  <AnimatedNumber value={badges.filter((badge) => badge.unlocked).length} style={styles.goalText} />
                  <Text style={styles.goalText}>/{badges.length}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={theme.muted} />
              </View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.badgeScroller} nestedScrollEnabled>
              {badges.map((badge) => (
                <View key={badge.id} style={[styles.miniBadge, !badge.unlocked && styles.lockedBadge]}>
                  <AppIcon name={badge.unlocked ? 'trophy' : 'lock'} size={18} color={theme.red} weight="semibold" />
                  <Text style={styles.miniBadgeText}>{badge.title}</Text>
                  <Text style={styles.boostText}>+{badge.boost}</Text>
                </View>
              ))}
            </ScrollView>
          </PressableScale>
          </StaggeredFadeIn>
          <View style={styles.quickGrid}>
            <StaggeredFadeIn index={weekTileIndex + 7} resetKey="dashboard" style={styles.quickGridTile}>
              <TouchableOpacity style={styles.quickCard} onPress={() => { tapHaptic(); router.push('/workout'); }}>
                <AppIcon name="star" size={24} color={theme.red} weight="semibold" />
                <Text style={styles.quickTitle}>{favoriteWorkouts.length} FAVORITES</Text>
                <Text style={styles.quickSub}>Start With What You Know</Text>
              </TouchableOpacity>
            </StaggeredFadeIn>
            <StaggeredFadeIn index={weekTileIndex + 8} resetKey="dashboard" style={styles.quickGridTile}>
              <TouchableOpacity style={styles.quickCard} onPress={openWeeklyScheduleBuilder}>
                <AppIcon name="calendar" size={24} color={theme.red} weight="semibold" />
                <Text style={styles.quickTitle}>{schedule.length} PLANNED</Text>
                <Text style={styles.quickSub}>Weekly Schedule</Text>
              </TouchableOpacity>
            </StaggeredFadeIn>
          </View>
        </> : (
          <AthleteProfilePanel
            profile={athleteProfile}
            updateProfile={updateProfile}
            roadmap={roadmap}
            exportRoadmap={exportRoadmap}
            aiRoadmapText={aiRoadmapText}
            aiRoadmapLoading={aiRoadmapLoading}
            aiRoadmapGeneratedAt={aiRoadmapGeneratedAt}
            generatePersonalizedRoadmap={generatePersonalizedRoadmap}
            profileTab={profileTab}
            onProfileTabChange={setProfileTab}
            onScheduleBuilderLayout={handleScheduleBuilderLayout}
          />
        )}
        </TabCrossfade>
      </View>
    </ScrollView>
    </View>
    </>
  );
}

function AthleteProfilePanel({
  profile,
  updateProfile,
  roadmap,
  exportRoadmap,
  aiRoadmapText,
  aiRoadmapLoading,
  aiRoadmapGeneratedAt,
  generatePersonalizedRoadmap,
  profileTab,
  onProfileTabChange,
  onScheduleBuilderLayout,
}: {
  profile: AthleteProfile;
  updateProfile: (key: keyof AthleteProfile, value: string) => void;
  roadmap: ReturnType<typeof buildRoadmap>;
  exportRoadmap: () => void;
  aiRoadmapText: string;
  aiRoadmapLoading: boolean;
  aiRoadmapGeneratedAt: string;
  generatePersonalizedRoadmap: () => void;
  profileTab: 'profile' | 'schedule' | 'roadmap';
  onProfileTabChange: (tab: 'profile' | 'schedule' | 'roadmap') => void;
  onScheduleBuilderLayout: (y: number) => void;
}) {
  const { theme, schedule, favoriteWorkouts, unit, addScheduledWorkout, deleteScheduledWorkout } = useWorkouts();
  const styles = makeStyles(theme);
  const [selectedDay, setSelectedDay] = useState('Mon');
  const [scheduleType, setScheduleType] = useState<'lift' | 'run'>('lift');
  const [scheduleTitle, setScheduleTitle] = useState('');
  const [scheduleExercise, setScheduleExercise] = useState('');
  const [scheduleSets, setScheduleSets] = useState('');
  const [scheduleReps, setScheduleReps] = useState('');
  const [scheduleWeight, setScheduleWeight] = useState('');
  const [scheduleDistance, setScheduleDistance] = useState('');
  const [scheduleTime, setScheduleTime] = useState('');
  const [scheduleCardioType, setScheduleCardioType] = useState('Short Cardio');
  const [copiedScheduleDay, setCopiedScheduleDay] = useState<string | null>(null);
  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const cardioTypes = ['Short Cardio', 'Long Cardio', 'Walk', 'Sprint Work', 'Recovery', 'Stairmaster', 'HIIT'];
  const selectedDayWorkouts = schedule.filter((item) => item.day === selectedDay);
  const copiedDayWorkoutCount = copiedScheduleDay ? schedule.filter((item) => item.day === copiedScheduleDay).length : 0;

  const copySelectedDaySchedule = () => {
    const dayWorkouts = schedule.filter((item) => item.day === selectedDay);
    if (dayWorkouts.length === 0) {
      Alert.alert('Nothing to copy', `Add a workout to ${selectedDay} first.`);
      return;
    }
    tapHaptic();
    setCopiedScheduleDay(selectedDay);
  };

  const pasteCopiedDaySchedule = () => {
    if (!copiedScheduleDay) {
      Alert.alert('No copied day', 'Copy a day before pasting.');
      return;
    }
    const copiedWorkouts = schedule.filter((item) => item.day === copiedScheduleDay);
    if (copiedWorkouts.length === 0) {
      Alert.alert('Nothing to paste', `${copiedScheduleDay} has no workouts copied.`);
      return;
    }
    copiedWorkouts.forEach((item, index) => {
      addScheduledWorkout({
        ...item,
        id: `${Date.now()}-${selectedDay}-${index}`,
        day: selectedDay,
      });
    });
    impactHaptic();
  };

  const addProfileScheduleWorkout = () => {
    if (scheduleType === 'lift' && !scheduleExercise.trim() && !scheduleTitle.trim()) {
      Alert.alert('Add lift details', 'Enter an exercise or title before adding to your schedule.');
      return;
    }
    const title = scheduleTitle.trim() || (scheduleType === 'run' ? scheduleCardioType : scheduleExercise.trim() || 'Lift Session');
    animateListInsert();
    addScheduledWorkout({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      day: selectedDay,
      title,
      type: scheduleType,
      exercise: scheduleExercise.trim(),
      sets: scheduleSets,
      reps: scheduleReps,
      weight: scheduleWeight,
      distance: scheduleDistance,
      time: scheduleTime,
      cardioType: scheduleType === 'run' ? scheduleCardioType : undefined,
    });
    impactHaptic();
    setScheduleTitle('');
    setScheduleExercise('');
    setScheduleSets('');
    setScheduleReps('');
    setScheduleWeight('');
    setScheduleDistance('');
    setScheduleTime('');
  };

  const addFavoriteToSchedule = (workout: Workout) => {
    animateListInsert();
    addScheduledWorkout(scheduledWorkoutFromFavorite(workout, selectedDay));
    impactHaptic();
  };

  return <>
    <View style={styles.profileHero}><Text style={styles.heroLabel}>ATHLETE PROFILE</Text><Text style={styles.profileTitle}>Build The Plan Around You.</Text><Text style={styles.heroSubtitle}>Vitals, goals, schedule, and limitations power your roadmap and coaching suggestions.</Text></View>
    <View style={styles.profileSubtabs}>
      <TouchableOpacity style={[styles.profileSubtab, profileTab === 'profile' && styles.profileSubtabActive]} onPress={() => { tapHaptic(); onProfileTabChange('profile'); }}><Text style={[styles.profileSubtabText, profileTab === 'profile' && styles.profileSubtabTextActive]}>PROFILE</Text></TouchableOpacity>
      <TouchableOpacity style={[styles.profileSubtab, profileTab === 'schedule' && styles.profileSubtabActive]} onPress={() => { tapHaptic(); onProfileTabChange('schedule'); }}><Text style={[styles.profileSubtabText, profileTab === 'schedule' && styles.profileSubtabTextActive]}>SCHEDULE</Text></TouchableOpacity>
      <TouchableOpacity style={[styles.profileSubtab, profileTab === 'roadmap' && styles.profileSubtabActive]} onPress={() => { tapHaptic(); onProfileTabChange('roadmap'); }}><Text style={[styles.profileSubtabText, profileTab === 'roadmap' && styles.profileSubtabTextActive]}>ROADMAP</Text></TouchableOpacity>
    </View>

    <TabCrossfade activeKey={profileTab}>
    {profileTab === 'profile' && <>
      <View style={styles.formCard}><Text style={styles.sectionTitle}>VITALS</Text><Input label="Name" value={profile.name} onChange={(v) => updateProfile('name', v)} /><View style={styles.inputRow}><Input label="Age" value={profile.age} onChange={(v) => updateProfile('age', v)} /><Input label="Height" value={profile.height} onChange={(v) => updateProfile('height', v)} /></View><View style={styles.inputRow}><Input label="Current weight" value={profile.weight} onChange={(v) => updateProfile('weight', v)} /><Input label="Goal weight" value={profile.goalWeight} onChange={(v) => updateProfile('goalWeight', v)} /></View></View>
      <View style={styles.formCard}><Text style={styles.sectionTitle}>GOALS</Text><Text style={styles.fieldLabel}>Main Goal</Text><View style={styles.chipWrap}>{GOALS.map((goal) => <TouchableOpacity key={goal} style={[styles.choiceChip, profile.goalType === goal && styles.choiceActive]} onPress={() => updateProfile('goalType', goal)}><Text style={[styles.choiceText, profile.goalType === goal && styles.choiceTextActive]}>{goal}</Text></TouchableOpacity>)}</View><Text style={styles.fieldLabel}>Experience</Text><View style={styles.chipWrap}>{LEVELS.map((level) => <TouchableOpacity key={level} style={[styles.choiceChip, profile.experience === level && styles.choiceActive]} onPress={() => updateProfile('experience', level)}><Text style={[styles.choiceText, profile.experience === level && styles.choiceTextActive]}>{level}</Text></TouchableOpacity>)}</View><Input label="Days available per week" value={profile.weeklyAvailability} onChange={(v) => updateProfile('weeklyAvailability', v)} /><Input label="Target date" value={profile.targetDate} onChange={(v) => updateProfile('targetDate', v)} /><Input label="Training style" value={profile.trainingStyle} onChange={(v) => updateProfile('trainingStyle', v)} /><Input label="Limitations / injuries" value={profile.limitations} onChange={(v) => updateProfile('limitations', v)} multiline /></View>
    </>}

    {profileTab === 'schedule' && <>
      <View
        style={styles.scheduleBuilderCard}
        onLayout={(event) => onScheduleBuilderLayout(event.nativeEvent.layout.y)}
      >
        <Text style={styles.heroLabel}>WEEKLY BUILDER</Text>
        <Text style={styles.scheduleBuilderTitle}>Choose A Day. Build The Week.</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.weekMeter}>
          {weekDays.map((day) => {
            const count = schedule.filter((item) => item.day === day).length;
            const active = selectedDay === day;
            return (
              <TouchableOpacity key={day} style={styles.weekDayWrap} onPress={() => { tapHaptic(); setSelectedDay(day); }}>
                <View style={[styles.weekDayCard, active && styles.weekDayCardActive, count > 0 && styles.weekDayHasWorkout]}>
                  <Text style={[styles.weekDayText, active && styles.weekDayTextActive]}>{day}</Text>
                  <View style={[styles.dayIndicator, count > 0 && styles.dayIndicatorActive]} />
                  {count > 0 && <Text style={[styles.dayCount, active && styles.weekDayTextActive]}>{count}</Text>}
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        <View style={styles.scheduleCopyRow}>
          <TouchableOpacity style={styles.copyButton} onPress={copySelectedDaySchedule}>
            <Ionicons name="copy-outline" size={17} color={theme.red} />
            <Text style={styles.copyButtonText}>COPY {selectedDay.toUpperCase()}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.copyButton, !copiedScheduleDay && styles.copyButtonDisabled]} onPress={pasteCopiedDaySchedule} disabled={!copiedScheduleDay}>
            <Ionicons name="clipboard-outline" size={17} color={copiedScheduleDay ? theme.red : theme.muted} />
            <Text style={[styles.copyButtonText, !copiedScheduleDay && styles.copyButtonTextDisabled]}>PASTE</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.copyStatusText}>{copiedScheduleDay ? `Copied ${copiedScheduleDay} (${copiedDayWorkoutCount} workout${copiedDayWorkoutCount === 1 ? '' : 's'})` : 'Copy a full day, then tap another day to paste it.'}</Text>
      </View>

      <View style={styles.formCard}>
        <View style={styles.cardHeader}>
          <Text style={styles.sectionTitle}>{selectedDay.toUpperCase()} WORKOUTS</Text>
          <Text style={styles.goalText}>{selectedDayWorkouts.length} scheduled</Text>
        </View>
        {selectedDayWorkouts.length === 0 ? (
          <Text style={styles.emptyScheduleText}>No workouts planned for {selectedDay} yet.</Text>
        ) : (
          selectedDayWorkouts.map((item) => (
            <ListMotionRow key={item.id} itemKey={item.id}>
              <View style={styles.profileScheduleRow}>
                <View style={styles.profileScheduleIcon}>
                  <AppIcon name={item.type === 'run' ? 'cardio' : 'dumbbell'} size={19} color={theme.red} weight="semibold" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.profileScheduleTitle}>{item.title}</Text>
                  <Text style={styles.profileScheduleSub}>
                    {item.type === 'run'
                      ? `${item.cardioType || 'Cardio'}${item.distance ? ` • ${item.distance} mi` : ''}${item.time ? ` • ${item.time}` : ''}`
                      : `${item.exercise || 'Lift'}${item.sets ? ` • ${item.sets}x${item.reps || 0}` : ''}${item.weight ? ` @ ${item.weight} lb` : ''}`}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => { warningHaptic(); animateListRemove(); deleteScheduledWorkout(item.id); }}>
                  <Ionicons name="close-circle" size={22} color={theme.muted} />
                </TouchableOpacity>
              </View>
            </ListMotionRow>
          ))
        )}
      </View>

      <View style={styles.favoritesCard}>
        <View style={styles.cardHeader}>
          <View style={styles.favoritesHeaderCopy}>
            <Text style={styles.sectionTitle}>FAVORITES</Text>
            <Text style={styles.favoritesSub}>Tap to add to {selectedDay}</Text>
          </View>
          <View style={styles.favoritesCountPill}>
            <Ionicons name="star" size={14} color={theme.red} />
            <Text style={styles.goalText}>{favoriteWorkouts.length}</Text>
          </View>
        </View>
        {favoriteWorkouts.length === 0 ? (
          <Text style={styles.emptyScheduleText}>Star workouts in Train to build your quick-add library.</Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.favoriteChipRow}>
            {favoriteWorkouts.map((workout, index) => {
              const isLive = Boolean(workout.liveSession || workout.liveCardio);
              return (
              <TouchableOpacity
                key={`schedule-fav-${workout.date}-${index}`}
                style={[styles.favoriteChip, isLive && styles.favoriteChipLive]}
                onPress={() => addFavoriteToSchedule(workout)}
              >
                <View style={styles.favoriteChipTopRow}>
                  <View style={[styles.favoriteChipIcon, isLive && styles.favoriteChipIconLive]}>
                    <AppIcon
                      name={isLive ? 'flash' : workout.type === 'run' ? 'cardio' : 'dumbbell'}
                      size={18}
                      color={isLive ? 'white' : theme.red}
                      weight="semibold"
                    />
                  </View>
                  <View style={[styles.favoriteKindPill, isLive && styles.favoriteKindPillLive]}>
                    <Text style={[styles.favoriteKindText, isLive && styles.favoriteKindTextLive]}>
                      {workoutKindLabel(workout)}
                    </Text>
                  </View>
                </View>
                <Text style={styles.favoriteChipTitle} numberOfLines={2}>{workoutTitle(workout)}</Text>
                <Text style={styles.favoriteChipSub} numberOfLines={3}>{workoutSub(workout, unit)}</Text>
                <View style={styles.favoriteChipAction}>
                  <Ionicons name="add-circle" size={16} color={theme.red} />
                  <Text style={styles.favoriteChipActionText}>ADD</Text>
                </View>
              </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>

      <View style={styles.formCard}>
        <View style={styles.cardHeader}>
          <Text style={styles.sectionTitle}>{selectedDay.toUpperCase()} PLAN</Text>
          <Text style={styles.goalText}>Add Workout</Text>
        </View>
        <View style={styles.toggleRowProfile}>
          <TouchableOpacity style={[styles.togglePill, scheduleType === 'lift' && styles.togglePillActive]} onPress={() => { tapHaptic(); setScheduleType('lift'); }}><Text style={[styles.togglePillText, scheduleType === 'lift' && styles.togglePillTextActive]}>LIFT</Text></TouchableOpacity>
          <TouchableOpacity style={[styles.togglePill, scheduleType === 'run' && styles.togglePillActive]} onPress={() => { tapHaptic(); setScheduleType('run'); }}><Text style={[styles.togglePillText, scheduleType === 'run' && styles.togglePillTextActive]}>CARDIO</Text></TouchableOpacity>
        </View>
        {scheduleType === 'run' ? <>
          <Text style={styles.fieldLabel}>Cardio Type</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cardioTypeScrollerProfile}>{cardioTypes.map((type) => <TouchableOpacity key={type} style={[styles.choiceChip, scheduleCardioType === type && styles.choiceActive]} onPress={() => { tapHaptic(); setScheduleCardioType(type); }}><Text style={[styles.choiceText, scheduleCardioType === type && styles.choiceTextActive]}>{type}</Text></TouchableOpacity>)}</ScrollView>
          <Input label="Title" value={scheduleTitle} onChange={setScheduleTitle} />
          <View style={styles.inputRow}><Input label="Distance" value={scheduleDistance} onChange={setScheduleDistance} /><Input label="Time" value={scheduleTime} onChange={setScheduleTime} /></View>
        </> : <>
          <Input label="Title" value={scheduleTitle} onChange={setScheduleTitle} />
          <Input label="Exercise" value={scheduleExercise} onChange={setScheduleExercise} />
          <View style={styles.inputRow}><Input label="Sets" value={scheduleSets} onChange={setScheduleSets} /><Input label="Reps" value={scheduleReps} onChange={setScheduleReps} /><Input label="Weight" value={scheduleWeight} onChange={setScheduleWeight} /></View>
        </>}
        <PressableScale style={styles.scheduleAddButton} onPress={addProfileScheduleWorkout}>
          <View style={styles.scheduleAddButtonInner}>
            <Ionicons name="add" size={19} color="white" />
            <Text style={styles.primaryButtonText}>ADD TO {selectedDay.toUpperCase()}</Text>
          </View>
        </PressableScale>
      </View>
    </>}

    {profileTab === 'roadmap' && <View style={styles.roadmapCard}>
      <Text style={styles.heroLabel}>AI ROADMAP</Text>
      <Text style={styles.roadmapTitle}>{roadmap.title}</Text>
      <Text style={styles.roadmapSub}>Your 14-day roadmap is built from your profile, goals, schedule, limitations, and training style. It stays saved until you generate a new one.</Text>
      <View style={styles.profileDataCard}>
        <Text style={styles.profileDataTitle}>PROFILE INPUTS USED</Text>
        <Text style={styles.profileDataLine}>Goal: {profile.goalType} • Level: {profile.experience} • Days: {profile.weeklyAvailability || '—'}/week</Text>
        <Text style={styles.profileDataLine}>Current: {profile.weight || '—'} • Goal: {profile.goalWeight || '—'} • Style: {profile.trainingStyle || '—'}</Text>
        {!!profile.limitations && <Text style={styles.profileDataLine}>Limits: {profile.limitations}</Text>}
      </View>
      <PressableScale
        style={[styles.primaryButtonFull, styles.generatePlanButton]}
        contentStyle={styles.primaryButtonContent}
        onPress={() => generatePersonalizedRoadmap(false)}
        disabled={aiRoadmapLoading}
      >
        <Ionicons name={aiRoadmapLoading ? 'hourglass' : 'sparkles'} size={18} color="white" />
        <Text style={styles.primaryButtonText}>{aiRoadmapLoading ? 'UPDATING PLAN...' : 'GENERATE NEW PLAN'}</Text>
      </PressableScale>
      {aiRoadmapText ? <View style={styles.aiRoadmapBox}>
        <Text style={styles.aiRoadmapMeta}>Generated {aiRoadmapGeneratedAt || 'recently'}</Text>
        <ScrollView style={styles.aiRoadmapScroll} nestedScrollEnabled showsVerticalScrollIndicator={false}>
          <AiRoadmapSections text={aiRoadmapText} styles={styles} />
        </ScrollView>
      </View> : <View style={styles.aiRoadmapBox}>
        <View style={styles.roadmapLoadingBox}>
          <Ionicons name={aiRoadmapLoading ? 'hourglass' : 'sparkles'} size={28} color={theme.red} />
          <Text style={styles.roadmapLoadingTitle}>{aiRoadmapLoading ? 'Building your personalized 14-day roadmap' : 'Enter your profile details to build your roadmap'}</Text>
          <Text style={styles.roadmapLoadingSub}>Your plan will be generated from your profile, goals, limitations, schedule, and workout history instead of using a generic template.</Text>
        </View>
      </View>}
      <PressableScale
        style={[styles.primaryButtonFull, !aiRoadmapText && styles.primaryButtonDisabled]}
        contentStyle={styles.primaryButtonContent}
        onPress={exportRoadmap}
        disabled={!aiRoadmapText}
      >
        <Ionicons name="print" size={18} color="white" />
        <Text style={styles.primaryButtonText}>EXPORT PRINTABLE ROADMAP</Text>
      </PressableScale>
    </View>}
    </TabCrossfade>
  </>;
}
function Input({ label, value, onChange, multiline }: { label: string; value: string; onChange: (v: string) => void; multiline?: boolean }) { const { theme } = useWorkouts(); const styles = makeStyles(theme); return <View style={styles.inputBox}><Text style={styles.fieldLabel}>{label}</Text><TextInput style={[styles.input, multiline && styles.textArea]} value={value} onChangeText={onChange} placeholder={label} placeholderTextColor={theme.muted} multiline={multiline} /></View>; }
const makeStyles = (theme: any) => {
  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  container: { flex: 1, backgroundColor: 'transparent' }, content: { paddingHorizontal: 20 },
  brandHero: { width: '100%', marginBottom: 16, alignSelf: 'stretch', alignItems: 'stretch' },
  title: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(44), lineHeight: typeLine(44), textTransform: 'uppercase', letterSpacing: 1.2, textShadowColor: theme.mode === 'dark' ? 'rgba(255,56,92,0.22)' : 'rgba(200,16,46,0.10)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 10 },
  homeSegment: { marginBottom: 18, borderRadius: 20, padding: 6 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 22 }, accountModal: { backgroundColor: theme.card, borderRadius: 30, padding: 22, borderWidth: 1.5, borderColor: theme.border, shadowColor: theme.shadow, shadowOpacity: 0.35, shadowRadius: 24, elevation: 20 }, modalIcon: { width: 54, height: 54, borderRadius: 19, backgroundColor: theme.mode === 'dark' ? theme.field : '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginBottom: 14, borderWidth: 1.25, borderColor: theme.border2, overflow: 'hidden' }, modalKicker: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 2, marginBottom: 8 }, modalTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(34), lineHeight: typeLine(36), fontWeight: '900', textTransform: 'uppercase', letterSpacing: -1, marginBottom: 8 }, modalSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(15), fontWeight: '800', lineHeight: typeLine(21), marginBottom: 14 }, notNowButton: { alignItems: 'center', paddingTop: 14 }, notNowText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1 },
  authCard: { backgroundColor: theme.card, borderRadius: 26, padding: 18, borderWidth: 1.5, borderColor: theme.border, marginBottom: 18 }, authHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 }, authLabel: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 2, marginBottom: 6 }, authTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(27), lineHeight: typeLine(29), fontWeight: '900', textTransform: 'uppercase' }, authSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(14), lineHeight: typeLine(20), fontWeight: '800', marginBottom: 12 }, authStatusPill: { backgroundColor: theme.field, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 10, borderWidth: 1.5, borderColor: theme.border }, authStatusActive: { backgroundColor: theme.red }, authStatusText: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '900', letterSpacing: 1 }, authStatusTextActive: { color: 'white' }, authInput: { backgroundColor: theme.field, borderWidth: 1.5, borderColor: theme.border, borderRadius: 17, padding: 14, color: theme.text, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(15), marginBottom: 10 }, authSwitchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }, authSwitch: { color: theme.red, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(13) }, secondaryButton: { backgroundColor: theme.field, borderWidth: 1.5, borderColor: theme.border, borderRadius: 18, paddingVertical: 14, alignItems: 'center' }, secondaryButtonText: { color: theme.text, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1 },
  heroCard: { borderTopRightRadius: 54, borderBottomLeftRadius: 38,  backgroundColor: theme.card2, borderRadius: 32, padding: 24, minHeight: 230, overflow: 'hidden', borderWidth: 1.5, borderColor: theme.border2, marginBottom: 18, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.58 : 0.16, shadowRadius: 28, shadowOffset: { width: 0, height: 16 }, elevation: 10 }, heroGlow: { position: 'absolute', right: -55, top: -55, width: 170, height: 170, borderRadius: 85, backgroundColor: theme.mode === 'dark' ? '#FF385C22' : '#FF4D6D20' }, heroLabel: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 2, marginBottom: 12 }, heroTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(44), lineHeight: typeLine(46), fontWeight: '900', marginBottom: 8, textTransform: 'uppercase' }, heroSubtitle: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(15), fontWeight: '800', lineHeight: typeLine(22), paddingRight: 8 }, heroActions: { flexDirection: 'row', alignItems: 'stretch', gap: 12, marginTop: 28, alignSelf: 'stretch', width: '100%' }, heroPrimaryButton: { flex: 1, minWidth: 0, backgroundColor: theme.red, borderRadius: 18, shadowColor: theme.red, shadowOpacity: theme.mode === 'dark' ? 0.40 : 0.22, shadowRadius: 28, shadowOffset: { width: 0, height: 10 }, elevation: 8, overflow: 'hidden' }, heroPrimaryButtonInner: { flex: 1, minHeight: 48, paddingVertical: 14, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' }, heroPrimaryButtonText: { color: 'white', fontFamily: fontSport, fontSize: typeSize(14), fontWeight: '900', letterSpacing: 1, textAlign: 'center' }, heroProfileButton: { width: 48, height: 48, flexShrink: 0, borderRadius: 18, overflow: 'hidden', backgroundColor: theme.mode === 'dark' ? theme.field : theme.text, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.34 : 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 }, heroProfileButtonContent: { flex: 1, alignItems: 'center', justifyContent: 'center' }, primaryButtonFull: { backgroundColor: theme.red, borderRadius: 18, marginTop: 12, alignSelf: 'stretch' },
  primaryButtonContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, paddingHorizontal: 14, width: '100%' },
  primaryButtonDisabled: { opacity: 0.45 }, scheduleAddButton: { backgroundColor: theme.red, borderRadius: 18, marginTop: 12, alignSelf: 'stretch', shadowColor: theme.red, shadowOpacity: theme.mode === 'dark' ? 0.36 : 0.22, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 8 }, scheduleAddButtonInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, paddingHorizontal: 14 }, generatePlanButton: { marginBottom: 18 }, primaryButtonText: { color: 'white', fontFamily: fontSport, fontSize: typeSize(14), fontWeight: '900', letterSpacing: 1 },
  recentSection: { marginBottom: 16 },
  weekCard: { borderTopLeftRadius: 34, borderBottomRightRadius: 34, backgroundColor: theme.card, borderRadius: 26, padding: 18, marginBottom: 16, borderWidth: 1.5, borderColor: theme.border, overflow: 'hidden' },
  weekCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12 },
  weekCardCopy: { flex: 1 },
  weekGoalValue: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(38), fontWeight: '900', marginTop: 4 },
  weekGoalSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '800', marginTop: 2 },
  weekCardHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  badgeCountRow: { flexDirection: 'row', alignItems: 'center' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 10 }, sectionTitle: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '900', letterSpacing: 2, textTransform: 'uppercase' }, goalText: { color: theme.red, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(14) }, daysRow: { flexDirection: 'row', justifyContent: 'space-between' }, dayItem: { alignItems: 'center', gap: 7 }, dayCircle: { width: 36, height: 36, borderRadius: 14, backgroundColor: theme.field, justifyContent: 'center', alignItems: 'center' }, activeDay: { backgroundColor: theme.red }, dayText: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '900' }, dayTextActive: { color: theme.text },
  statsPeriodWrap: { alignSelf: 'stretch', marginBottom: 10 },
  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  sessionCard: { flexDirection: 'row', backgroundColor: theme.card2, borderRadius: 28, padding: 18, alignItems: 'center', borderWidth: 1.25, borderColor: theme.border2, marginBottom: 16, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.46 : 0.12, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 7 }, sessionIcon: { width: 58, height: 58, borderRadius: 18, backgroundColor: theme.softGold, justifyContent: 'center', alignItems: 'center', marginRight: 14, borderWidth: 1.25, borderColor: theme.border2 }, sessionText: { flex: 1 }, sessionTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(23), fontWeight: '900', marginTop: 8, textTransform: 'uppercase' }, sessionSubtitle: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(14), fontWeight: '800', marginTop: 4 },
  badgesPreview: { backgroundColor: theme.card, borderRadius: 26, padding: 18, borderWidth: 1.5, borderColor: theme.border, marginBottom: 16, overflow: 'hidden' }, badgeScroller: { gap: 10, paddingRight: 8 }, miniBadge: { width: 118, backgroundColor: theme.mode === 'dark' ? '#28263A' : theme.field, borderRadius: 18, padding: 12, alignItems: 'center', gap: 6 }, lockedBadge: { opacity: 0.55 }, miniBadgeText: { color: theme.text, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '900', textAlign: 'center' }, boostText: { color: theme.red, fontFamily: fontTitle, fontSize: typeSize(16) }, quickGrid: { flexDirection: 'row', gap: 12 }, quickGridTile: { flex: 1 }, quickCard: { borderTopLeftRadius: 34, borderBottomRightRadius: 28,  flex: 1, backgroundColor: theme.card, borderRadius: 24, padding: 18, borderWidth: 1.5, borderColor: theme.border, minHeight: 118 }, quickTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(19), fontWeight: '900', marginTop: 12, textTransform: 'uppercase' }, quickSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '800', marginTop: 5 },
  profileHero: { backgroundColor: theme.mode === 'dark' ? '#111114' : theme.card2, borderRadius: 30, padding: 22, borderWidth: 1.5, borderColor: theme.border, marginBottom: 16 }, profileTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(38), lineHeight: typeLine(40), textTransform: 'uppercase' }, formCard: { borderTopRightRadius: 42, borderBottomLeftRadius: 30,  backgroundColor: theme.mode === 'dark' ? '#181727' : theme.card2, borderRadius: 30, padding: 18, borderWidth: 1.5, borderColor: theme.border, marginBottom: 16 }, inputRow: { flexDirection: 'row', gap: 10 }, inputBox: { flex: 1, marginBottom: 12 }, fieldLabel: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 1, marginBottom: 7, textTransform: 'uppercase' }, input: { backgroundColor: theme.field, borderWidth: 1.5, borderColor: theme.border, borderRadius: 17, padding: 14, color: theme.text, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(15) }, textArea: { minHeight: 80, textAlignVertical: 'top' }, chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }, choiceChip: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: theme.field, borderWidth: 1.5, borderColor: theme.border }, choiceActive: { backgroundColor: theme.red }, choiceText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900' }, choiceTextActive: { color: 'white' }, roadmapCard: { borderTopLeftRadius: 42, borderBottomRightRadius: 42,  backgroundColor: theme.card, borderRadius: 30, padding: 20, borderWidth: 1.5, borderColor: theme.border }, roadmapTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(33), lineHeight: typeLine(35), textTransform: 'uppercase' }, roadmapSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(14), fontWeight: '800', lineHeight: typeLine(21), marginVertical: 12 }, profileDataCard: { borderTopRightRadius: 36, borderBottomLeftRadius: 36,  backgroundColor: theme.mode === 'dark' ? '#28263A' : theme.field, borderRadius: 18, padding: 14, borderWidth: 1.5, borderColor: theme.border, marginBottom: 12 }, profileDataTitle: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 1.2, marginBottom: 8 }, profileDataLine: { color: theme.text, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '800', lineHeight: typeLine(19), marginBottom: 4 }, aiRoadmapBox: { backgroundColor: theme.mode === 'dark' ? '#101014' : theme.field2, borderRadius: 22, padding: 14, borderWidth: 1.5, borderColor: theme.border, marginTop: 14, marginBottom: 12 }, roadmapLoadingBox: { alignItems: 'center', paddingVertical: 24, paddingHorizontal: 12 },
  roadmapLoadingTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(22), fontWeight: '900', textAlign: 'center', textTransform: 'uppercase', marginTop: 12 },
  roadmapLoadingSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(14), lineHeight: typeLine(20), textAlign: 'center', marginTop: 8 },
  aiRoadmapMeta: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 1, marginBottom: 10, textTransform: 'uppercase' }, aiRoadmapText: { color: theme.text, fontFamily: fontSport, fontSize: typeSize(14), lineHeight: typeLine(21), fontWeight: '800' }, aiRoadmapScroll: { maxHeight: 560 }, structuredPlanWrap: { gap: 10 }, aiSectionCard: { backgroundColor: theme.mode === 'dark' ? '#0E0F16' : theme.card2, borderRadius: 18, padding: 12, borderWidth: 1.25, borderColor: theme.border2, marginBottom: 8, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.52 : 0.12, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 7 }, aiDayHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }, aiDayBadge: { color: 'white', backgroundColor: theme.red, overflow: 'hidden', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, fontFamily: fontSport, fontSize: typeSize(10), fontWeight: '900', letterSpacing: 0.8 }, aiSectionKicker: { flex: 1, color: theme.text, fontFamily: fontTitle, fontSize: typeSize(15), lineHeight: typeLine(18), textTransform: 'uppercase', letterSpacing: 0.2 }, aiDetailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginBottom: 5 }, aiDot: { width: 5, height: 5, borderRadius: 99, backgroundColor: theme.muted2, marginTop: 6 }, aiDetailText: { flex: 1, color: theme.text, fontFamily: fontSport, fontSize: typeSize(11.5), lineHeight: typeLine(16.5), fontWeight: '800' }, weekPlan: { backgroundColor: theme.field2, borderRadius: 20, padding: 14, marginBottom: 10, borderWidth: 1.25, borderColor: theme.border2 }, weekPlanTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(22), textTransform: 'uppercase' }, planBullet: { color: theme.muted, fontFamily: fontSport, fontWeight: '800', lineHeight: typeLine(20), marginTop: 5 },

  profileSubtabs: { flexDirection: 'row', backgroundColor: theme.card, borderRadius: 18, padding: 5, borderWidth: 1.5, borderColor: theme.border, marginBottom: 16 },
  profileSubtab: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 14 },
  profileSubtabActive: { backgroundColor: theme.red },
  profileSubtabText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(12), letterSpacing: 1 },
  profileSubtabTextActive: { color: 'white' },
  scheduleBuilderCard: { borderTopLeftRadius: 40, borderBottomRightRadius: 34,  backgroundColor: theme.mode === 'dark' ? '#111114' : theme.card2, borderRadius: 30, padding: 18, borderWidth: 1.5, borderColor: theme.border, marginBottom: 16 },
  scheduleBuilderTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(31), lineHeight: typeLine(33), textTransform: 'uppercase', marginBottom: 16 },
  weekMeter: { paddingTop: 38, paddingBottom: 4, gap: 10, paddingRight: 8 },
  weekDayWrap: { width: 78, alignItems: 'center', position: 'relative' },
  addWorkoutBubble: { position: 'absolute', top: -34, backgroundColor: theme.text, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 11, zIndex: 2 },
  addWorkoutBubbleText: { color: theme.mode === 'dark' ? '#111114' : 'white', fontFamily: fontSport, fontSize: typeSize(10), fontWeight: '900', letterSpacing: 0.5 },
  scheduleCopyRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  copyButton: { flex: 1, minHeight: 46, borderRadius: 16, backgroundColor: theme.card, borderWidth: 1.5, borderColor: theme.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  copyButtonDisabled: { opacity: 0.55 },
  copyButtonText: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 0.8 },
  copyButtonTextDisabled: { color: theme.muted },
  copyStatusText: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '800', textAlign: 'center', marginTop: 10, lineHeight: typeLine(17) },
  weekDayCard: { width: 72, height: 84, borderRadius: 24, backgroundColor: theme.field, borderWidth: 1.5, borderColor: theme.border, alignItems: 'center', justifyContent: 'center' },
  weekDayCardActive: { backgroundColor: theme.red, borderColor: theme.red, transform: [{ translateY: -2 }] },
  weekDayHasWorkout: { borderColor: theme.red },
  weekDayText: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(20), fontWeight: '900', textTransform: 'uppercase' },
  weekDayTextActive: { color: 'white' },
  dayIndicator: { width: 8, height: 8, borderRadius: 999, backgroundColor: theme.border, marginTop: 7 },
  dayIndicatorActive: { backgroundColor: theme.red },
  dayCount: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '900', marginTop: 4 },
  toggleRowProfile: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  togglePill: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 16, backgroundColor: theme.field, borderWidth: 1.5, borderColor: theme.border },
  togglePillActive: { backgroundColor: theme.red, borderColor: theme.red },
  togglePillText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', letterSpacing: 1 },
  togglePillTextActive: { color: 'white' },
  cardioTypeScrollerProfile: { gap: 8, paddingRight: 8, marginBottom: 12 },
  emptyScheduleText: { color: theme.muted, fontFamily: fontSport, fontWeight: '800', lineHeight: typeLine(20), marginTop: 10 },
  favoritesCard: { borderTopRightRadius: 36, borderBottomLeftRadius: 30, backgroundColor: theme.mode === 'dark' ? '#181727' : theme.card2, borderRadius: 30, padding: 18, borderWidth: 1.5, borderColor: theme.border, marginBottom: 16 },
  favoritesHeaderCopy: { flex: 1 },
  favoritesSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '800', marginTop: 4 },
  favoritesCountPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: theme.softRed, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 10 },
  favoriteChipRow: { gap: 12, paddingRight: 8, paddingTop: 4 },
  favoriteChip: { width: 168, minHeight: 178, backgroundColor: theme.card, borderRadius: 22, padding: 14, borderWidth: 1.5, borderColor: theme.border },
  favoriteChipLive: { borderColor: theme.red, backgroundColor: theme.mode === 'dark' ? '#201018' : theme.softRed },
  favoriteChipTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 8 },
  favoriteChipIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: theme.field, alignItems: 'center', justifyContent: 'center' },
  favoriteChipIconLive: { backgroundColor: theme.red },
  favoriteKindPill: { flexShrink: 1, backgroundColor: theme.field2, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 8, borderWidth: 1, borderColor: theme.border },
  favoriteKindPillLive: { backgroundColor: theme.mode === 'dark' ? '#2A1018' : '#FFE8EE', borderColor: theme.red },
  favoriteKindText: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(9), fontWeight: '900', letterSpacing: 0.8 },
  favoriteKindTextLive: { color: theme.red },
  favoriteChipTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(14), fontWeight: '900', textTransform: 'uppercase', minHeight: 34 },
  favoriteChipSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '800', lineHeight: typeLine(15), marginTop: 4, minHeight: 44 },
  favoriteChipAction: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 10 },
  favoriteChipActionText: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '900', letterSpacing: 0.8 },
  profileScheduleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.mode === 'dark' ? '#28263A' : theme.field, borderRadius: 18, padding: 12, borderWidth: 1.5, borderColor: theme.border, marginTop: 10 },
  profileScheduleIcon: { width: 38, height: 38, borderRadius: 14, backgroundColor: theme.card, alignItems: 'center', justifyContent: 'center' },
  profileScheduleTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(19), textTransform: 'uppercase' },
  profileScheduleSub: { color: theme.muted, fontFamily: fontSport, fontWeight: '800', marginTop: 3 },
});
};
