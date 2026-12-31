import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '@/components/ui/app-icon';
import { fontSport, fontTitle, typeSize } from '@/constants/typography';
import type { AppPalette } from '@/context/WorkoutContext';
import type { Workout } from '@/context/WorkoutContext';
import { formatWorkoutDate, workoutSub, workoutTitle } from '@/utils/workout-display';
import { tapHaptic } from '@/utils/haptics';

type RecentActivityCardProps = {
  workout: Workout;
  theme: AppPalette;
  unit?: string;
  onPress?: () => void;
};

export function RecentActivityCard({ workout, theme, unit = 'mi', onPress }: RecentActivityCardProps) {
  const isRun = workout.type === 'run';

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => {
        tapHaptic();
        onPress?.();
      }}
      style={[
        styles.card,
        {
          backgroundColor: theme.mode === 'dark' ? '#28263A' : theme.field,
          borderColor: theme.border,
        },
      ]}
    >
      <View
        style={[
          styles.icon,
          {
            backgroundColor: isRun
              ? theme.mode === 'dark'
                ? 'rgba(117, 178, 221, 0.16)'
                : 'rgba(117, 178, 221, 0.14)'
              : theme.softGold,
            borderColor: theme.border2,
          },
        ]}
      >
        <AppIcon name={isRun ? 'cardio' : 'dumbbell'} size={20} color={isRun ? theme.cougarBlue : theme.red} weight="semibold" />
      </View>
      <View style={styles.text}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {workoutTitle(workout)}
        </Text>
        <Text style={[styles.sub, { color: theme.muted }]} numberOfLines={1}>
          {workoutSub(workout, unit)}
        </Text>
      </View>
      <Text style={[styles.date, { color: theme.muted2 }]}>{formatWorkoutDate(workout.date)}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    padding: 12,
    borderWidth: 1.5,
    marginBottom: 8,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.25,
  },
  text: { flex: 1, minWidth: 0 },
  title: {
    fontFamily: fontTitle,
    fontSize: typeSize(15),
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  sub: {
    fontFamily: fontSport,
    fontSize: typeSize(12),
    fontWeight: '800',
    marginTop: 3,
  },
  date: {
    fontFamily: fontSport,
    fontSize: typeSize(10),
    fontWeight: '900',
    letterSpacing: 0.4,
    maxWidth: 88,
    textAlign: 'right',
  },
});
