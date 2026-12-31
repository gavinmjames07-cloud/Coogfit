import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '@/components/ui/app-icon';
import type { AppIconName } from '@/components/ui/app-icon.types';
import { fontSport, fontTitle, typeSize } from '@/constants/typography';
import type { AppPalette } from '@/context/WorkoutContext';

type EmptyStateProps = {
  icon: AppIconName | string;
  title: string;
  subtitle: string;
  theme: AppPalette;
  actionLabel?: string;
  onAction?: () => void;
};

export function EmptyState({ icon, title, subtitle, theme, actionLabel, onAction }: EmptyStateProps) {
  return (
    <View style={[styles.wrap, { backgroundColor: theme.field, borderColor: theme.border }]}>
      <AppIcon name={icon} size={34} color={theme.red} weight="semibold" />
      <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.subtitle, { color: theme.muted }]}>{subtitle}</Text>
      {actionLabel && onAction ? (
        <TouchableOpacity style={[styles.action, { backgroundColor: theme.red }]} onPress={onAction}>
          <Text style={styles.actionText}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 22,
    borderWidth: 1.5,
    padding: 22,
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontFamily: fontTitle,
    fontSize: typeSize(20),
    fontWeight: '900',
    textTransform: 'uppercase',
    textAlign: 'center',
    marginTop: 6,
  },
  subtitle: {
    fontFamily: fontSport,
    fontSize: typeSize(13),
    fontWeight: '800',
    lineHeight: typeSize(19),
    textAlign: 'center',
  },
  action: {
    marginTop: 8,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 18,
  },
  actionText: {
    color: 'white',
    fontFamily: fontSport,
    fontSize: typeSize(12),
    fontWeight: '900',
    letterSpacing: 0.8,
  },
});
