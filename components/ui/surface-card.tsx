import { StyleSheet, View, ViewStyle } from 'react-native';
import type { AppPalette } from '@/context/WorkoutContext';
import { elevation, radii } from '@/constants/tokens';

type SurfaceVariant = 'default' | 'elevated' | 'accent';

type SurfaceCardProps = {
  children: React.ReactNode;
  theme: AppPalette;
  variant?: SurfaceVariant;
  style?: ViewStyle;
};

export function SurfaceCard({ children, theme, variant = 'default', style }: SurfaceCardProps) {
  const elev = variant === 'elevated' ? elevation.card : elevation.soft;
  const backgroundColor = variant === 'accent' ? theme.card2 : theme.card;

  return (
    <View
      style={[
        styles.base,
        {
          backgroundColor,
          borderColor: variant === 'accent' ? theme.border2 : theme.border,
          shadowColor: theme.shadow,
          shadowOpacity: theme.mode === 'dark' ? elev.shadowOpacityDark : elev.shadowOpacityLight,
          shadowRadius: elev.shadowRadius,
          shadowOffset: elev.shadowOffset,
          elevation: elev.elevation,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radii.lg,
    borderWidth: 1.5,
    padding: 18,
    overflow: 'hidden',
  },
});
