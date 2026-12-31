import { forwardRef, useMemo } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { AppIcon } from '@/components/ui/app-icon';
import { fontSport, fontTitle } from '@/constants/typography';
import type { AppPalette } from '@/context/WorkoutContext';

const DESIGN_WIDTH = 390;

export type WorkoutShareStat = {
  label: string;
  value: string;
  unit?: string;
};

export type WorkoutShareBreakdownRow = {
  label: string;
  value: string;
  highlight?: boolean;
};

export type WorkoutSharePayload = {
  kind: 'lift' | 'cardio';
  sessionLabel: string;
  headline: string;
  subline?: string;
  dateLabel: string;
  athleteLabel?: string;
  heroStats: WorkoutShareStat[];
  breakdown: WorkoutShareBreakdownRow[];
  intervalLines?: string[];
  prLines?: string[];
};

type WorkoutShareCardProps = {
  payload: WorkoutSharePayload;
  theme: AppPalette;
};

export const WorkoutShareCard = forwardRef<View, WorkoutShareCardProps>(function WorkoutShareCard(
  { payload, theme },
  ref,
) {
  const { width: screenWidth } = useWindowDimensions();
  const cardWidth = screenWidth;
  const scale = cardWidth / DESIGN_WIDTH;
  const accent = payload.kind === 'cardio' ? theme.cougarBlue : theme.red;
  const isDark = theme.mode === 'dark';
  const surface = isDark ? '#111114' : '#FFF8F0';
  const panel = isDark ? '#1A1924' : theme.field;

  const styles = useMemo(() => {
    const fs = (px: number) => Math.round(px * scale);
    return StyleSheet.create({
      card: {
        width: cardWidth,
        borderRadius: fs(24),
        borderWidth: 1.5,
        paddingHorizontal: fs(20),
        paddingBottom: fs(22),
        paddingTop: fs(16),
        gap: fs(12),
        overflow: 'hidden',
        alignItems: 'center',
      },
      accentBar: {
        height: fs(5),
        alignSelf: 'stretch',
        marginBottom: fs(4),
        marginHorizontal: -fs(20),
        marginTop: -fs(16),
      },
      meta: {
        fontFamily: fontSport,
        fontSize: fs(12),
        fontWeight: '800',
        textAlign: 'center',
        letterSpacing: 0.3,
        width: '100%',
      },
      subline: {
        fontFamily: fontSport,
        fontSize: fs(14),
        fontWeight: '800',
        lineHeight: fs(19),
        textAlign: 'center',
        width: '100%',
      },
      heroRow: {
        flexDirection: 'row',
        gap: fs(8),
        width: '100%',
      },
      heroTile: {
        flex: 1,
        borderRadius: fs(14),
        paddingVertical: fs(12),
        paddingHorizontal: fs(6),
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: fs(64),
      },
      heroValue: {
        fontFamily: fontTitle,
        fontSize: fs(18),
        fontWeight: '900',
        textAlign: 'center',
      },
      heroLabel: {
        fontFamily: fontSport,
        fontSize: fs(10),
        fontWeight: '900',
        letterSpacing: 0.5,
        marginTop: fs(4),
        textAlign: 'center',
      },
      section: {
        borderRadius: fs(16),
        paddingVertical: fs(16),
        paddingHorizontal: fs(16),
        width: '100%',
      },
      sectionTitle: {
        fontFamily: fontSport,
        fontSize: fs(12),
        fontWeight: '900',
        letterSpacing: 1.2,
        textAlign: 'center',
        marginBottom: fs(12),
      },
      breakdownRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: fs(12),
        width: '100%',
        paddingVertical: fs(10),
      },
      breakdownLabel: {
        fontFamily: fontSport,
        fontSize: fs(13),
        fontWeight: '900',
        letterSpacing: 0.5,
        textTransform: 'uppercase',
        flex: 0.36,
      },
      breakdownValue: {
        fontFamily: fontTitle,
        fontSize: fs(16),
        fontWeight: '900',
        lineHeight: fs(20),
        flex: 0.64,
        textAlign: 'right',
      },
      intervalLine: {
        fontFamily: fontSport,
        fontSize: fs(14),
        fontWeight: '900',
        lineHeight: fs(19),
        width: '100%',
        textAlign: 'center',
        paddingVertical: fs(8),
      },
      prRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: fs(6),
        justifyContent: 'center',
        width: '100%',
      },
      prPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: fs(5),
        borderRadius: 999,
        borderWidth: 1,
        paddingVertical: fs(5),
        paddingHorizontal: fs(10),
      },
      prText: {
        fontFamily: fontSport,
        fontSize: fs(10),
        fontWeight: '900',
        letterSpacing: 0.3,
      },
      footer: {
        fontFamily: fontSport,
        fontSize: fs(11),
        fontWeight: '800',
        letterSpacing: 0.8,
        textAlign: 'center',
        marginTop: fs(4),
      },
    });
  }, [cardWidth, scale]);

  const fs = (px: number) => Math.round(px * scale);

  return (
    <View
      ref={ref}
      collapsable={false}
      style={[styles.card, { backgroundColor: surface, borderColor: theme.border2 }]}
    >
      <View style={[styles.accentBar, { backgroundColor: accent }]} />

      {payload.athleteLabel ? (
        <Text style={[styles.meta, { color: theme.muted }]}>{payload.athleteLabel}</Text>
      ) : null}
      <Text style={[styles.meta, { color: theme.muted2 }]}>{payload.dateLabel}</Text>

      {payload.subline ? (
        <Text style={[styles.subline, { color: theme.muted }]} numberOfLines={2}>
          {payload.subline}
        </Text>
      ) : null}

      <View style={styles.heroRow}>
        {payload.heroStats.slice(0, 4).map((stat) => (
          <View key={stat.label} style={[styles.heroTile, { backgroundColor: panel }]}>
            <Text style={[styles.heroValue, { color: theme.text }]} numberOfLines={1} adjustsFontSizeToFit>
              {stat.unit ? `${stat.value} ${stat.unit}` : stat.value}
            </Text>
            <Text style={[styles.heroLabel, { color: theme.muted }]}>{stat.label}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.section, { backgroundColor: panel }]}>
        <Text style={[styles.sectionTitle, { color: accent }]}>BREAKDOWN</Text>
        {payload.breakdown.map((row, index) => (
          <View
            key={`${row.label}-${row.value}`}
            style={[
              styles.breakdownRow,
              index < payload.breakdown.length - 1 && { borderBottomColor: theme.border2, borderBottomWidth: 1 },
            ]}
          >
            <Text style={[styles.breakdownLabel, { color: theme.muted }]} numberOfLines={2}>
              {row.label}
            </Text>
            <Text
              style={[styles.breakdownValue, { color: row.highlight ? theme.red : theme.text }]}
              numberOfLines={2}
            >
              {row.value}
            </Text>
          </View>
        ))}
      </View>

      {payload.intervalLines?.length ? (
        <View style={[styles.section, { backgroundColor: panel }]}>
          <Text style={[styles.sectionTitle, { color: accent }]}>SPLITS</Text>
          {payload.intervalLines.map((line, index) => (
            <Text
              key={line}
              style={[
                styles.intervalLine,
                { color: theme.text },
                index < payload.intervalLines!.length - 1 && { borderBottomColor: theme.border2, borderBottomWidth: 1 },
              ]}
            >
              {line}
            </Text>
          ))}
        </View>
      ) : null}

      {payload.prLines?.length ? (
        <View style={styles.prRow}>
          {payload.prLines.map((line) => (
            <View key={line} style={[styles.prPill, { backgroundColor: theme.softRed, borderColor: theme.red }]}>
              <AppIcon name="trophy" size={fs(12)} color={theme.red} weight="semibold" />
              <Text style={[styles.prText, { color: theme.red }]}>{line}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={[styles.footer, { color: theme.muted2 }]}>coogfit.app · #CoogFit</Text>
    </View>
  );
});
