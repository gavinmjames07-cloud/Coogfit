import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { fontSport, typeSize } from '@/constants/typography';
import type { AppPalette } from '@/context/WorkoutContext';

type AnimatedBarChartProps = {
  values: number[];
  labels: string[];
  theme: AppPalette;
  maxHeight?: number;
  barWidth?: number;
};

export function AnimatedBarChart({
  values,
  labels,
  theme,
  maxHeight = 100,
  barWidth = 28,
}: AnimatedBarChartProps) {
  const maxValue = Math.max(1, ...values);
  const animsRef = useRef<Animated.Value[]>([]);

  useEffect(() => {
    while (animsRef.current.length < values.length) {
      animsRef.current.push(new Animated.Value(0));
    }
    const animations = values.map((value, index) =>
      Animated.timing(animsRef.current[index], {
        toValue: value > 0 ? 18 + (value / maxValue) * maxHeight : 12,
        duration: 520,
        delay: index * 55,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    );
    Animated.stagger(40, animations).start();
  }, [maxValue, maxHeight, values]);

  return (
    <View style={styles.row}>
      {values.map((value, index) => (
        <View key={`${labels[index]}-${index}`} style={styles.item}>
          <Animated.View
            style={[
              styles.bar,
              {
                width: barWidth,
                height: animsRef.current[index] ?? 12,
                backgroundColor: value > 0 ? theme.red : theme.field2,
              },
            ]}
          />
          <Text style={[styles.label, { color: theme.muted }]}>{labels[index]}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: 150,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: 20,
  },
  item: { alignItems: 'center', gap: 10, flex: 1 },
  bar: { borderRadius: 12 },
  label: { fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '900' },
});
