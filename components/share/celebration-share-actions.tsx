import { Ionicons } from '@expo/vector-icons';
import { useRef } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { PressableScale } from '@/components/ui/pressable-scale';
import { WorkoutShareCard, type WorkoutSharePayload } from '@/components/share/workout-share-card';
import type { AppPalette } from '@/context/WorkoutContext';
import { fontSport, typeSize } from '@/constants/typography';
import { impactHaptic } from '@/utils/haptics';
import { shareWorkoutCard } from '@/utils/share-workout';

type CelebrationShareActionsProps = {
  payload: WorkoutSharePayload;
  theme: AppPalette;
  onDone: () => void;
  doneLabel?: string;
  primaryColor?: string;
};

export function CelebrationShareActions({
  payload,
  theme,
  onDone,
  doneLabel = 'LOCK IT IN',
  primaryColor,
}: CelebrationShareActionsProps) {
  const cardRef = useRef<View>(null);
  const { width: screenWidth } = useWindowDimensions();
  const accent = primaryColor || (payload.kind === 'cardio' ? theme.cougarBlue : theme.red);

  return (
    <>
      <View style={[styles.captureHost, { width: screenWidth }]} pointerEvents="none">
        <WorkoutShareCard ref={cardRef} payload={payload} theme={theme} />
      </View>
      <View style={styles.actions}>
        <PressableScale
          style={[styles.shareIconBtn, { borderColor: accent, backgroundColor: theme.field2 }]}
          contentStyle={styles.shareIconBtnContent}
          onPress={() => {
            impactHaptic();
            shareWorkoutCard(cardRef, payload);
          }}
          accessibilityRole="button"
          accessibilityLabel="Share workout"
        >
          <Ionicons name="share-outline" size={22} color={accent} />
        </PressableScale>
        <PressableScale style={[styles.primary, { backgroundColor: accent }]} onPress={onDone}>
          <Text style={styles.primaryText}>{doneLabel}</Text>
        </PressableScale>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  captureHost: {
    position: 'absolute',
    left: 0,
    top: 0,
    opacity: 0,
    zIndex: -1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 12,
    width: '100%',
  },
  shareIconBtn: {
    width: 52,
    height: 52,
    borderRadius: 18,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  shareIconBtnContent: {
    flex: 1,
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 28,
    minWidth: 200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    color: 'white',
    fontFamily: fontSport,
    fontSize: typeSize(14),
    fontWeight: '900',
    letterSpacing: 1,
    textAlign: 'center',
  },
});
