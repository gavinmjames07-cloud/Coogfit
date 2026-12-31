import type { ReactNode } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { ProgressRing } from '@/components/ui/progress-ring';

type RestCountdownRingProps = {
  remainingSeconds: number;
  totalSeconds: number;
  size?: number;
  stroke?: number;
  color: string;
  trackColor: string;
  children?: ReactNode;
  style?: ViewStyle;
};

export function RestCountdownRing({
  remainingSeconds,
  totalSeconds,
  size = 120,
  stroke = 8,
  color,
  trackColor,
  children,
  style,
}: RestCountdownRingProps) {
  const total = Math.max(1, totalSeconds);
  const progress = Math.min(1, Math.max(0, remainingSeconds / total));

  const inner = Math.max(0, size - stroke * 2);

  return (
    <View style={[styles.wrap, { width: size, height: size }, style]}>
      <ProgressRing
        progress={progress}
        size={size}
        stroke={stroke}
        color={color}
        trackColor={trackColor}
        animate={false}
      >
        <View style={[styles.center, { width: inner, height: inner }]}>{children}</View>
      </ProgressRing>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
