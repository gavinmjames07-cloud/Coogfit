import { Ionicons } from '@expo/vector-icons';
import { AppIcon } from '../ui/app-icon';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppPalette } from '@/context/WorkoutContext';
import { fontSport, fontTitle, typeLine, typeSize } from '../../constants/typography';
import { PublicAthleteProfile } from '../../utils/public-athlete-profile';

type Props = {
  visible: boolean;
  profile: PublicAthleteProfile | null;
  theme: AppPalette;
  localPhoto?: string | null;
  onClose: () => void;
};

function badgeIcon(name: string, color: string) {
  return <AppIcon name={name} size={20} color={color} weight="semibold" />;
}

export function PublicAthleteProfileModal({ visible, profile, theme, localPhoto, onClose }: Props) {
  const styles = makeStyles(theme);
  if (!profile) return null;

  const avatarUri = profile.avatarUrl || (profile.self ? localPhoto : null);
  const displayName = profile.self ? 'You' : profile.displayName;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            <View style={styles.headerRow}>
              <Text style={styles.headerLabel}>CAMPUS ATHLETE</Text>
              <Pressable onPress={onClose} hitSlop={12}>
                <Ionicons name="close" size={22} color={theme.muted} />
              </Pressable>
            </View>

            <View style={styles.hero}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.heroAvatar} />
              ) : (
                <View style={styles.heroAvatarFallback}>
                  <Text style={styles.heroAvatarText}>{profile.displayName[0]?.toUpperCase() || 'C'}</Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.heroName}>{displayName}</Text>
                <Text style={styles.heroTag}>{profile.tag}</Text>
                <Text style={styles.heroRank}>
                  {profile.rank ? `#${profile.rank} on campus` : 'Campus athlete'}
                </Text>
              </View>
            </View>

            <View style={styles.statsRow}>
              <StatCard styles={styles} label="Score" value={profile.score.toLocaleString()} />
              <StatCard styles={styles} label="Streak" value={`${profile.streak}d`} />
              <StatCard styles={styles} label="Miles" value={profile.runMiles.toFixed(1)} />
            </View>

            <View style={styles.metaRow}>
              <MetaPill styles={styles} text={`${profile.sessions} sessions`} />
              <MetaPill styles={styles} text={`+${profile.badgeBoost} badge boost`} />
            </View>

            <Text style={styles.sectionTitle}>BADGES EARNED</Text>
            {profile.unlockedBadges.length === 0 ? (
              <Text style={styles.emptyText}>No public badges yet. They appear after the athlete syncs workouts.</Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.badgeRow}>
                {profile.unlockedBadges.map((badge) => (
                  <View key={badge.id} style={styles.badgeCard}>
                    <View style={styles.badgeIcon}>{badgeIcon(badge.icon, theme.red)}</View>
                    <Text style={styles.badgeTitle}>{badge.title}</Text>
                    <Text style={styles.badgeDiff}>{badge.difficulty}</Text>
                    <Text style={styles.badgeBoost}>+{badge.boost}</Text>
                  </View>
                ))}
              </ScrollView>
            )}

            <Text style={styles.sectionTitle}>RECENT ACHIEVEMENTS</Text>
            {profile.recentAchievements.length === 0 ? (
              <Text style={styles.emptyText}>No recent highlights yet.</Text>
            ) : (
              profile.recentAchievements.map((item) => (
                <View key={item.id} style={styles.achievementRow}>
                  <View style={styles.achievementIcon}>
                    <Ionicons name="flash" size={16} color={theme.red} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.achievementTitle}>{item.title}</Text>
                    <Text style={styles.achievementSub}>{item.subtitle}</Text>
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function StatCard({ styles, label, value }: { styles: ReturnType<typeof makeStyles>; label: string; value: string }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function MetaPill({ styles, text }: { styles: ReturnType<typeof makeStyles>; text: string }) {
  return (
    <View style={styles.metaPill}>
      <Text style={styles.metaPillText}>{text}</Text>
    </View>
  );
}

function makeStyles(theme: AppPalette) {
  return StyleSheet.create({
    overlay: { flex: 1, backgroundColor: theme.bg },
    sheet: {
      flex: 1,
      backgroundColor: theme.bg,
      paddingTop: 54,
    },
    content: { paddingHorizontal: 18, paddingBottom: 40 },
    headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
    headerLabel: {
      color: theme.mode === 'cream' ? theme.red : theme.muted,
      fontFamily: fontSport,
      fontSize: typeSize(12),
      fontWeight: '900',
      letterSpacing: 2,
    },
    hero: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 },
    heroAvatar: { width: 78, height: 78, borderRadius: 24, borderWidth: 1.5, borderColor: theme.border2 },
    heroAvatarFallback: {
      width: 78,
      height: 78,
      borderRadius: 24,
      backgroundColor: theme.field2,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: theme.border2,
    },
    heroAvatarText: { color: theme.red, fontFamily: fontTitle, fontSize: typeSize(30), fontWeight: '900' },
    heroName: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(24), fontWeight: '900' },
    heroTag: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '800', marginTop: 4 },
    heroRank: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '700', marginTop: 4 },
    statsRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
    statCard: {
      flex: 1,
      backgroundColor: theme.field2,
      borderRadius: 18,
      padding: 14,
      borderWidth: 1,
      borderColor: theme.border2,
    },
    statValue: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(20), fontWeight: '900' },
    statLabel: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '800', marginTop: 4 },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 },
    metaPill: {
      backgroundColor: theme.softRed,
      borderRadius: 99,
      paddingVertical: 7,
      paddingHorizontal: 12,
    },
    metaPillText: { color: theme.text, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '800' },
    sectionTitle: {
      color: theme.mode === 'cream' ? theme.red : theme.muted,
      fontFamily: fontSport,
      fontSize: typeSize(12),
      fontWeight: '900',
      letterSpacing: 2,
      marginBottom: 10,
      marginTop: 4,
    },
    emptyText: {
      color: theme.muted,
      fontFamily: fontSport,
      fontSize: typeSize(13),
      fontWeight: '700',
      lineHeight: typeLine(19),
      marginBottom: 14,
    },
    badgeRow: { gap: 10, paddingBottom: 14 },
    badgeCard: {
      width: 132,
      minHeight: 132,
      backgroundColor: theme.field,
      borderRadius: 20,
      padding: 12,
      borderWidth: 1.25,
      borderColor: theme.border2,
    },
    badgeIcon: {
      width: 36,
      height: 36,
      borderRadius: 14,
      backgroundColor: theme.field2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(14), fontWeight: '900', marginTop: 10 },
    badgeDiff: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '800', marginTop: 4 },
    badgeBoost: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', marginTop: 8 },
    achievementRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    achievementIcon: {
      width: 34,
      height: 34,
      borderRadius: 12,
      backgroundColor: theme.field2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    achievementTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(15), fontWeight: '900' },
    achievementSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '700', marginTop: 3 },
  });
}
