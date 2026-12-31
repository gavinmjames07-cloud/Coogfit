import { AppIcon } from '@/components/ui/app-icon';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library/legacy';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Image, Modal, ScrollView, Platform, StyleSheet, Text, TouchableOpacity, View, Alert } from 'react-native';
import { tapHaptic } from '../../utils/haptics';
import { computeWeeklyGoalProgress, startOfWeek } from '../../utils/leaderboard-score';
import {
  createProgressPhotoId,
  persistProgressPhotoUri,
} from '../../utils/progress-photos';
import { computePrRecords, filterPrRecords, PR_FILTERS, PrFilter, PrRecord } from '../../utils/pr-records';
import { Badge, useWorkouts, Workout } from '@/context/WorkoutContext';
import { Atmosphere } from '../../components/ui/atmosphere';
import { AnimatedBarChart } from '@/components/ui/animated-bar-chart';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { ProgressRing } from '@/components/ui/progress-ring';
import { TabCrossfade } from '@/components/ui/tab-crossfade';
import { StatTile } from '@/components/ui/stat-tile';
import { SurfaceCard } from '@/components/ui/surface-card';
import { StaggeredFadeIn } from '@/components/ui/staggered-fade-in';
import { fontSport, fontTitle, typeSize, typeLine } from '@/constants/typography';
import { useTabScreenPadding } from '@/hooks/use-tab-screen-padding';
import { useTabScrollToTop } from '@/hooks/use-tab-scroll-to-top';

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
type ProgressTab = 'overview' | 'calendar' | 'badges' | 'prs';

function dateKey(date: string | Date) { return new Date(date).toDateString(); }
function formatDate(date: Date) { return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }
function formatPhotoDate(date: string) { return new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }
function parseExifDate(value?: string) {
  if (!value) return null;
  const raw = String(value).trim();
  const exifMatch = raw.match(/^(\d{4}):(\d{2}):(\d{2})(?:\s+(\d{2}):(\d{2}):(\d{2}))?/);
  if (exifMatch) {
    const [, year, month, day, hour = '12', minute = '00', second = '00'] = exifMatch;
    return new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second));
  }
  const isoDate = new Date(raw);
  return Number.isNaN(isoDate.getTime()) ? null : isoDate;
}
function findExifDate(exif: Record<string, any>) {
  const priorityKeys = ['DateTimeOriginal', 'DateTimeDigitized', 'DateTime', 'CreateDate', 'ModifyDate', 'CreationDate', 'creationDate'];
  for (const key of priorityKeys) {
    const parsed = parseExifDate(exif?.[key]);
    if (parsed && !Number.isNaN(parsed.getTime())) return parsed;
  }
  for (const value of Object.values(exif || {})) {
    if (typeof value === 'string') {
      const parsed = parseExifDate(value);
      if (parsed && !Number.isNaN(parsed.getTime())) return parsed;
    }
  }
  return null;
}
async function getPhotoTakenDate(asset: ImagePicker.ImagePickerAsset) {
  const assetId = (asset as any).assetId;

  if (assetId) {
    try {
      const permission = await MediaLibrary.requestPermissionsAsync();
      if (permission.granted) {
        const info = await MediaLibrary.getAssetInfoAsync(assetId);
        const created = (info as any).creationTime || (info as any).creationDate || (info as any).createdAt;
        if (created) {
          const createdDate = new Date(typeof created === 'number' ? created * (created < 10000000000 ? 1000 : 1) : created);
          if (!Number.isNaN(createdDate.getTime())) return createdDate.toISOString();
        }
      }
    } catch (error) {
      console.log('Photo metadata lookup failed:', error);
    }
  }

  const exif = (asset.exif || {}) as Record<string, any>;
  const exifDate = findExifDate(exif);
  if (exifDate) return exifDate.toISOString();

  const created = (asset as any).creationTime || (asset as any).creationDate || (asset as any).createdAt;
  if (created) {
    const createdDate = new Date(typeof created === 'number' ? created * (created < 10000000000 ? 1000 : 1) : created);
    if (!Number.isNaN(createdDate.getTime())) return createdDate.toISOString();
  }

  const modified = (asset as any).modificationTime || (asset as any).modificationDate;
  if (modified) {
    const modifiedDate = new Date(typeof modified === 'number' ? modified * (modified < 10000000000 ? 1000 : 1) : modified);
    if (!Number.isNaN(modifiedDate.getTime())) return modifiedDate.toISOString();
  }

  return new Date().toISOString();
}

export default function ProgressScreen() {
  const { workouts, weeklyGoal, schedule, favoriteWorkouts, badges, theme, progressPhotos, addProgressPhoto, deleteProgressPhoto, currentOwner } = useWorkouts();
  const styles = makeStyles(theme);
  const screenPadding = useTabScreenPadding();
  const scrollRef = useTabScrollToTop();
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [tab, setTab] = useState<ProgressTab>('overview');
  const [prFilter, setPrFilter] = useState<PrFilter>('all');
  const [weekAnchor, setWeekAnchor] = useState(() => startOfWeek().getTime());

  useFocusEffect(
    useCallback(() => {
      setWeekAnchor(startOfWeek().getTime());
      if (tabParam === 'badges' || tabParam === 'overview' || tabParam === 'calendar' || tabParam === 'prs') {
        setTab(tabParam);
      }
    }, [tabParam]),
  );
  const [selectedPhoto, setSelectedPhoto] = useState<{ uri: string; date: string } | null>(null);


  const [photoBusy, setPhotoBusy] = useState(false);

  async function pickProgressPhoto() {
    if (photoBusy) return;
    tapHaptic();
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'] as any,
      allowsEditing: false,
      exif: true,
      quality: 0.85,
    });

    if (result.canceled || !result.assets?.length) return;

    const asset = result.assets[0];
    const photoId = createProgressPhotoId();
    setPhotoBusy(true);
    try {
      const persistedUri = await persistProgressPhotoUri(currentOwner, photoId, asset.uri);
      addProgressPhoto({
        id: photoId,
        uri: persistedUri,
        date: await getPhotoTakenDate(asset),
      });
    } catch (error) {
      console.log('Progress photo save failed:', error);
      Alert.alert('Couldn’t save photo', 'Try choosing the image again.');
    } finally {
      setPhotoBusy(false);
    }
  }

  const data = useMemo(() => {
    const runWorkouts = workouts.filter((w) => w.type === 'run');
    const liftWorkouts = workouts.filter((w) => w.type === 'lift');
    const totalMiles = runWorkouts.reduce((sum, w) => sum + Number(w.distance || 0), 0);
    const weekly = computeWeeklyGoalProgress(workouts, weeklyGoal, new Date(weekAnchor));
    const selectedWorkouts = workouts.filter((w) => dateKey(w.date) === selectedDate.toDateString());
    return {
      runWorkouts,
      liftWorkouts,
      totalMiles,
      activeWeekDays: weekly.activeWeekDays,
      byDay: weekly.byDay,
      goalPercent: weekly.goalPercent,
      selectedWorkouts,
    };
  }, [workouts, selectedDate, weeklyGoal, weekAnchor]);

  const prRecords = useMemo(() => computePrRecords(workouts), [workouts]);
  const visiblePrs = useMemo(() => filterPrRecords(prRecords, prFilter), [prRecords, prFilter]);

  const monthDays = useMemo(() => {
    const start = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
    const end = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0);
    return Array.from({ length: end.getDate() }, (_, index) => new Date(start.getFullYear(), start.getMonth(), index + 1));
  }, [selectedDate]);

  const goalPercent = data.goalPercent;

  return (
    <>
    <View style={styles.container}>
      <View pointerEvents="none" style={styles.backdrop}>
        <Atmosphere variant={theme.mode === 'dark' ? 'dark' : 'light'} />
      </View>
      <View style={[styles.headerArea, { paddingTop: screenPadding.top }]}>
        <Text style={styles.label}>PROGRESS</Text>
        <Text style={styles.title}>Your Training</Text>
        <View style={styles.tabs}>{(['overview', 'calendar', 'badges', 'prs'] as ProgressTab[]).map((item) => <TouchableOpacity key={item} style={[styles.tab, tab === item && styles.activeTab]} onPress={() => { tapHaptic(); setTab(item); }}><Text style={[styles.tabText, tab === item && styles.activeTabText]}>{item === 'prs' ? 'PRs' : item.charAt(0).toUpperCase() + item.slice(1)}</Text></TouchableOpacity>)}</View>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scroller}
        contentContainerStyle={[styles.content, { paddingBottom: screenPadding.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <TabCrossfade activeKey={tab}>
        {tab === 'overview' && <>
          <StaggeredFadeIn index={0} resetKey={tab}>
          <View style={styles.heroCard}>
            <View>
              <Text style={styles.heroLabel}>WEEKLY GOAL</Text>
              <AnimatedNumber value={goalPercent} suffix="%" style={styles.heroValue} />
              <Text style={styles.heroSub}>{data.activeWeekDays.length}/{weeklyGoal} workout days completed</Text>
            </View>
            <ProgressRing progress={goalPercent / 100} color={theme.red} trackColor={theme.field} size={86} stroke={7}>
              <AppIcon name={goalPercent >= 100 ? 'trophy' : 'pulse'} size={30} color={theme.red} weight="semibold" />
            </ProgressRing>
          </View>
          </StaggeredFadeIn>
          <View style={styles.statsGrid}>
            <StatTile icon="dumbbell" value={workouts.length} label="Total" theme={theme} index={1} resetKey={tab} style={styles.statTileHalf} />
            <StatTile icon="cardio" value={data.totalMiles.toFixed(1)} label="Miles" theme={theme} index={2} resetKey={tab} style={styles.statTileHalf} />
            <StatTile icon="star" value={favoriteWorkouts.length} label="Favorites" theme={theme} index={3} resetKey={tab} style={styles.statTileHalf} />
            <StatTile icon="calendar" value={schedule.length} label="Scheduled" theme={theme} index={4} resetKey={tab} style={styles.statTileHalf} />
          </View>

          <StaggeredFadeIn index={5} resetKey={tab}>
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.cardTitle}>PHYSIQUE PROGRESS</Text>
                <Text style={styles.cardSubtle}>Swipe Your Visual Timeline</Text>
              </View>
              <TouchableOpacity style={styles.addPhotoPill} onPress={pickProgressPhoto}>
                <AppIcon name="add" size={15} color="white" weight="semibold" />
                <Text style={styles.addPhotoText}>Photo</Text>
              </TouchableOpacity>
            </View>

            {progressPhotos.length === 0 ? (
              <TouchableOpacity style={styles.emptyPhotoBox} onPress={pickProgressPhoto}>
                <AppIcon name="camera" size={34} color={theme.red} weight="medium" />
                <Text style={styles.emptyPhotoTitle}>Start Your Timeline</Text>
                <Text style={styles.emptyPhotoSub}>Add physique check-ins and compare changes over time.</Text>
              </TouchableOpacity>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photoTimeline}>
                {progressPhotos.map((photo, index) => (
                  <TouchableOpacity key={photo.id} style={styles.photoCard} onPress={() => { tapHaptic(); setSelectedPhoto({ uri: photo.uri, date: photo.date }); }}>
                    <Image source={{ uri: photo.uri }} style={styles.progressPhoto} />
                    <View style={styles.dateBadge}><Text style={styles.dateBadgeText}>{formatPhotoDate(photo.date)}</Text></View>
                    {index === 0 && <View style={styles.latestBadge}><Text style={styles.latestBadgeText}>LATEST</Text></View>}
                    <TouchableOpacity style={styles.deletePhotoButton} onPress={() => { tapHaptic(); deleteProgressPhoto(photo.id); }}>
                      <AppIcon name="close" size={14} color="white" weight="semibold" />
                    </TouchableOpacity>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
          </StaggeredFadeIn>
          <StaggeredFadeIn index={6} resetKey={tab}>
          <SurfaceCard theme={theme} variant="accent" style={styles.chartCard}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>WEEKLY CHART</Text>
              <Text style={styles.cardPill}>Live</Text>
            </View>
            <AnimatedBarChart values={data.byDay} labels={DAYS} theme={theme} />
          </SurfaceCard>
          </StaggeredFadeIn>
        </>}

        {tab === 'calendar' && (
          <StaggeredFadeIn index={0} resetKey={tab}>
          <View style={styles.card}><View style={styles.cardHeader}><Text style={styles.cardTitle}>CALENDAR</Text><Text style={styles.cardPill}>{selectedDate.toLocaleString('default', { month: 'short' })}</Text></View><View style={styles.calendarGrid}>{monthDays.map((day) => { const active = workouts.some((w) => dateKey(w.date) === day.toDateString()); const selected = day.toDateString() === selectedDate.toDateString(); const today = day.toDateString() === new Date().toDateString(); return <TouchableOpacity key={day.toISOString()} style={[styles.calendarDay, active && styles.calendarActive, selected && styles.calendarSelected, today && styles.calendarToday]} onPress={() => { tapHaptic(); setSelectedDate(day); }}><Text style={[styles.calendarText, active && styles.calendarTextActive]}>{day.getDate()}</Text>{active && <View style={styles.dot} />}</TouchableOpacity>; })}</View><View style={styles.selectedBox}><Text style={styles.selectedTitle}>{formatDate(selectedDate)}</Text>{data.selectedWorkouts.length === 0 ? <Text style={styles.emptyText}>No workouts logged on this day.</Text> : data.selectedWorkouts.map((workout, idx) => <MiniWorkout key={`${workout.date}-${idx}`} workout={workout} styles={styles} theme={theme} />)}</View></View>
          </StaggeredFadeIn>
        )}

        {tab === 'badges' && (
          <View style={styles.badgeGrid}>
            {badges.map((badge, badgeIndex) => (
              <StaggeredFadeIn key={badge.id} index={badgeIndex} resetKey={tab} style={styles.badgeGridTile}>
                <BadgeCard badge={badge} styles={styles} theme={theme} />
              </StaggeredFadeIn>
            ))}
          </View>
        )}

        {tab === 'prs' && <>
          {workouts.length === 0 ? (
            <StaggeredFadeIn index={0} resetKey={tab}>
              <View style={styles.emptyCard}>
                <AppIcon name="chart" size={38} color={theme.red} weight="semibold" />
                <Text style={styles.emptyTitle}>PRs Are Waiting</Text>
                <Text style={styles.emptyText}>Log lifts and cardio to unlock personal records, pace bests, volume peaks, and more.</Text>
              </View>
            </StaggeredFadeIn>
          ) : (
            <>
              <StaggeredFadeIn index={0} resetKey={`${tab}-${prFilter}`}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.prFilterRow}>
                {PR_FILTERS.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.prFilterPill, prFilter === item.id && styles.prFilterPillActive]}
                    onPress={() => { tapHaptic(); setPrFilter(item.id); }}
                  >
                    <Text style={[styles.prFilterText, prFilter === item.id && styles.prFilterTextActive]}>{item.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              </StaggeredFadeIn>
              <StaggeredFadeIn index={1} resetKey={`${tab}-${prFilter}`}>
              <View style={styles.prSummaryCard}>
                <AnimatedNumber value={visiblePrs.length} style={styles.prSummaryValue} />
                <Text style={styles.prSummaryLabel}>
                  {prFilter === 'all' ? 'Personal records tracked' : `${PR_FILTERS.find((f) => f.id === prFilter)?.label} records`}
                </Text>
              </View>
              </StaggeredFadeIn>
              {visiblePrs.length === 0 ? (
                <StaggeredFadeIn index={2} resetKey={`${tab}-${prFilter}`}>
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyTitle}>No Records In This Filter</Text>
                    <Text style={styles.emptyText}>Try another category or log more workouts.</Text>
                  </View>
                </StaggeredFadeIn>
              ) : (
                visiblePrs.map((item, prIndex) => (
                  <StaggeredFadeIn key={item.id} index={2 + prIndex} resetKey={`${tab}-${prFilter}`}>
                    <PrRecordCard record={item} styles={styles} theme={theme} />
                  </StaggeredFadeIn>
                ))
              )}
            </>
          )}
        </>}
        </TabCrossfade>
      </ScrollView>
    </View>
    <Modal visible={!!selectedPhoto} transparent animationType="fade" onRequestClose={() => setSelectedPhoto(null)}>
      <View style={styles.photoModalShade}>
        <View style={styles.photoModalCard}>
          {selectedPhoto && <Image source={{ uri: selectedPhoto.uri }} style={styles.largeProgressPhoto} />}
          <View style={styles.photoModalFooter}>
            <Text style={styles.photoModalDate}>{selectedPhoto ? formatPhotoDate(selectedPhoto.date) : ''}</Text>
            <TouchableOpacity style={styles.photoModalClose} onPress={() => setSelectedPhoto(null)}><Text style={styles.photoModalCloseText}>CLOSE</Text></TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
    </>
  );
}

function Icon({ type, size = 24, theme }: { type: string; size?: number; theme: any }) {
  return <AppIcon name={type} size={size} color={theme.red} weight="semibold" />;
}
function MiniWorkout({ workout, styles, theme }: { workout: Workout; styles: any; theme: any }) { const isRun = workout.type === 'run'; return <View style={styles.miniCard}><View style={styles.miniIcon}><Icon type={isRun ? 'run' : 'lift'} size={18} theme={theme} /></View><View><Text style={styles.miniTitle}>{isRun ? 'Cardio Session' : workout.exercise || 'Lift Session'}</Text><Text style={styles.miniSub}>{isRun ? `${workout.distance} miles • ${workout.time} min` : `${workout.sets || 0} sets x ${workout.reps || 0} reps${workout.weight ? ` • ${workout.weight} lb` : ''}`}</Text></View></View>; }
function PrRecordCard({ record, styles, theme }: { record: PrRecord; styles: any; theme: any }) {
  const accent = record.filter === 'cardio' ? theme.cougarBlue : theme.red;
  return (
    <View style={styles.bestCard}>
      <View style={[styles.bestIconCircle, { borderColor: accent }]}>
        <Icon type={record.icon} theme={{ ...theme, red: accent }} />
      </View>
      <View style={styles.bestText}>
        <Text style={styles.bestTitle}>{record.title}</Text>
        <Text style={styles.bestDate}>{record.detail}</Text>
      </View>
      <Text style={[styles.bestValue, { color: accent }]}>{record.value}</Text>
    </View>
  );
}
function BadgeCard({ badge, styles, theme }: { badge: Badge; styles: any; theme: any }) { return <View style={[styles.badgeCard, !badge.unlocked && styles.badgeLocked]}><View style={styles.badgeIcon}><Icon type={badge.icon} theme={theme} /></View><Text style={styles.badgeTitle}>{badge.title}</Text><Text style={styles.badgeSub}>{badge.subtitle}</Text><View style={styles.badgeTrack}><View style={[styles.badgeFill, { width: `${Math.round(badge.progress * 100)}%` }]} /></View><Text style={styles.badgeStatus}>{badge.unlocked ? `Unlocked • +${badge.boost}` : `${Math.round(badge.progress * 100)} • +${badge.boost}`}</Text></View>; }

const makeStyles = (theme: any) => {
  return StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, overflow: 'hidden' },

  container: { flex: 1, backgroundColor: theme.bg }, headerArea: { paddingHorizontal: 20, paddingBottom: 12 }, scroller: { flex: 1 }, content: { paddingHorizontal: 20, paddingTop: 4 }, label: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '900', letterSpacing: 3, marginBottom: 10, textTransform: 'uppercase' }, title: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(42), lineHeight: typeLine(46), fontWeight: '900', marginBottom: 18, textTransform: 'uppercase', letterSpacing: -1, textShadowColor: theme.mode === 'dark' ? 'rgba(255,56,92,0.22)' : 'rgba(200,16,46,0.10)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 10 }, tabs: { flexDirection: 'row', backgroundColor: theme.card2, borderRadius: 20, padding: 5, borderWidth: 1.25, borderColor: theme.border2, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.38 : 0.10, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 6 }, tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 15 }, activeTab: { backgroundColor: theme.red }, tabText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(12) }, activeTabText: { color: 'white' },
  heroCard: { borderTopRightRadius: 48, borderBottomLeftRadius: 40,  backgroundColor: theme.card2, borderRadius: 30, padding: 22, borderWidth: 1.25, borderColor: theme.border2, marginBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.44 : 0.14, shadowRadius: 26, shadowOffset: { width: 0, height: 16 }, elevation: 9 }, heroLabel: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 2, marginBottom: 8 }, heroValue: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(52), fontWeight: '900' }, heroSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(14), fontWeight: '700', marginTop: 2 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 16 },
  statTileHalf: { width: '47%', flex: 0, minHeight: 126 },
  chartCard: { marginBottom: 18, borderTopRightRadius: 48, borderBottomLeftRadius: 40 },
  card: { backgroundColor: theme.card2, borderRadius: 30, padding: 18, borderWidth: 1.25, borderColor: theme.border2, marginBottom: 18, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.42 : 0.12, shadowRadius: 26, shadowOffset: { width: 0, height: 16 }, elevation: 9 }, cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }, cardTitle: { color: theme.mode === 'cream' ? theme.red : theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 2, marginBottom: 14 }, cardSubtle: { color: theme.mode === 'cream' ? theme.red : theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '700', marginTop: -8, marginBottom: 8 }, cardPill: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', backgroundColor: theme.softRed, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 99 }, addPhotoPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: theme.red, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 99 }, addPhotoText: { color: 'white', fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900' }, emptyPhotoBox: { minHeight: 140, borderRadius: 24, backgroundColor: theme.mode === 'dark' ? '#0E0F16' : theme.card2, borderWidth: 1.25, borderColor: theme.border2, alignItems: 'center', justifyContent: 'center', padding: 18, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.46 : 0.12, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 7 }, emptyPhotoTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(18), fontWeight: '900', marginTop: 10, textTransform: 'uppercase' }, emptyPhotoSub: { color: theme.muted, fontFamily: fontSport, textAlign: 'center', fontSize: typeSize(13), fontWeight: '700', lineHeight: typeLine(19), marginTop: 6 }, photoTimeline: { gap: 12, paddingRight: 4 }, photoCard: { borderTopLeftRadius: 30, borderBottomRightRadius: 30,  width: 142, height: 182, borderRadius: 24, overflow: 'hidden', backgroundColor: theme.field2, borderWidth: 1.25, borderColor: theme.border2, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.44 : 0.14, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 7 }, progressPhoto: { width: '100%', height: '100%' }, dateBadge: { position: 'absolute', left: 10, bottom: 10, backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 999, paddingVertical: 5, paddingHorizontal: 9 }, dateBadgeText: { color: 'white', fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '900' }, latestBadge: { position: 'absolute', left: 10, top: 10, backgroundColor: theme.red, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 8 }, latestBadgeText: { color: 'white', fontFamily: fontSport, fontSize: typeSize(10), fontWeight: '900', letterSpacing: 1 }, deletePhotoButton: { position: 'absolute', right: 10, top: 10, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center' },
   photoModalShade: { flex: 1, backgroundColor: 'rgba(0,0,0,0.84)', justifyContent: 'center', padding: 18 }, photoModalCard: { backgroundColor: theme.mode === 'dark' ? '#161521' : theme.card2, borderRadius: 30, overflow: 'hidden', borderWidth: 1.5, borderColor: theme.border }, largeProgressPhoto: { width: '100%', height: 520, resizeMode: 'cover' }, photoModalFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 }, photoModalDate: { color: theme.text, fontFamily: fontTitle, fontWeight: '900', fontSize: typeSize(16) }, photoModalClose: { backgroundColor: theme.red, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 14 }, photoModalCloseText: { color: 'white', fontFamily: fontSport, fontWeight: '900' }, calendarGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, calendarDay: { width: 38, height: 42, borderRadius: 14, backgroundColor: theme.field, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' }, calendarActive: { backgroundColor: theme.red }, calendarSelected: { borderColor: theme.text, transform: [{ scale: 1.04 }] }, calendarToday: { borderColor: theme.muted }, calendarText: { color: theme.muted, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(13) }, calendarTextActive: { color: 'white' }, dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'white', marginTop: 2 }, selectedBox: { marginTop: 18, backgroundColor: theme.mode === 'dark' ? '#111114' : theme.field2, borderRadius: 22, padding: 16, borderWidth: 1.5, borderColor: theme.border }, selectedTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(17), fontWeight: '900', marginBottom: 10 }, emptyText: { color: theme.muted, fontFamily: fontSport, fontWeight: '700', lineHeight: typeLine(20) },
  miniCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.card, borderRadius: 18, padding: 14, marginBottom: 10, borderWidth: 1.5, borderColor: theme.border }, miniIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: theme.field, alignItems: 'center', justifyContent: 'center' }, miniTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(15), fontWeight: '900' }, miniSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700', marginTop: 5 }, emptyCard: { backgroundColor: theme.card, borderRadius: 30, padding: 24, alignItems: 'center', borderWidth: 1.5, borderColor: theme.border, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.34 : 0.12, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 6 },   emptyTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(21), fontWeight: '900', marginBottom: 6, marginTop: 12, textTransform: 'uppercase' },
  prFilterRow: { gap: 8, paddingBottom: 14, paddingRight: 8 },
  prFilterPill: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 999, backgroundColor: theme.field2, borderWidth: 1.25, borderColor: theme.border2 },
  prFilterPillActive: { backgroundColor: theme.red, borderColor: theme.red },
  prFilterText: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 0.6, textTransform: 'uppercase' },
  prFilterTextActive: { color: 'white' },
  prSummaryCard: { backgroundColor: theme.mode === 'dark' ? '#101014' : theme.field2, borderRadius: 22, padding: 16, borderWidth: 1.25, borderColor: theme.border2, marginBottom: 14, flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  prSummaryValue: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(34), fontWeight: '900' },
  prSummaryLabel: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '800', flex: 1 },
  bestCard: { borderTopLeftRadius: 36, borderBottomRightRadius: 30,  backgroundColor: theme.card, borderRadius: 24, padding: 16, borderWidth: 1.5, borderColor: theme.border, flexDirection: 'row', alignItems: 'center', marginBottom: 12 }, bestIconCircle: { width: 56, height: 56, borderRadius: 20, backgroundColor: theme.field, justifyContent: 'center', alignItems: 'center', marginRight: 14, borderWidth: 1.25, borderColor: theme.border2 }, bestText: { flex: 1 }, bestTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(17), fontWeight: '900' }, bestDate: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700', marginTop: 5 }, bestValue: { color: theme.red, fontFamily: fontTitle, fontSize: typeSize(18), fontWeight: '900' },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, badgeGridTile: { width: '48%' }, badgeCard: { borderTopRightRadius: 34, borderBottomLeftRadius: 34, width: '100%', backgroundColor: theme.card, borderRadius: 24, padding: 16, borderWidth: 1.5, borderColor: theme.border, minHeight: 180 }, badgeLocked: { opacity: 0.55 }, badgeIcon: { width: 46, height: 46, borderRadius: 16, backgroundColor: theme.field, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }, badgeTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(16), fontWeight: '900' }, badgeSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '700', marginTop: 6, minHeight: 34 }, badgeTrack: { height: 8, backgroundColor: theme.field, borderRadius: 99, overflow: 'hidden', marginTop: 12 }, badgeFill: { height: '100%', backgroundColor: theme.red }, badgeStatus: { color: theme.red, fontFamily: fontSport, fontWeight: '900', fontSize: typeSize(12), marginTop: 8 },
});
};
