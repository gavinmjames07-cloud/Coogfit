import { Animated, StyleSheet, Text, ViewStyle } from 'react-native';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { useStaggeredEntrance } from '@/components/ui/staggered-fade-in';
import { AppIcon } from '@/components/ui/app-icon';
import type { AppIconName } from '@/components/ui/app-icon.types';
import { fontSport, fontTitle, typeSize } from '@/constants/typography';
import type { AppPalette } from '@/context/WorkoutContext';
import { radii } from '@/constants/tokens';

type StatTileProps = {
  icon: AppIconName | string;
  value: string | number;
  label: string;
  theme: AppPalette;
  index?: number;
  style?: ViewStyle;
};

function parseAnimatedValue(value: string | number) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { numeric: value, decimals: Number.isInteger(value) ? 0 : 1 };
  }
  const parsed = parseFloat(String(value));
  if (!Number.isFinite(parsed)) return null;
  const decimals = String(value).includes('.') ? String(value).split('.')[1]?.length ?? 1 : 0;
  return { numeric: parsed, decimals };
}

export function StatTile({ icon, value, label, theme, index = 0, style, resetKey }: StatTileProps & { resetKey?: string | number }) {
  const { opacity, translateY } = useStaggeredEntrance(index, resetKey ?? value);
  const animatedValue = parseAnimatedValue(value);

  return (
    <Animated.View
      style={[
        styles.card,
        {
          backgroundColor: theme.field2,
          borderColor: theme.border2,
          shadowColor: theme.shadow,
          shadowOpacity: theme.mode === 'dark' ? 0.4 : 0.1,
          opacity,
          transform: [{ translateY }],
        },
        style,
      ]}
    >
      <AppIcon name={icon} size={24} color={theme.red} weight="semibold" />
      {animatedValue ? (
        <AnimatedNumber
          value={animatedValue.numeric}
          decimals={animatedValue.decimals}
          style={[styles.value, { color: theme.text }]}
        />
      ) : (
        <Text style={[styles.value, { color: theme.text }]}>{value}</Text>
      )}
      <Text style={[styles.label, { color: theme.muted }]}>{label}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderTopRightRadius: radii.sm,
    borderBottomLeftRadius: 18,
    borderRadius: radii.md,
    padding: 16,
    borderWidth: 1.25,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  value: {
    fontFamily: fontTitle,
    fontSize: typeSize(34),
    fontWeight: '900',
    marginTop: 10,
  },
  label: {
    fontFamily: fontSport,
    fontSize: typeSize(12),
    fontWeight: '900',
    marginTop: 4,
    textTransform: 'uppercase',
  },
});
