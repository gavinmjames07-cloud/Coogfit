import { CoogFitMark } from '@/components/brand/coogfit-mark';
import { CoogFitWordmark } from '@/components/brand/coogfit-wordmark';
import { Atmosphere } from '@/components/ui/atmosphere';
import { PressableScale } from '@/components/ui/pressable-scale';
import { ExperienceLevel, useWorkouts } from '@/context/WorkoutContext';
import { fontSport, fontTitle, typeLine, typeSize } from '@/constants/typography';
import { setOnboardingComplete } from '@/utils/onboarding';
import { impactHaptic, tapHaptic } from '@/utils/haptics';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const LEVELS: ExperienceLevel[] = ['Beginner', 'Intermediate', 'Advanced'];
const GOAL_OPTIONS = [3, 4, 5, 6, 7];
const STEPS = ['Welcome', 'Goal', 'Level', 'Start'] as const;

export default function OnboardingScreen() {
  const { theme, weeklyGoal, setWeeklyGoal, athleteProfile, setAthleteProfile } = useWorkouts();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [step, setStep] = useState(0);
  const [name, setName] = useState(athleteProfile.name);
  const [goalDays, setGoalDays] = useState(weeklyGoal);
  const [experience, setExperience] = useState<ExperienceLevel>(athleteProfile.experience);

  async function persistProfile() {
    setWeeklyGoal(goalDays);
    setAthleteProfile({
      ...athleteProfile,
      name: name.trim() || athleteProfile.name,
      experience,
      weeklyAvailability: String(goalDays),
    });
    await setOnboardingComplete();
  }

  async function finish(destination: 'home' | 'workout' | 'settings') {
    impactHaptic();
    await persistProfile();
    if (destination === 'workout') router.replace('/workout');
    else if (destination === 'settings') router.replace('/settings');
    else router.replace('/');
  }

  function nextStep() {
    tapHaptic();
    setStep((value) => Math.min(value + 1, STEPS.length - 1));
  }

  function backStep() {
    tapHaptic();
    setStep((value) => Math.max(value - 1, 0));
  }

  return (
    <View style={styles.screen}>
      <Atmosphere variant={theme.mode === 'dark' ? 'dark' : 'light'} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.progressRow}>
            {STEPS.map((label, index) => (
              <View key={label} style={styles.progressItem}>
                <View style={[styles.progressDot, index <= step && styles.progressDotActive]} />
                {index < STEPS.length - 1 ? (
                  <View style={[styles.progressLine, index < step && styles.progressLineActive]} />
                ) : null}
              </View>
            ))}
          </View>

          {step === 0 && (
            <View style={styles.stepCard}>
              <CoogFitMark size={72} />
              <CoogFitWordmark style={styles.wordmark} />
              <Text style={styles.kicker}>CAMPUS TRAINING</Text>
              <Text style={styles.heroTitle}>Train. Track. Rank.</Text>
              <Text style={styles.heroSub}>
                Log lifts and cardio, hit your weekly goal, climb the CoogFit campus board, and share gym moments with your crew.
              </Text>
              <View style={styles.featureList}>
                <FeatureRow theme={theme} styles={styles} icon="dumbbell" label="Live workouts with rest timers" />
                <FeatureRow theme={theme} styles={styles} icon="stats" label="PRs, badges, and progress photos" />
                <FeatureRow theme={theme} styles={styles} icon="rank" label="Monthly campus rankings" />
              </View>
            </View>
          )}

          {step === 1 && (
            <View style={styles.stepCard}>
              <Text style={styles.kicker}>STEP 1</Text>
              <Text style={styles.stepTitle}>Set your weekly goal</Text>
              <Text style={styles.stepSub}>How many days do you want to train each week?</Text>
              <View style={styles.goalGrid}>
                {GOAL_OPTIONS.map((days) => {
                  const active = goalDays === days;
                  return (
                    <TouchableOpacity
                      key={days}
                      style={[styles.goalChip, active && styles.goalChipActive]}
                      onPress={() => { tapHaptic(); setGoalDays(days); }}
                    >
                      <Text style={[styles.goalChipValue, active && styles.goalChipValueActive]}>{days}</Text>
                      <Text style={[styles.goalChipLabel, active && styles.goalChipLabelActive]}>days</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={styles.fieldLabel}>What should we call you?</Text>
              <TextInput
                style={styles.input}
                placeholder="Your name (optional)"
                placeholderTextColor={theme.muted}
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
            </View>
          )}

          {step === 2 && (
            <View style={styles.stepCard}>
              <Text style={styles.kicker}>STEP 2</Text>
              <Text style={styles.stepTitle}>Your experience</Text>
              <Text style={styles.stepSub}>This tunes AI coaching and your home recommendations.</Text>
              <View style={styles.levelList}>
                {LEVELS.map((level) => {
                  const active = experience === level;
                  return (
                    <TouchableOpacity
                      key={level}
                      style={[styles.levelCard, active && styles.levelCardActive]}
                      onPress={() => { tapHaptic(); setExperience(level); }}
                    >
                      <Text style={[styles.levelTitle, active && styles.levelTitleActive]}>{level}</Text>
                      <Text style={styles.levelSub}>
                        {level === 'Beginner'
                          ? 'Building habits and fundamentals'
                          : level === 'Intermediate'
                            ? 'Progressive overload and conditioning'
                            : 'High output with measured recovery'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {step === 3 && (
            <View style={styles.stepCard}>
              <Text style={styles.kicker}>YOU&apos;RE SET</Text>
              <Text style={styles.stepTitle}>
                {name.trim() ? `Let's go, ${name.trim()}.` : "You're ready to train."}
              </Text>
              <Text style={styles.stepSub}>
                {goalDays} days per week · {experience} · data saves on this device until you sign in.
              </Text>
              <PressableScale style={styles.primaryButton} glowColor={theme.red} onPress={() => finish('workout')}>
                <View style={styles.primaryButtonInner}>
                  <Ionicons name="barbell-outline" size={20} color="white" />
                  <Text style={styles.primaryButtonText}>LOG FIRST WORKOUT</Text>
                </View>
              </PressableScale>
              <PressableScale style={styles.secondaryButton} onPress={() => finish('home')}>
                <Text style={styles.secondaryButtonText}>EXPLORE THE APP</Text>
              </PressableScale>
              <TouchableOpacity style={styles.linkButton} onPress={() => finish('settings')}>
                <Text style={styles.linkButtonText}>Create account to sync rankings & feed</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.footer}>
            {step > 0 && step < 3 ? (
              <TouchableOpacity style={styles.backButton} onPress={backStep}>
                <Text style={styles.backButtonText}>BACK</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.backButtonSpacer} />
            )}
            {step < 3 ? (
              <PressableScale style={styles.nextButton} glowColor={theme.red} onPress={nextStep}>
                <Text style={styles.nextButtonText}>{step === 0 ? 'GET STARTED' : 'CONTINUE'}</Text>
              </PressableScale>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function FeatureRow({
  theme,
  styles,
  icon,
  label,
}: {
  theme: { red: string };
  styles: ReturnType<typeof makeStyles>;
  icon: 'dumbbell' | 'stats' | 'rank';
  label: string;
}) {
  const ion =
    icon === 'dumbbell' ? 'barbell-outline' : icon === 'stats' ? 'stats-chart-outline' : 'trophy-outline';
  return (
    <View style={styles.featureRow}>
      <View style={styles.featureIcon}>
        <Ionicons name={ion} size={18} color={theme.red} />
      </View>
      <Text style={styles.featureText}>{label}</Text>
    </View>
  );
}

const makeStyles = (theme: any) => {
  const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: theme.bg },
    flex: { flex: 1 },
    content: { paddingHorizontal: 22, flexGrow: 1 },
    progressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 28, gap: 0 },
    progressItem: { flexDirection: 'row', alignItems: 'center' },
    progressDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.field, borderWidth: 1.5, borderColor: theme.border },
    progressDotActive: { backgroundColor: theme.red, borderColor: theme.red },
    progressLine: { width: 28, height: 2, backgroundColor: theme.field, marginHorizontal: 4 },
    progressLineActive: { backgroundColor: theme.red },
    stepCard: {
      backgroundColor: theme.card2,
      borderRadius: 32,
      borderWidth: 1.5,
      borderColor: theme.border2,
      padding: 24,
      minHeight: 420,
      shadowColor: theme.shadow,
      shadowOpacity: theme.mode === 'dark' ? 0.44 : 0.14,
      shadowRadius: 26,
      shadowOffset: { width: 0, height: 16 },
      elevation: 9,
    },
    wordmark: { marginTop: 14, marginBottom: 18, alignSelf: 'flex-start', width: '100%', maxWidth: 280 },
    kicker: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 2.5, textTransform: 'uppercase', marginBottom: 10 },
    heroTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(40), lineHeight: typeLine(42), fontWeight: '900', textTransform: 'uppercase', marginBottom: 12 },
    heroSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(15), fontWeight: '800', lineHeight: typeLine(22), marginBottom: 22 },
    featureList: { gap: 12, marginTop: 8 },
    featureRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    featureIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: theme.softRed, alignItems: 'center', justifyContent: 'center' },
    featureText: { flex: 1, color: theme.text, fontFamily: fontSport, fontSize: typeSize(14), fontWeight: '800', lineHeight: typeLine(20) },
    stepTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(34), lineHeight: typeLine(36), fontWeight: '900', textTransform: 'uppercase', marginBottom: 8 },
    stepSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(14), fontWeight: '800', lineHeight: typeLine(20), marginBottom: 22 },
    goalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 22 },
    goalChip: { width: '30%', minWidth: 88, backgroundColor: theme.field, borderRadius: 18, paddingVertical: 16, alignItems: 'center', borderWidth: 1.5, borderColor: theme.border },
    goalChipActive: { backgroundColor: theme.red, borderColor: theme.red },
    goalChipValue: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(28), fontWeight: '900' },
    goalChipValueActive: { color: 'white' },
    goalChipLabel: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '900', letterSpacing: 1, marginTop: 2, textTransform: 'uppercase' },
    goalChipLabelActive: { color: 'rgba(255,255,255,0.88)' },
    fieldLabel: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 1, marginBottom: 8, textTransform: 'uppercase' },
    input: { backgroundColor: theme.field, borderWidth: 1.5, borderColor: theme.border, borderRadius: 17, padding: 14, color: theme.text, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(15) },
    levelList: { gap: 12 },
    levelCard: { backgroundColor: theme.field, borderRadius: 20, padding: 16, borderWidth: 1.5, borderColor: theme.border },
    levelCardActive: { backgroundColor: theme.softRed, borderColor: theme.red },
    levelTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(20), fontWeight: '900', textTransform: 'uppercase' },
    levelTitleActive: { color: theme.red },
    levelSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700', marginTop: 6, lineHeight: typeLine(18) },
    primaryButton: { backgroundColor: theme.red, borderRadius: 18, marginBottom: 12 },
    primaryButtonInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 16, paddingHorizontal: 18 },
    primaryButtonText: { color: 'white', fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '900', letterSpacing: 1 },
    secondaryButton: { backgroundColor: theme.field, borderRadius: 18, borderWidth: 1.5, borderColor: theme.border2, marginBottom: 14 },
    secondaryButtonText: { color: theme.text, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '900', letterSpacing: 1, textAlign: 'center', paddingVertical: 16 },
    linkButton: { alignItems: 'center', paddingVertical: 8 },
    linkButtonText: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '900', textAlign: 'center', lineHeight: typeLine(18) },
    footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, gap: 12 },
    backButton: { paddingVertical: 14, paddingHorizontal: 8 },
    backButtonText: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 1 },
    backButtonSpacer: { width: 64 },
    nextButton: { flex: 1, backgroundColor: theme.red, borderRadius: 18, alignItems: 'center', paddingVertical: 16 },
    nextButtonText: { color: 'white', fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '900', letterSpacing: 1 },
  });
  return styles;
};
