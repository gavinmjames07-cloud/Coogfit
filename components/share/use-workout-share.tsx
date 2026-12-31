import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import type { AppPalette, Workout } from '@/context/WorkoutContext';
import { WorkoutShareCard } from '@/components/share/workout-share-card';
import { buildWorkoutSharePayload } from '@/utils/build-workout-share-payload';
import { shareWorkoutCard } from '@/utils/share-workout';

type UseWorkoutShareOptions = {
  workouts: Workout[];
  unit: string;
  athleteName?: string;
  theme: AppPalette;
};

export function useWorkoutShare({ workouts, unit, athleteName, theme }: UseWorkoutShareOptions) {
  const cardRef = useRef<View>(null);
  const { width: screenWidth } = useWindowDimensions();
  const [activeWorkout, setActiveWorkout] = useState<Workout | null>(null);
  const sharingRef = useRef(false);

  const payload = useMemo(() => {
    if (!activeWorkout) return null;
    return buildWorkoutSharePayload({
      workout: activeWorkout,
      allWorkouts: workouts,
      unit,
      athleteName,
    });
  }, [activeWorkout, athleteName, unit, workouts]);

  const shareWorkout = useCallback((workout: Workout) => {
    sharingRef.current = true;
    setActiveWorkout(workout);
  }, []);

  useEffect(() => {
    if (!activeWorkout || !payload || !sharingRef.current) return;

    let cancelled = false;
    sharingRef.current = false;

    (async () => {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      if (cancelled) return;
      await shareWorkoutCard(cardRef, payload);
      if (!cancelled) setActiveWorkout(null);
    })();

    return () => {
      cancelled = true;
    };
  }, [activeWorkout, payload]);

  const ShareCapture = payload ? (
    <View style={[styles.captureHost, { width: screenWidth }]} pointerEvents="none">
      <WorkoutShareCard ref={cardRef} payload={payload} theme={theme} />
    </View>
  ) : null;

  return { shareWorkout, ShareCapture };
}

const styles = StyleSheet.create({
  captureHost: {
    position: 'absolute',
    left: 0,
    top: 0,
    opacity: 0,
    zIndex: -1,
  },
});
