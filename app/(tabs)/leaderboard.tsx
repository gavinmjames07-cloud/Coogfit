import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { AppIcon } from '@/components/ui/app-icon';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, AppState, Image, Platform, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { PressableScale } from '../../components/ui/pressable-scale';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { ListMotionRow } from '@/components/ui/list-motion-row';
import { StaggeredFadeIn } from '@/components/ui/staggered-fade-in';
import { TabCrossfade } from '@/components/ui/tab-crossfade';
import {
  commentOnFeedPost,
  createFeedPost,
  deleteFeedComment,
  deleteFeedPost,
  FeedPostRow,
  getFeedPosts,
  likeFeedPost,
  fetchLeaderboard,
  isFeedCoreConfigured,
  isFeedEngagementConfigured,
  isLeaderboardConfigured,
  LeaderboardRow,
} from '../../api';
import { PublicAthleteProfileModal } from '../../components/athlete/public-athlete-profile-modal';
import { readImageAsBase64 } from '../../utils/feed-image';
import {
  buildSelfPublicProfile,
  leaderboardRowToPublicProfile,
  PublicAthleteProfile,
} from '../../utils/public-athlete-profile';
import {
  loadFeedLikedPostIds,
  mergeLikedPosts,
  setFeedPostLiked,
  syncLikedCacheFromPosts,
} from '../../utils/feed-likes-cache';
import { syncFeedProfilePhoto } from '../../utils/feed-profile-sync';
import { tapHaptic } from '../../utils/haptics';
import { animateListInsert, animateListRemove } from '../../utils/layout-animation';
import {
  buildLeaderboardEntry,
  computeLeaderboardScore,
  currentLeaderboardBoardKey,
  currentLeaderboardMonthLabel,
  monthlyLeaderboardScope,
  SCORE_POINTS,
} from '../../utils/leaderboard-score';
import { useWorkouts } from '@/context/WorkoutContext';
import { Atmosphere } from '../../components/ui/atmosphere';
import { fontSport, fontTitle, typeSize, typeLine } from '@/constants/typography';
import { useTabScreenPadding } from '@/hooks/use-tab-screen-padding';
import { useTabScrollToTop } from '@/hooks/use-tab-scroll-to-top';

const FEED_STORAGE_KEY = 'coogfitDailyFeedPosts';
const DAY_MS = 24 * 60 * 60 * 1000;
type LeaderTab = 'rankings' | 'feed';
type FeedComment = {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  self?: boolean;
  avatarUrl?: string | null;
};
type FeedPost = {
  id: string;
  uri: string | null;
  author: string;
  caption: string;
  createdAt: string;
  expiresAt: string;
  userId?: string;
  self?: boolean;
  authorAvatarUrl?: string | null;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  comments: FeedComment[];
};

function resolveFeedAvatar(
  avatarUrl: string | null | undefined,
  self: boolean | undefined,
  localPhoto: string | null,
) {
  return avatarUrl || (self ? localPhoto : null);
}

function mapFeedRow(row: FeedPostRow, owner: string): FeedPost {
  return {
    id: row.postId,
    uri: row.imageUrl,
    author: row.userId === owner ? 'You' : row.displayName,
    caption: row.caption || '',
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    userId: row.userId,
    self: row.userId === owner,
    authorAvatarUrl: row.avatarUrl ?? null,
    likeCount: Number(row.likeCount ?? 0),
    commentCount: Number(row.commentCount ?? 0),
    likedByMe: Boolean(row.likedByMe),
    comments: (row.comments || []).map((c) => ({
      id: c.commentId,
      author: c.userId === owner ? 'You' : c.displayName,
      text: c.text,
      createdAt: c.createdAt,
      self: c.userId === owner,
      avatarUrl: c.avatarUrl ?? null,
    })),
  };
}
type RankRow = LeaderboardRow & { self?: boolean; rank: number };
function isFresh(post: FeedPost) { return new Date(post.expiresAt).getTime() > Date.now(); }
function formatFeedTime(date: string) {
  return new Date(date).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
function formatFeedDate(date = new Date()) {
  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}
function FeedAvatar({
  uri,
  name,
  styles,
  size = 'md',
}: {
  uri: string | null | undefined;
  name: string;
  styles: ReturnType<typeof makeStyles>;
  size?: 'md' | 'sm' | 'rank';
}) {
  const [broken, setBroken] = useState(false);
  const boxStyle =
    size === 'rank' ? styles.avatar : size === 'sm' ? styles.feedAvatarSm : styles.feedAvatar;
  const textStyle =
    size === 'rank' ? styles.avatarText : size === 'sm' ? styles.feedAvatarTextSm : styles.feedAvatarText;
  const imageStyle =
    size === 'rank' ? styles.avatarImage : size === 'sm' ? styles.feedAvatarImageSm : styles.feedAvatarImage;

  useEffect(() => {
    setBroken(false);
  }, [uri]);

  if (uri && !broken) {
    return (
      <View style={boxStyle}>
        <Image source={{ uri }} style={imageStyle} onError={() => setBroken(true)} />
      </View>
    );
  }
  return (
    <View style={boxStyle}>
      <Text style={textStyle}>{name[0]?.toUpperCase() || 'C'}</Text>
    </View>
  );
}

function hoursLeft(post: FeedPost) {
  return Math.max(0, Math.ceil((new Date(post.expiresAt).getTime() - Date.now()) / (60 * 60 * 1000)));
}

export default function LeaderboardScreen() {
  const { workouts, weeklyGoal, badges, theme, athleteProfile, profilePhoto, currentOwner, isSignedIn, coogCheckInDays, recordCoogCheckIn } = useWorkouts();
  const styles = makeStyles(theme);
  const screenPadding = useTabScreenPadding();
  const scrollRef = useTabScrollToTop();
  const [tab, setTab] = useState<LeaderTab>('rankings');
  const [feedPosts, setFeedPosts] = useState<FeedPost[]>([]);
  const [feedCaption, setFeedCaption] = useState('');
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedPosting, setFeedPosting] = useState(false);
  const [stagedFeedImageUri, setStagedFeedImageUri] = useState<string | null>(null);
  const [expandedCommentsId, setExpandedCommentsId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [feedActionId, setFeedActionId] = useState<string | null>(null);
  const [feedRefreshing, setFeedRefreshing] = useState(false);
  const feedLive = isFeedCoreConfigured();
  const feedEngagement = isFeedEngagementConfigured();
  const [remoteRows, setRemoteRows] = useState<LeaderboardRow[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<PublicAthleteProfile | null>(null);
  const [boardKey, setBoardKey] = useState(() => currentLeaderboardBoardKey());

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        setBoardKey(currentLeaderboardBoardKey());
      }
    });
    return () => subscription.remove();
  }, []);

  const monthLabel = useMemo(() => currentLeaderboardMonthLabel(), [boardKey]);

  const monthlyScope = useMemo(
    () => monthlyLeaderboardScope(workouts, coogCheckInDays, weeklyGoal, new Date()),
    [workouts, coogCheckInDays, weeklyGoal, boardKey],
  );

  const scoring = useMemo(
    () =>
      computeLeaderboardScore(
        monthlyScope.monthWorkouts,
        monthlyScope.monthBadges,
        monthlyScope.monthCheckIns,
        monthlyScope.reference,
      ),
    [monthlyScope],
  );

  const selfEntry = useMemo(() => {
    if (!isSignedIn) return null;
    const displayName =
      athleteProfile.name.trim() ||
      'You';
    return buildLeaderboardEntry({
      userId: currentOwner,
      displayName,
      workouts,
      weeklyGoal,
      checkInDays: coogCheckInDays,
    });
  }, [isSignedIn, currentOwner, athleteProfile.name, workouts, weeklyGoal, coogCheckInDays, boardKey]);

  const loadLeaderboard = useCallback(async () => {
    if (!isLeaderboardConfigured()) {
      setRemoteRows([]);
      setLeaderboardError(null);
      return;
    }

    const activeBoardKey = currentLeaderboardBoardKey();
    setBoardKey(activeBoardKey);
    setLeaderboardLoading(true);
    setLeaderboardError(null);
    try {
      const rows = await fetchLeaderboard(50, activeBoardKey);
      setRemoteRows(rows);
    } catch (error) {
      console.log('Leaderboard load failed:', error);
      setLeaderboardError(error instanceof Error ? error.message : 'Could not load campus rankings');
      setRemoteRows([]);
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (tab === 'rankings') loadLeaderboard();
    }, [tab, loadLeaderboard]),
  );

  const loadFeed = useCallback(async () => {
    if (feedLive) {
      setFeedError(null);
      try {
        const rows = await getFeedPosts({
          limit: 30,
          includeComments: feedEngagement,
          viewerUserId: isSignedIn ? currentOwner : undefined,
        });
        const mapped = rows.map((row) => mapFeedRow(row, currentOwner));
        const likedIds = await loadFeedLikedPostIds(currentOwner);
        const merged = mergeLikedPosts(mapped, likedIds);
        await syncLikedCacheFromPosts(currentOwner, merged);
        setFeedPosts(merged);
      } catch (error) {
        console.log('Feed load failed:', error);
        const message = error instanceof Error ? error.message : 'Could not load campus feed';
        setFeedError(
          message.includes('404')
            ? 'Campus feed API not deployed yet. Add feed routes in API Gateway (see backend/feed/README.md).'
            : message,
        );
        setFeedPosts([]);
      }
      return;
    }

    const saved = await AsyncStorage.getItem(FEED_STORAGE_KEY);
    if (!saved) {
      setFeedPosts([]);
      setFeedError(null);
      return;
    }
    const parsed: FeedPost[] = JSON.parse(saved).map((p: FeedPost) => ({
      ...p,
      likeCount: p.likeCount ?? 0,
      commentCount: p.commentCount ?? 0,
      likedByMe: p.likedByMe ?? false,
      comments: p.comments ?? [],
    }));
    const likedIds = await loadFeedLikedPostIds(currentOwner);
    setFeedPosts(mergeLikedPosts(parsed, likedIds).filter(isFresh));
    setFeedError(null);
  }, [feedLive, feedEngagement, currentOwner, isSignedIn]);

  const refreshFeed = useCallback(async () => {
    setFeedRefreshing(true);
    setFeedLoading(true);
    try {
      await loadFeed();
    } finally {
      setFeedLoading(false);
      setFeedRefreshing(false);
    }
  }, [loadFeed]);

  useFocusEffect(
    useCallback(() => {
      if (tab !== 'feed') return;
      setFeedLoading(true);
      loadFeed().finally(() => setFeedLoading(false));
    }, [tab, loadFeed]),
  );

  useFocusEffect(
    useCallback(() => {
      if (feedLive) return;
      AsyncStorage.setItem(FEED_STORAGE_KEY, JSON.stringify(feedPosts.filter(isFresh)));
    }, [feedPosts, feedLive]),
  );

  async function publishFeedPost(caption: string, imageUri: string | null) {
    const trimmedCaption = caption.trim();

    if (!imageUri && !trimmedCaption) {
      Alert.alert('Add a check-in', 'Add a photo or write a caption.');
      return;
    }

    if (feedLive) {
      setFeedPosting(true);
      try {
        const imageBase64 = imageUri ? await readImageAsBase64(imageUri) : null;
        if (imageUri && !imageBase64) {
          throw new Error('Could not read the photo. Try choosing it again or post with caption only.');
        }
        const displayName = athleteProfile.name.trim() || 'Coog Athlete';
        if (profilePhoto) {
          await syncFeedProfilePhoto({
            userId: currentOwner,
            displayName,
            photoUri: profilePhoto,
          }).catch((err) => console.warn('[CoogFit] Feed profile sync:', err));
        }
        await createFeedPost({
          userId: currentOwner,
          displayName,
          caption: trimmedCaption,
          imageBase64,
        });
        recordCoogCheckIn();
        setFeedCaption('');
        setStagedFeedImageUri(null);
        await loadFeed();
      } catch (error) {
        Alert.alert('Post failed', error instanceof Error ? error.message : 'Could not post to feed');
      } finally {
        setFeedPosting(false);
      }
      return;
    }

    const now = new Date();
    const post: FeedPost = {
      id: `${Date.now()}`,
      uri: imageUri,
      author: 'You',
      caption: trimmedCaption,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + DAY_MS).toISOString(),
      self: true,
      authorAvatarUrl: profilePhoto,
      likeCount: 0,
      commentCount: 0,
      likedByMe: false,
      comments: [],
    };
    animateListInsert();
    setFeedPosts((prev) => [post, ...prev.filter(isFresh)]);
    recordCoogCheckIn(now);
    setFeedCaption('');
    setStagedFeedImageUri(null);
  }

  async function pickFeedPhoto() {
    tapHaptic();
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'] as any,
      allowsEditing: true,
      quality: 0.8,
    });
    if (!result.canceled && result.assets?.length) {
      setStagedFeedImageUri(result.assets[0].uri);
    }
  }

  async function submitFeedCheckIn() {
    tapHaptic();

    if (feedLive && !isSignedIn) {
      Alert.alert('Sign in required', 'Sign in to post to the campus daily feed.');
      return;
    }

    const caption = feedCaption.trim();
    await publishFeedPost(caption, stagedFeedImageUri);
  }

  async function toggleLike(post: FeedPost) {
    tapHaptic();
    if (feedLive) {
      if (!feedEngagement) return;
      if (!isSignedIn) {
        Alert.alert('Sign in required', 'Sign in to like campus feed posts.');
        return;
      }
      setFeedActionId(post.id);
      try {
        const result = await likeFeedPost(post.id, currentOwner);
        await setFeedPostLiked(currentOwner, post.id, result.liked);
        setFeedPosts((prev) =>
          prev.map((p) =>
            p.id === post.id
              ? { ...p, likedByMe: result.liked, likeCount: result.likeCount }
              : p,
          ),
        );
      } catch (error) {
        Alert.alert('Like failed', error instanceof Error ? error.message : 'Could not update like');
      } finally {
        setFeedActionId(null);
      }
      return;
    }

    setFeedPosts((prev) =>
      prev.map((p) => {
        if (p.id !== post.id) return p;
        const liked = !p.likedByMe;
        void setFeedPostLiked(currentOwner, post.id, liked);
        return {
          ...p,
          likedByMe: liked,
          likeCount: Math.max(0, p.likeCount + (liked ? 1 : -1)),
        };
      }),
    );
  }

  async function removeFeedComment(post: FeedPost, comment: FeedComment) {
    if (feedLive && feedEngagement && isSignedIn) {
      setFeedActionId(post.id);
      try {
        const result = await deleteFeedComment(post.id, comment.id, currentOwner);
        setFeedPosts((prev) =>
          prev.map((p) => {
            if (p.id !== post.id) return p;
            return {
              ...p,
              commentCount: result.commentCount,
              comments: p.comments.filter((c) => c.id !== comment.id),
            };
          }),
        );
      } catch (error) {
        Alert.alert('Delete failed', error instanceof Error ? error.message : 'Could not delete comment');
      } finally {
        setFeedActionId(null);
      }
      return;
    }

    setFeedPosts((prev) =>
      prev.map((p) => {
        if (p.id !== post.id) return p;
        return {
          ...p,
          commentCount: Math.max(0, p.commentCount - 1),
          comments: p.comments.filter((c) => c.id !== comment.id),
        };
      }),
    );
  }

  async function submitComment(post: FeedPost) {
    const text = (commentDrafts[post.id] || '').trim();
    if (!text) return;

    if (feedLive) {
      if (!feedEngagement) return;
      if (!isSignedIn) {
        Alert.alert('Sign in required', 'Sign in to comment on the campus feed.');
        return;
      }
      setFeedActionId(post.id);
      try {
        const displayName = athleteProfile.name.trim() || 'Coog Athlete';
        if (profilePhoto) {
          await syncFeedProfilePhoto({
            userId: currentOwner,
            displayName,
            photoUri: profilePhoto,
          }).catch((err) => console.warn('[CoogFit] Feed profile sync:', err));
        }
        const result = await commentOnFeedPost({
          postId: post.id,
          userId: currentOwner,
          displayName,
          text,
        });
        const comment = result.comment;
        setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
        setFeedPosts((prev) =>
          prev.map((p) => {
            if (p.id !== post.id) return p;
            const nextComments = comment
              ? [
                  ...p.comments,
                  {
                    id: comment.commentId,
                    author: 'You',
                    text: comment.text,
                    createdAt: comment.createdAt,
                    self: true,
                    avatarUrl: comment.avatarUrl ?? profilePhoto ?? null,
                  },
                ]
              : p.comments;
            return {
              ...p,
              commentCount: result.commentCount,
              comments: nextComments,
            };
          }),
        );
      } catch (error) {
        Alert.alert('Comment failed', error instanceof Error ? error.message : 'Could not post comment');
      } finally {
        setFeedActionId(null);
      }
      return;
    }

    const now = new Date().toISOString();
    setFeedPosts((prev) =>
      prev.map((p) => {
        if (p.id !== post.id) return p;
        return {
          ...p,
          commentCount: p.commentCount + 1,
          comments: [
            ...p.comments,
            { id: `${Date.now()}`, author: 'You', text, createdAt: now, self: true },
          ],
        };
      }),
    );
    setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
  }

  function removeFeedPost(id: string) {
    Alert.alert('Remove feed post?', 'This removes your check-in from the feed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          if (feedLive && isSignedIn) {
            try {
              await deleteFeedPost(id, currentOwner);
              await loadFeed();
            } catch (error) {
              Alert.alert('Remove failed', error instanceof Error ? error.message : 'Could not remove post');
            }
            return;
          }
          animateListRemove();
          setFeedPosts((prev) => prev.filter((post) => post.id !== id));
        },
      },
    ]);
  }

  const rows = useMemo<RankRow[]>(() => {
    const merged = new Map<string, LeaderboardRow>();

    for (const row of remoteRows) {
      if (row.userId) merged.set(row.userId, row);
    }

    if (isSignedIn && selfEntry) {
      const prior = merged.get(selfEntry.userId);
      merged.set(selfEntry.userId, {
        ...prior,
        userId: selfEntry.userId,
        displayName: selfEntry.displayName,
        score: selfEntry.score,
        tag: selfEntry.tag,
        metric: selfEntry.metric,
        runMiles: selfEntry.runMiles,
        streak: selfEntry.streak,
        sessions: selfEntry.sessions,
        checkIns: selfEntry.checkIns,
        badgeBoost: selfEntry.badgeBoost,
        avatarUrl: profilePhoto || prior?.avatarUrl || null,
      });
    }

    return [...merged.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, 50)
      .map((row, index) => ({
        ...row,
        rank: index + 1,
        self: isSignedIn && row.userId === currentOwner,
      }));
  }, [remoteRows, isSignedIn, selfEntry, currentOwner, profilePhoto]);

  const unlockedBadges = badges.filter((badge) => badge.unlocked);
  const you = rows.find((row) => row.self) || (isSignedIn && selfEntry
    ? {
        userId: selfEntry.userId,
        displayName: selfEntry.displayName,
        score: selfEntry.score,
        tag: selfEntry.tag,
        metric: selfEntry.metric,
        rank: rows.length + 1,
        self: true,
      }
    : null);
  const freshPosts = feedPosts.filter(isFresh);
  const boardLive = isLeaderboardConfigured();

  function openAthleteProfile(row: RankRow) {
    tapHaptic();
    if (row.self && isSignedIn) {
      setSelectedProfile(
        buildSelfPublicProfile({
          userId: row.userId,
          displayName: row.displayName,
          avatarUrl: profilePhoto || row.avatarUrl || null,
          score: row.score,
          rank: row.rank,
          tag: row.tag,
          metric: row.metric,
          streak: Number(row.streak ?? 0),
          runMiles: Number(row.runMiles ?? 0),
          sessions: Number(row.sessions ?? 0),
          badgeBoost: Number(row.badgeBoost ?? 0),
          workouts,
          weeklyGoal,
          checkInDays: coogCheckInDays,
        }),
      );
      return;
    }

    setSelectedProfile(leaderboardRowToPublicProfile(row));
  }

  return (
    <>
    <ScrollView
      ref={scrollRef}
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingTop: screenPadding.top, paddingBottom: screenPadding.bottom }]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        tab === 'feed' && feedLive ? (
          <RefreshControl refreshing={feedRefreshing} onRefresh={refreshFeed} tintColor={theme.red} />
        ) : undefined
      }
    >
      <View pointerEvents="none" style={styles.backdrop}>
        <Atmosphere variant={theme.mode === 'dark' ? 'dark' : 'light'} />
      </View>
      <Text style={styles.label}>{tab === 'feed' ? 'DAILY FEED' : 'LEADERBOARD'}</Text>
      <Text style={styles.title}>{tab === 'feed' ? 'COOG CHECK-IN' : 'Campus rankings'}</Text>
      {tab === 'feed' ? (
        <Text style={styles.feedHeaderSub}>See what your Coog community is working on today.</Text>
      ) : (
        <Text style={styles.feedHeaderSub}>{monthLabel} board</Text>
      )}

      <View style={styles.segment}>
        <TouchableOpacity style={[styles.segmentBtn, tab === 'rankings' && styles.segmentActive]} onPress={() => { tapHaptic(); setTab('rankings'); }}>
          <Text style={[styles.segmentText, tab === 'rankings' && styles.segmentTextActive]}>RANKINGS</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.segmentBtn, tab === 'feed' && styles.segmentActive]} onPress={() => { tapHaptic(); setTab('feed'); }}>
          <Text style={[styles.segmentText, tab === 'feed' && styles.segmentTextActive]}>DAILY FEED</Text>
        </TouchableOpacity>
      </View>

      <TabCrossfade activeKey={tab}>
      {tab === 'rankings' ? (
        <>
          {!isSignedIn ? (
            <View style={styles.emptyCard}>
              <Ionicons name="person-circle-outline" size={38} color={theme.red} />
              <Text style={styles.emptyTitle}>Sign In To Rank</Text>
              <Text style={styles.emptyText}>Campus rankings only include signed-up CoogFit athletes. Create an account in Settings to join the live board.</Text>
              <PressableScale style={styles.postButton} contentStyle={styles.postButtonContent} onPress={() => { tapHaptic(); router.push('/settings'); }}>
                <Text style={styles.postButtonText}>GO TO SETTINGS</Text>
              </PressableScale>
            </View>
          ) : (
            <>
          <StaggeredFadeIn index={0} resetKey="rankings">
          <View style={styles.heroCard}>
            <View style={styles.heroIcon}><Ionicons name="trophy" size={34} color={theme.red} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroLabel}>{monthLabel.toUpperCase()} RANK</Text>
              {you ? (
                <View style={styles.heroRankRow}>
                  <Text style={styles.heroTitle}>#</Text>
                  <AnimatedNumber value={you.rank} style={styles.heroTitle} />
                </View>
              ) : (
                <Text style={styles.heroTitle}>—</Text>
              )}
              <AnimatedNumber
                value={you?.score ?? scoring.score}
                formatter={(n) => `${Math.round(n).toLocaleString()} pts this month`}
                style={styles.heroSub}
              />
            </View>
          </View>
          </StaggeredFadeIn>

          <View style={styles.statsGrid}>
            <Stat
              styles={styles}
              theme={theme}
              icon="dumbbell"
              points={Math.round(scoring.workoutPoints)}
              label="Workouts"
              sub={`${scoring.liftSessions} lift • ${scoring.runSessions} cardio logged`}
              index={1}
              resetKey="rankings"
            />
            <Stat
              styles={styles}
              theme={theme}
              icon="flame"
              points={Math.round(scoring.streakPoints)}
              label="Streak"
              sub={`${scoring.streak} day${scoring.streak === 1 ? '' : 's'} active`}
              index={2}
              resetKey="rankings"
            />
            <Stat
              styles={styles}
              theme={theme}
              icon="camera"
              points={Math.round(scoring.checkInPoints)}
              label="Check-ins"
              sub={`${scoring.checkIns} post${scoring.checkIns === 1 ? '' : 's'} this month`}
              index={3}
              resetKey="rankings"
            />
            <Stat
              styles={styles}
              theme={theme}
              icon="medal"
              points={scoring.badgeBoost}
              label="Badges"
              sub="Unlocked this month"
              signed
              index={4}
              resetKey="rankings"
            />
          </View>

          <StaggeredFadeIn index={5} resetKey="rankings">
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>COOGFIT CAMPUS BOARD</Text>
              <Text style={styles.pill}>{boardLive ? (leaderboardLoading ? 'Syncing…' : 'Live') : 'Local preview'}</Text>
            </View>
            {!boardLive && (
              <Text style={styles.boardHint}>Add leaderboard API URLs to enable live rankings from signed-up users. See backend/leaderboard/README.md.</Text>
            )}
            {leaderboardError ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{leaderboardError}</Text>
                <TouchableOpacity onPress={() => { tapHaptic(); loadLeaderboard(); }}>
                  <Text style={styles.retryText}>TRY AGAIN</Text>
                </TouchableOpacity>
              </View>
            ) : rows.length === 0 && !leaderboardLoading ? (
              <Text style={styles.emptyText}>No athletes on the board yet. Log workouts and sync — you may be the first Coog on campus.</Text>
            ) : (
              rows.map((row, rowIndex) => (
                <StaggeredFadeIn key={row.userId} index={6 + rowIndex} resetKey="rankings">
                <PressableScale
                  style={[styles.rankRowShell, row.self && styles.selfRow]}
                  contentStyle={styles.rankRow}
                  onPress={() => openAthleteProfile(row)}
                >
                  <View style={styles.rankLeading}>
                    <View style={[styles.rankBadge, row.rank === 1 && styles.goldBadge]}>
                      <Text style={styles.rankText}>{row.rank}</Text>
                    </View>
                    <FeedAvatar
                      uri={resolveFeedAvatar(row.avatarUrl, row.self, profilePhoto)}
                      name={row.displayName}
                      styles={styles}
                      size="rank"
                    />
                  </View>
                  <View style={styles.rankBody}>
                    <Text style={styles.rowName} numberOfLines={1}>
                      {row.self ? 'You' : row.displayName}
                    </Text>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {row.tag} • {row.metric}
                    </Text>
                  </View>
                  <View style={styles.rankTrail}>
                    <Text style={styles.score}>{row.score.toLocaleString()}</Text>
                    <Ionicons name="chevron-forward" size={14} color={theme.muted} style={styles.rankChevron} />
                  </View>
                </PressableScale>
                </StaggeredFadeIn>
              ))
            )}
          </View>
          </StaggeredFadeIn>
            </>
          )}

          {isSignedIn && (
          <>
          <StaggeredFadeIn index={7} resetKey="rankings">
          <View style={styles.card}>
            <Text style={styles.cardTitle}>POINT FORMULA</Text>
            <Info styles={styles} theme={theme} icon="dumbbell" title="Workouts weigh the most" sub={`Each lift or cardio session is worth ${SCORE_POINTS.workoutSession} pts — same weight for both.`} />
            <Info styles={styles} theme={theme} icon="fire" title="Streak comes second" sub={`Every consecutive training day adds ${SCORE_POINTS.streakDay} pts.`} />
            <Info styles={styles} theme={theme} icon="camera" title="Daily Coog check-ins" sub={`Post on the campus feed once per day for ${SCORE_POINTS.checkInDay} pts.`} />
            <Info styles={styles} theme={theme} icon="medal" title="Badges by difficulty" sub="Bronze +25 · Silver +75 · Gold +150 · Elite +300" />
            <Info styles={styles} theme={theme} icon="flash" title="Monthly reset" sub="Scores use this month only. The board clears and restarts on the 1st." />
          </View>
          </StaggeredFadeIn>

          <StaggeredFadeIn index={8} resetKey="rankings">
          <View style={styles.card}>
            <View style={styles.cardHeader}><Text style={styles.cardTitle}>BADGE BOOSTS</Text><Text style={styles.pill}>{unlockedBadges.length}/{badges.length}</Text></View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.badgeScroller}>
              {badges.map((badge) => <BadgeBoostCard key={badge.id} badge={badge} styles={styles} theme={theme} />)}
            </ScrollView>
          </View>
          </StaggeredFadeIn>
          </>
          )}
        </>
      ) : (
        <>
          <StaggeredFadeIn index={0} resetKey="feed">
          <View style={styles.feedTodayStrip}>
            <View style={styles.feedTodayBadge}>
              <Ionicons name="sunny-outline" size={18} color={theme.red} />
              <Text style={styles.feedTodayLabel}>Today</Text>
            </View>
            <Text style={styles.feedTodayDate}>{formatFeedDate()}</Text>
            <Text style={styles.feedTodayHint}>· fades in 24h</Text>
          </View>
          </StaggeredFadeIn>

          <StaggeredFadeIn index={1} resetKey="feed">
          <View style={styles.feedComposer}>
            {feedLive && !isSignedIn ? (
              <View style={styles.feedSignInCard}>
                <Text style={styles.feedSignInTitle}>Sign In To Post</Text>
                <Text style={styles.feedSignInSub}>
                  The campus feed is shared across all devices. Sign in to post; pull down to refresh posts from everyone.
                </Text>
                <TouchableOpacity
                  style={styles.feedSignInBtn}
                  onPress={() => {
                    tapHaptic();
                    router.push('/(tabs)/settings');
                  }}
                >
                  <Text style={styles.feedSignInBtnText}>GO TO SETTINGS</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <Text style={styles.composerLabel}>YOUR CHECK-IN</Text>
                <PressableScale
                  style={[styles.feedPhotoDropZone, feedPosting && { opacity: 0.7 }]}
                  onPress={pickFeedPhoto}
                  disabled={feedPosting}
                >
                  {stagedFeedImageUri ? (
                    <>
                      <Image source={{ uri: stagedFeedImageUri }} style={styles.feedPhotoDropImage} />
                      <View style={styles.feedPhotoDropOverlay} />
                      <View style={styles.feedPhotoDropChangeRow}>
                        <Ionicons name="camera-outline" size={18} color="white" />
                        <Text style={styles.feedPhotoDropChangeText}>Tap To Change Photo</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.feedPhotoRemove}
                        onPress={(event) => {
                          event.stopPropagation?.();
                          tapHaptic();
                          setStagedFeedImageUri(null);
                        }}
                      >
                        <Ionicons name="close" size={16} color="white" />
                      </TouchableOpacity>
                    </>
                  ) : (
                    <View style={styles.feedPhotoDropEmpty}>
                      <FeedCameraButton styles={styles} theme={theme} />
                      <Text style={styles.feedPhotoDropTitle}>Add A Gym Photo</Text>
                      <Text style={styles.feedPhotoDropSub}>Tap to open your library — or post with caption only below.</Text>
                      <View style={styles.feedPhotoDropChipRow}>
                        <View style={styles.feedPhotoDropChip}>
                          <AppIcon name="dumbbell" size={14} color={theme.red} weight="semibold" />
                          <Text style={styles.feedPhotoDropChipText}>Lift</Text>
                        </View>
                        <View style={styles.feedPhotoDropChip}>
                          <AppIcon name="walk" size={14} color={theme.red} weight="semibold" />
                          <Text style={styles.feedPhotoDropChipText}>Cardio</Text>
                        </View>
                        <View style={styles.feedPhotoDropChip}>
                          <AppIcon name="people" size={14} color={theme.red} weight="semibold" />
                          <Text style={styles.feedPhotoDropChipText}>Campus</Text>
                        </View>
                      </View>
                    </View>
                  )}
                </PressableScale>
                <TextInput
                  style={styles.captionInput}
                  placeholder="Add a caption (optional)"
                  placeholderTextColor={theme.muted}
                  value={feedCaption}
                  onChangeText={setFeedCaption}
                  editable={!feedPosting}
                  multiline
                />
                <PressableScale
                  style={[styles.postButton, styles.feedSubmitBtn, feedPosting && { opacity: 0.7 }]}
                  contentStyle={styles.postButtonContent}
                  onPress={submitFeedCheckIn}
                  disabled={feedPosting}
                >
                  <Ionicons name="send" size={18} color="white" />
                  <Text style={styles.postButtonText}>{feedPosting ? 'POSTING…' : 'POST CHECK-IN'}</Text>
                </PressableScale>
              </>
            )}
            {feedLive ? (
              <Text style={styles.feedStatusLine}>
                Campus feed · synced for all Coogs · pull to refresh · posts expire in 24h
                {!feedEngagement ? ' · likes/comments need extra API routes' : ''}
              </Text>
            ) : (
              <Text style={styles.feedStatusLine}>Demo mode on this device only — set feed URLs in .env for shared feed</Text>
            )}
          </View>
          </StaggeredFadeIn>

          {feedLoading ? (
            <Text style={styles.feedStatusLine}>Loading campus feed…</Text>
          ) : feedError ? (
            <StaggeredFadeIn index={2} resetKey="feed">
              <View style={styles.feedErrorCard}>
                <Text style={styles.feedErrorText}>{feedError}</Text>
                <TouchableOpacity onPress={() => { tapHaptic(); refreshFeed(); }}>
                  <Text style={styles.feedRetryText}>TAP TO RETRY</Text>
                </TouchableOpacity>
              </View>
            </StaggeredFadeIn>
          ) : freshPosts.length === 0 ? (
            <StaggeredFadeIn index={2} resetKey="feed">
              <View style={styles.emptyFeedCard}>
                <View style={styles.emptyFeedIcon}>
                  <Ionicons name="camera-outline" size={32} color={theme.red} />
                </View>
                <Text style={styles.emptyFeedTitle}>The Feed Is Quiet</Text>
                <Text style={styles.emptyFeedSub}>Share a gym moment — photo, caption, or both. Your Coogs will see it here.</Text>
              </View>
            </StaggeredFadeIn>
          ) : (
            freshPosts.map((post, postIndex) => (
              <StaggeredFadeIn key={post.id} index={2 + postIndex} resetKey="feed">
              <ListMotionRow itemKey={post.id}>
              <View style={styles.feedCard}>
                <View style={styles.feedMedia}>
                  {post.uri ? (
                    <Image source={{ uri: post.uri }} style={styles.feedImage} />
                  ) : (
                    <View style={[styles.feedImage, styles.feedImagePlaceholder]}>
                      <Ionicons name="barbell-outline" size={42} color={theme.red} />
                    </View>
                  )}
                  {post.self && (
                    <TouchableOpacity style={styles.feedDelete} onPress={() => removeFeedPost(post.id)}>
                      <Ionicons name="close" size={16} color="white" />
                    </TouchableOpacity>
                  )}
                </View>
                <View style={styles.feedCardBody}>
                  <View style={styles.feedAuthorRow}>
                    <FeedAvatar
                      uri={resolveFeedAvatar(post.authorAvatarUrl, post.self, profilePhoto)}
                      name={post.author}
                      styles={styles}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.feedAuthor}>{post.author}</Text>
                      <Text style={styles.feedTime}>
                        {formatFeedTime(post.createdAt)} · {hoursLeft(post)}h left
                      </Text>
                    </View>
                  </View>
                  {!!post.caption.trim() && (
                    <Text style={styles.feedCaption} numberOfLines={4}>
                      {post.caption}
                    </Text>
                  )}
                  {(!feedLive || feedEngagement) && (
                    <View style={styles.feedActions}>
                      <TouchableOpacity
                        style={styles.feedActionBtn}
                        onPress={() => toggleLike(post)}
                        disabled={feedActionId === post.id || (feedLive && !isSignedIn)}
                      >
                        <Ionicons
                          name={post.likedByMe ? 'heart' : 'heart-outline'}
                          size={22}
                          color={post.likedByMe ? theme.red : theme.muted}
                        />
                        <Text style={[styles.feedActionText, post.likedByMe && styles.feedActionTextActive]}>
                          {post.likeCount}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.feedActionBtn}
                        onPress={() => {
                          tapHaptic();
                          setExpandedCommentsId((id) => (id === post.id ? null : post.id));
                        }}
                        disabled={feedLive && !isSignedIn}
                      >
                        <Ionicons
                          name={expandedCommentsId === post.id ? 'chatbubble' : 'chatbubble-outline'}
                          size={21}
                          color={expandedCommentsId === post.id ? theme.red : theme.muted}
                        />
                        <Text
                          style={[
                            styles.feedActionText,
                            expandedCommentsId === post.id && styles.feedActionTextActive,
                          ]}
                        >
                          {post.commentCount}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                  {expandedCommentsId === post.id && (!feedLive || feedEngagement) && (
                    <View style={styles.feedComments}>
                      <ScrollView
                        style={styles.feedCommentsScroll}
                        contentContainerStyle={styles.feedCommentsScrollContent}
                        nestedScrollEnabled
                        bounces
                        showsVerticalScrollIndicator
                        keyboardShouldPersistTaps="handled"
                      >
                        {post.comments.length === 0 ? (
                          <Text style={styles.feedCommentEmpty}>Be The First To Comment</Text>
                        ) : (
                          post.comments.map((c) => (
                            <View key={c.id} style={styles.feedCommentRow}>
                              <FeedAvatar
                                uri={resolveFeedAvatar(c.avatarUrl, c.self, profilePhoto)}
                                name={c.author}
                                styles={styles}
                                size="sm"
                              />
                              <View style={styles.feedCommentBody}>
                                <Text style={styles.feedCommentAuthor}>{c.author}</Text>
                                <Text style={styles.feedCommentText}>{c.text}</Text>
                              </View>
                              {c.self ? (
                                <TouchableOpacity
                                  style={styles.feedCommentDeleteBtn}
                                  onPress={() => {
                                    tapHaptic();
                                    removeFeedComment(post, c);
                                  }}
                                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                  disabled={feedActionId === post.id}
                                >
                                  <Ionicons name="trash-outline" size={18} color={theme.muted} />
                                </TouchableOpacity>
                              ) : null}
                            </View>
                          ))
                        )}
                      </ScrollView>
                      <View style={styles.feedCommentComposer}>
                        <TextInput
                          style={styles.feedCommentInput}
                          placeholder="Write a comment…"
                          placeholderTextColor={theme.muted}
                          value={commentDrafts[post.id] || ''}
                          onChangeText={(value) =>
                            setCommentDrafts((prev) => ({ ...prev, [post.id]: value }))
                          }
                          editable={feedActionId !== post.id}
                        />
                        <TouchableOpacity
                          style={styles.feedCommentSend}
                          onPress={() => submitComment(post)}
                          disabled={feedActionId === post.id}
                        >
                          <Ionicons name="arrow-up" size={18} color="white" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </View>
              </View>
              </ListMotionRow>
              </StaggeredFadeIn>
            ))
          )}
        </>
      )}
      </TabCrossfade>
    </ScrollView>
    <PublicAthleteProfileModal
      visible={Boolean(selectedProfile)}
      profile={selectedProfile}
      theme={theme}
      localPhoto={profilePhoto}
      onClose={() => setSelectedProfile(null)}
    />
    </>
  );
}

function FeedCameraButton({ styles, theme }: { styles: any; theme: { red: string } }) {
  return (
    <View style={styles.feedCameraIconWrap}>
      <AppIcon name="camera" size={30} color={theme.red} weight="medium" />
    </View>
  );
}

function BadgeBoostCard({ styles, theme, badge }: { styles: any; theme: any; badge: any }) {
  return (
    <View style={[styles.badgeBoostCard, badge.unlocked && styles.badgeBoostUnlocked]}>
      <View style={[styles.boostIcon, badge.unlocked && styles.boostUnlocked]}><Ionicons name={badge.unlocked ? 'checkmark' : 'lock-closed'} size={17} color={badge.unlocked ? 'white' : theme.muted} /></View>
      <Text style={styles.badgeBoostTitle}>{badge.title}</Text>
      <Text style={styles.badgeBoostDiff}>{badge.difficulty}</Text>
      <Text style={styles.badgeBoostSub}>{badge.subtitle}</Text>
      <View style={styles.badgeProgressTrack}><View style={[styles.badgeProgressFill, { width: `${Math.round(badge.progress * 100)}%` }]} /></View>
      <Text style={styles.badgeBoostScore}>+{badge.boost} pts</Text>
    </View>
  );
}

function Stat({
  styles,
  theme,
  icon,
  points,
  label,
  sub,
  signed,
  index = 0,
  resetKey,
}: {
  styles: any;
  theme: any;
  icon: 'dumbbell' | 'flame' | 'medal' | 'camera';
  points: number;
  label: string;
  sub?: string;
  signed?: boolean;
  index?: number;
  resetKey?: string | number;
}) {
  const iconNode = <AppIcon name={icon} size={22} color={theme.red} weight="semibold" />;
  const prefix = signed && points > 0 ? '+' : '';
  return (
    <StaggeredFadeIn index={index} resetKey={resetKey} style={styles.statCardWrap}>
      <View style={styles.statCard}>
        {iconNode}
        <Text style={styles.statLabel}>{label}</Text>
        <AnimatedNumber
          value={points}
          prefix={prefix}
          suffix=" pts"
          formatter={(n) => Math.round(n).toLocaleString()}
          style={styles.statValue}
        />
        {sub ? <Text style={styles.statSub}>{sub}</Text> : null}
      </View>
    </StaggeredFadeIn>
  );
}

function Info({ styles, theme, icon, title, sub }: { styles: any; theme: any; icon: 'run-fast' | 'fire' | 'flash' | 'medal' | 'dumbbell' | 'camera'; title: string; sub: string }) {
  const appIcon = icon === 'fire' ? 'flame' : icon;
  return <View style={styles.infoRow}><View style={styles.infoIcon}><AppIcon name={appIcon} size={22} color={theme.red} weight="semibold" /></View><View style={{ flex: 1 }}><Text style={styles.infoTitle}>{title}</Text><Text style={styles.infoSub}>{sub}</Text></View></View>;
}

const makeStyles = (theme: any) => {
  return StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },

  container: { flex: 1, backgroundColor: theme.bg },
  content: { paddingHorizontal: 20 },
  label: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '900', letterSpacing: 3, marginBottom: 10, textTransform: 'uppercase' },
  title: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(42), lineHeight: typeLine(46), fontWeight: '900', marginBottom: 18, textTransform: 'uppercase', letterSpacing: -1, textShadowColor: theme.mode === 'dark' ? 'rgba(255,56,92,0.22)' : 'rgba(200,16,46,0.10)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 10 },
  feedHeaderSub: { color: theme.mode === 'cream' ? theme.red : theme.muted, fontFamily: fontSport, fontSize: typeSize(15), fontWeight: '900', lineHeight: typeLine(20), marginTop: -8, marginBottom: 18, textTransform: 'uppercase', letterSpacing: 0.8 },
  segment: { flexDirection: 'row', backgroundColor: theme.card2, borderRadius: 22, padding: 6, borderWidth: 1.25, borderColor: theme.border2, marginBottom: 16, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.40 : 0.10, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  segmentBtn: { flex: 1, paddingVertical: 12, borderRadius: 17, alignItems: 'center' },
  segmentActive: { backgroundColor: theme.red },
  segmentText: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 1 },
  segmentTextActive: { color: 'white' },
  heroCard: { borderTopLeftRadius: 44, borderBottomRightRadius: 44,  backgroundColor: theme.mode === 'dark' ? '#201014' : theme.card2, borderRadius: 32, padding: 22, borderWidth: 1.25, borderColor: theme.border2, marginBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 16, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.46 : 0.14, shadowRadius: 24, shadowOffset: { width: 0, height: 14 }, elevation: 7 },
  heroIcon: { width: 76, height: 76, borderRadius: 26, backgroundColor: theme.softGold, alignItems: 'center', justifyContent: 'center', borderWidth: 1.25, borderColor: theme.border2 },
  heroLabel: { color: theme.mode === 'cream' ? theme.red : theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 2 },
  heroRankRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 4 },
  heroTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(46), fontWeight: '900' },
  heroSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(14), fontWeight: '800', marginTop: 4 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  statCardWrap: { width: '48%', flexGrow: 1, flexBasis: '46%' },
  statCard: { backgroundColor: theme.field2, borderRadius: 22, padding: 14, borderWidth: 1.25, borderColor: theme.border2, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.34 : 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 5, minHeight: 118 },
  statLabel: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '900', marginTop: 8, textTransform: 'uppercase' },
  statValue: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(24), fontWeight: '900', marginTop: 4 },
  statSub: { color: theme.muted2, fontFamily: fontSport, fontSize: typeSize(10), fontWeight: '800', marginTop: 6, lineHeight: typeLine(14) },
  card: { backgroundColor: theme.card2, borderRadius: 30, padding: 18, borderWidth: 1.25, borderColor: theme.border2, marginBottom: 18, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.42 : 0.12, shadowRadius: 26, shadowOffset: { width: 0, height: 16 }, elevation: 9 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  cardTitle: { color: theme.mode === 'cream' ? theme.red : theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 2, marginBottom: 12 },
  pill: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', backgroundColor: theme.softRed, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 99 },
  boardHint: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700', lineHeight: typeLine(19), marginBottom: 12 },
  emptyCard: { backgroundColor: theme.card, borderRadius: 30, padding: 24, alignItems: 'center', borderWidth: 1.5, borderColor: theme.border, marginBottom: 16, shadowColor: theme.shadow, shadowOpacity: theme.mode === 'dark' ? 0.34 : 0.12, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 6 }, emptyTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(21), fontWeight: '900', marginTop: 12, marginBottom: 6, textTransform: 'uppercase' }, emptyText: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700', lineHeight: typeLine(19), textAlign: 'center' },
  errorBox: { backgroundColor: theme.softRed, borderRadius: 18, padding: 14, marginBottom: 8 },
  errorText: { color: theme.text, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '800', lineHeight: typeLine(19) },
  retryText: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 1, marginTop: 10 },
  rankRowShell: { borderBottomWidth: 1, borderBottomColor: theme.border },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    width: '100%',
  },
  selfRow: {
    backgroundColor: theme.softRed,
    borderRadius: 18,
    borderBottomWidth: 0,
    marginBottom: 6,
    overflow: 'hidden',
    paddingHorizontal: 10,
  },
  rankLeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rankBody: { flex: 1, minWidth: 0, justifyContent: 'center' },
  rankTrail: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    minWidth: 72,
  },
  rankChevron: { opacity: 0.5 },
  rankBadge: { width: 32, height: 32, borderRadius: 12, backgroundColor: theme.field2, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: theme.border2 },
  goldBadge: { backgroundColor: theme.field2, borderWidth: 1, borderColor: theme.border2 },
  rankText: { color: theme.text, fontFamily: fontTitle, fontWeight: '900' },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 16,
    backgroundColor: theme.field2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.border2,
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarText: { color: theme.red, fontFamily: fontTitle, fontWeight: '900', fontSize: typeSize(18) },
  rowName: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(16), fontWeight: '900' },
  rowSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '700', marginTop: 3 },
  score: { color: theme.red, fontFamily: fontTitle, fontSize: typeSize(15), fontWeight: '900', textAlign: 'right' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  infoIcon: { width: 42, height: 42, borderRadius: 15, backgroundColor: theme.field, alignItems: 'center', justifyContent: 'center' },
  infoTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(15), fontWeight: '900' },
  infoSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700', marginTop: 3 },
  boostIcon: { width: 36, height: 36, borderRadius: 14, backgroundColor: theme.field, alignItems: 'center', justifyContent: 'center' },
  badgeScroller: { gap: 12, paddingRight: 6, paddingVertical: 4 },
  badgeBoostCard: { borderTopRightRadius: 30, borderBottomLeftRadius: 30,  width: 178, minHeight: 220, backgroundColor: theme.field, borderRadius: 24, padding: 16, borderWidth: 1.5, borderColor: theme.border },
  badgeBoostUnlocked: { backgroundColor: theme.mode === 'dark' ? '#261018' : theme.card2, borderColor: theme.red },
  badgeBoostTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(17), fontWeight: '900', marginTop: 12 },
  badgeBoostDiff: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '900', letterSpacing: 1, marginTop: 6, textTransform: 'uppercase' },
  badgeBoostSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '800', lineHeight: typeLine(17), marginTop: 8, minHeight: 50 },
  badgeProgressTrack: { height: 7, borderRadius: 999, backgroundColor: theme.card, overflow: 'hidden', marginTop: 10 },
  badgeProgressFill: { height: '100%', borderRadius: 999, backgroundColor: theme.red },
  badgeBoostScore: { color: theme.red, fontFamily: fontTitle, fontSize: typeSize(18), fontWeight: '900', marginTop: 10 },
  boostUnlocked: { backgroundColor: theme.red },
  feedHero: { backgroundColor: theme.mode === 'dark' ? '#141419' : theme.card2, borderRadius: 30, padding: 18, borderWidth: 1.5, borderColor: theme.border, flexDirection: 'row', gap: 14, alignItems: 'center', marginBottom: 14 },
  feedTodayStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignSelf: 'center',
    width: '100%',
  },
  feedTodayBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: theme.softRed,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 99,
  },
  feedTodayLabel: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '900', letterSpacing: 0.6 },
  feedTodayDate: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(19), fontWeight: '900' },
  feedTodayHint: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700' },
  feedHeroIcon: { width: 62, height: 62, borderRadius: 22, backgroundColor: theme.softRed, alignItems: 'center', justifyContent: 'center' },
  feedHeroTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(30), fontWeight: '900', marginTop: 5, textTransform: 'uppercase' },
  feedDate: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '900', marginTop: 2 },
  feedHeroSub: { color: theme.mode === 'cream' ? theme.red : theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '800', marginTop: 2 },
  feedComposer: { backgroundColor: theme.card2, borderRadius: 24, padding: 14, borderWidth: 1, borderColor: theme.border, marginBottom: 20 },
  composerLabel: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 2, marginBottom: 10 },
  feedPhotoDropZone: {
    minHeight: 196,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: theme.field2,
    borderWidth: 2,
    borderColor: theme.mode === 'dark' ? 'rgba(200,16,46,0.45)' : 'rgba(200,16,46,0.28)',
    borderStyle: 'dashed',
    marginBottom: 12,
  },
  feedPhotoDropEmpty: { flex: 1, minHeight: 192, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 24 },
  feedCameraIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.softRed,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  feedPhotoDropTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(22), fontWeight: '900', textTransform: 'uppercase', textAlign: 'center' },
  feedPhotoDropSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '800', lineHeight: typeLine(19), textAlign: 'center', marginTop: 8, maxWidth: 280 },
  feedPhotoDropChipRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 16 },
  feedPhotoDropChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.mode === 'dark' ? 'rgba(255,56,92,0.12)' : theme.softRed,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: theme.mode === 'dark' ? 'rgba(255,56,92,0.22)' : 'rgba(200,16,46,0.12)',
  },
  feedPhotoDropChipText: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(11), fontWeight: '900', letterSpacing: 0.4 },
  feedPhotoDropImage: { width: '100%', height: 196 },
  feedPhotoDropOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.28)' },
  feedPhotoDropChangeRow: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: 'rgba(8,8,12,0.62)',
    borderRadius: 18,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  feedPhotoDropChangeText: { color: 'white', fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '900', letterSpacing: 0.5 },
  feedSubmitBtn: { marginTop: 12 },
  feedPhotoRemove: { position: 'absolute', top: 12, right: 12, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.58)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  captionInput: {
    backgroundColor: theme.field2,
    borderRadius: 18,
    padding: 14,
    color: theme.text,
    fontFamily: fontSport,
    fontSize: typeSize(15),
    fontWeight: '800',
    borderWidth: 1.25,
    borderColor: theme.border2,
    minHeight: 52,
    textAlignVertical: 'top',
  },
  postButton: { backgroundColor: theme.red, borderRadius: 22, alignSelf: 'stretch' },
  postButtonContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 15, paddingHorizontal: 14, width: '100%' },
  postButtonText: { color: 'white', fontFamily: fontSport, fontSize: typeSize(14), fontWeight: '900', letterSpacing: 1 },
  emptyFeedCard: { backgroundColor: theme.card2, borderRadius: 24, padding: 28, borderWidth: 1, borderColor: theme.border, alignItems: 'center', marginBottom: 8 },
  emptyFeedIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: theme.softRed, alignItems: 'center', justifyContent: 'center' },
  emptyFeedTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(22), fontWeight: '900', marginTop: 14 },
  emptyFeedSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(14), fontWeight: '700', textAlign: 'center', lineHeight: typeLine(21), marginTop: 8, maxWidth: 280 },
  feedCard: { borderRadius: 22, overflow: 'hidden', backgroundColor: theme.card2, borderWidth: 1, borderColor: theme.border, marginBottom: 20 },
  feedMedia: { width: '100%', aspectRatio: 4 / 5, backgroundColor: theme.field2, position: 'relative' },
  feedImage: { width: '100%', height: '100%' },
  feedCardBody: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14 },
  feedAuthorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  feedAvatar: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: theme.softRed,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.border2,
    overflow: 'hidden',
  },
  feedAvatarImage: { width: '100%', height: '100%' },
  feedAvatarSm: {
    width: 30,
    height: 30,
    borderRadius: 11,
    backgroundColor: theme.softRed,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.border2,
    overflow: 'hidden',
  },
  feedAvatarImageSm: { width: '100%', height: '100%' },
  feedAvatarText: { color: theme.red, fontFamily: fontTitle, fontSize: typeSize(16), fontWeight: '900' },
  feedAvatarTextSm: { color: theme.red, fontFamily: fontTitle, fontSize: typeSize(13), fontWeight: '900' },
  feedAuthor: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(16), fontWeight: '900' },
  feedTime: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '700', marginTop: 2 },
  feedCaption: { color: theme.text, fontFamily: fontSport, fontSize: typeSize(14), fontWeight: '700', lineHeight: typeLine(20), marginTop: 10 },
  feedStatusLine: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '800', marginTop: 8, textAlign: 'center' },
  feedSignInCard: {
    backgroundColor: theme.field2,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.25,
    borderColor: theme.border2,
    marginBottom: 4,
  },
  feedSignInTitle: { color: theme.text, fontFamily: fontTitle, fontSize: typeSize(17), fontWeight: '900', textTransform: 'uppercase' },
  feedSignInSub: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700', lineHeight: typeLine(19), marginTop: 6 },
  feedSignInBtn: {
    marginTop: 12,
    backgroundColor: theme.red,
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  feedSignInBtnText: { color: 'white', fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 1 },
  feedErrorCard: {
    backgroundColor: theme.softRed,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.border2,
  },
  feedErrorText: { color: theme.text, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '800', lineHeight: typeLine(19) },
  feedRetryText: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900', letterSpacing: 1, marginTop: 10 },
  feedImagePlaceholder: { backgroundColor: theme.field2, alignItems: 'center', justifyContent: 'center' },
  feedDelete: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedActions: { flexDirection: 'row', alignItems: 'center', gap: 22, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: theme.border },
  feedActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  feedActionText: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '900' },
  feedActionTextActive: { color: theme.red },
  feedComments: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    backgroundColor: theme.field,
    marginHorizontal: -14,
    paddingHorizontal: 14,
    paddingBottom: 4,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  feedCommentsScroll: { height: 200, marginBottom: 8 },
  feedCommentsScrollContent: { paddingBottom: 4, flexGrow: 1 },
  feedCommentEmpty: { color: theme.muted, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700', paddingVertical: 8 },
  feedCommentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 12,
    backgroundColor: theme.field,
    paddingVertical: 4,
  },
  feedCommentDeleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.card2,
    borderWidth: 1,
    borderColor: theme.border2,
  },
  feedCommentBody: { flex: 1 },
  feedCommentAuthor: { color: theme.red, fontFamily: fontSport, fontSize: typeSize(12), fontWeight: '900' },
  feedCommentText: { color: theme.text, fontFamily: fontSport, fontSize: typeSize(13), fontWeight: '700', lineHeight: typeLine(18), marginTop: 2 },
  feedCommentComposer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  feedCommentInput: {
    flex: 1,
    backgroundColor: theme.card2,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    color: theme.text,
    fontFamily: fontSport,
    fontSize: typeSize(14),
    fontWeight: '700',
    borderWidth: 1,
    borderColor: theme.border2,
  },
  feedCommentSend: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
};
