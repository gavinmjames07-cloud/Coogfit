import { fetchAuthSession } from 'aws-amplify/auth';
import {
  cloudPayloadByteSize,
  prepareCloudSavePayload,
  type CloudSavePayload,
} from './utils/cloud-save-payload';

export type { CloudSavePayload };

const API_URL = 'https://u2dwoj1i27.execute-api.us-east-2.amazonaws.com/save-user-data';

async function readResponseBody(response: Response) {
  const text = await response.text();
  if (!text) return { message: `HTTP ${response.status}` };
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { message: text };
  }
}

/** Cognito JWT for API Gateway — tries id token, then access token. */
async function cognitoAuthHeaderSets(forceRefresh = false): Promise<Record<string, string>[]> {
  const session = await fetchAuthSession({ forceRefresh });
  const idToken = session.tokens?.idToken?.toString();
  const accessToken = session.tokens?.accessToken?.toString();

  if (!idToken && !accessToken) {
    throw new Error('No Cognito token on this device. Sign out, sign in again, then sync.');
  }

  const sets: Record<string, string>[] = [];
  const base = { 'Content-Type': 'application/json' };

  if (idToken) {
    sets.push({
      ...base,
      Authorization: idToken.startsWith('Bearer ') ? idToken : `Bearer ${idToken}`,
    });
  }
  if (accessToken) {
    sets.push({
      ...base,
      Authorization: accessToken.startsWith('Bearer ') ? accessToken : `Bearer ${accessToken}`,
    });
  }

  return sets;
}

/** Thrown when a cloud feature needs an account and nobody is signed in. */
export class SignInRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SignInRequiredError';
  }
}

async function hasCognitoSession() {
  try {
    const session = await fetchAuthSession();
    return Boolean(session.tokens?.idToken || session.tokens?.accessToken);
  } catch {
    return false;
  }
}

function apiErrorMessage(data: Record<string, unknown> | null, fallback: string, status: number) {
  const base = String(data?.error || data?.message || fallback);
  const details = data?.details ? String(data.details) : '';
  const msg =
    details && details !== base ? (base ? `${base}: ${details}` : details) : base || details || fallback;
  if (status === 503) {
    return 'Cloud save service unavailable (HTTP 503). In AWS (Ohio), open the save-user-data Lambda → CloudWatch logs right after sync. See backend/user-data/README.md.';
  }
  if (status === 504) {
    return 'Cloud save timed out (HTTP 504). In AWS: save-user-data Lambda → Configuration → Timeout = 30 sec, Memory = 512 MB, region us-east-2. Then redeploy backend/user-data/save-user-data.mjs if needed.';
  }
  return status > 0 ? `${msg} (HTTP ${status})` : msg;
}

const DYNAMO_ITEM_SOFT_LIMIT = 350_000;

export function assertCloudPayloadSize(payload: CloudSavePayload) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload)).length;
  if (bytes > DYNAMO_ITEM_SOFT_LIMIT) {
    throw new Error(
      `Cloud backup is too large (${Math.round(bytes / 1024)} KB). Progress photo files stay in S3; try removing old workouts or contact support.`,
    );
  }
}

async function fetchWithCognitoAuth(url: string, init: RequestInit, authAttempt = 0): Promise<Response> {
  const headerSets = await cognitoAuthHeaderSets(authAttempt > 0);
  let lastResponse: Response | null = null;

  for (const headers of headerSets) {
    const response = await fetch(url, {
      ...init,
      headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
    });
    lastResponse = response;
    if (response.status !== 401) return response;
  }

  if (authAttempt === 0) {
    return fetchWithCognitoAuth(url, init, 1);
  }

  return lastResponse!;
}

async function postCloudSave(body: CloudSavePayload) {
  return fetchWithCognitoAuth(API_URL, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function saveUserData(payload: CloudSavePayload) {
  let body = prepareCloudSavePayload(payload);
  assertCloudPayloadSize(body);

  console.log('[CoogFit] Cloud save payload', Math.round(cloudPayloadByteSize(body) / 1024), 'KB');

  let response = await postCloudSave(body);

  if (response.status === 504) {
    body = prepareCloudSavePayload(payload, { stripIntervals: true });
    assertCloudPayloadSize(body);
    console.log('[CoogFit] Retrying cloud save (smaller payload)', Math.round(cloudPayloadByteSize(body) / 1024), 'KB');
    response = await postCloudSave(body);
  }

  const data = await readResponseBody(response);

  if (!response.ok) {
    throw new Error(apiErrorMessage(data, 'Cloud save failed', response.status));
  }

  const sentWorkouts = Array.isArray(payload.workouts) ? payload.workouts.length : 0;
  const savedWorkouts = Number(data?.workoutCount ?? -1);

  if (sentWorkouts > 0 && savedWorkouts === 0) {
    throw new Error(
      `Cloud save returned 0 workouts but this device sent ${sentWorkouts}. Redeploy save-user-data Lambda from backend/user-data/ (see README).`,
    );
  }

  console.log('[CoogFit] Cloud save success:', data);
  return data;
}

const AI_API_URL = 'https://6j8lba2aq6.execute-api.us-east-2.amazonaws.com/generate-ai-plan';

export type GenerateAIPlanPayload = {
  prompt: string;
};

export async function generateAIPlan(payload: GenerateAIPlanPayload) {
  if (!(await hasCognitoSession())) {
    throw new SignInRequiredError('Sign in to use the AI Coach.');
  }

  const response = await fetchWithCognitoAuth(AI_API_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  const data = await readResponseBody(response);

  if (!response.ok) {
    throw new Error(apiErrorMessage(data, 'AI coach request failed', response.status));
  }

  return data?.aiText || data?.text || data?.message || 'No AI response returned.';
}


const LOAD_API_URL = 'https://cw5pyumtfe.execute-api.us-east-2.amazonaws.com/load-user-data';

/** Override via .env; defaults match deployed Ohio API (restart Expo with -c after changing .env). */
const LEADERBOARD_GET_URL =
  process.env.EXPO_PUBLIC_LEADERBOARD_GET_URL ||
  'https://1k5ujk0z8c.execute-api.us-east-2.amazonaws.com/get-leaderboard';
const LEADERBOARD_SYNC_URL =
  process.env.EXPO_PUBLIC_LEADERBOARD_SYNC_URL ||
  'https://1k5ujk0z8c.execute-api.us-east-2.amazonaws.com/sync-leaderboard';

export type LeaderboardRow = {
  userId: string;
  displayName: string;
  score: number;
  tag: string;
  metric: string;
  runMiles?: number;
  streak?: number;
  sessions?: number;
  checkIns?: number;
  badgeBoost?: number;
  avatarUrl?: string | null;
  unlockedBadges?: {
    id: string;
    title: string;
    icon: string;
    boost: number;
    difficulty: string;
  }[];
  recentAchievements?: {
    id: string;
    title: string;
    subtitle: string;
    date?: string;
  }[];
  rank?: number;
  updatedAt?: string | null;
};

export type LeaderboardEntryPayload = {
  userId: string;
  displayName: string;
  score: number;
  tag: string;
  metric: string;
  runMiles: number;
  streak: number;
  sessions: number;
  checkIns?: number;
  badgeBoost: number;
  boardKey?: string;
};

export function isLeaderboardConfigured() {
  return Boolean(LEADERBOARD_GET_URL && LEADERBOARD_SYNC_URL);
}

function resolveFeedApiBase() {
  const explicit = process.env.EXPO_PUBLIC_FEED_API_BASE?.replace(/\/$/, '');
  if (explicit) return explicit;
  const fromGet = process.env.EXPO_PUBLIC_FEED_GET_URL?.replace(/\/[^/]+$/, '');
  if (fromGet) return fromGet;
  return LEADERBOARD_GET_URL.replace(/\/[^/]+$/, '');
}

const FEED_API_BASE = resolveFeedApiBase();

function feedEndpoint(envUrl: string | undefined, paths: string[]) {
  if (envUrl) return envUrl;
  return `${FEED_API_BASE}/${paths[0]}`;
}

const FEED_GET_URLS = Array.from(
  new Set(
    [
      process.env.EXPO_PUBLIC_FEED_GET_URL,
      `${FEED_API_BASE}/get-feed-posts`,
      `${FEED_API_BASE}/get-feed`,
    ].filter(Boolean) as string[],
  ),
);

const FEED_POST_URL = feedEndpoint(process.env.EXPO_PUBLIC_FEED_POST_URL, ['create-feed-post', 'post-feed']);
const FEED_DELETE_URL = feedEndpoint(process.env.EXPO_PUBLIC_FEED_DELETE_URL, ['delete-feed-post', 'delete-feed']);
const FEED_LIKE_URL = feedEndpoint(process.env.EXPO_PUBLIC_FEED_LIKE_URL, ['like-feed-post']);
const FEED_COMMENT_URL = feedEndpoint(process.env.EXPO_PUBLIC_FEED_COMMENT_URL, ['comment-on-feed-post']);
const FEED_COMMENT_DELETE_URL = feedEndpoint(process.env.EXPO_PUBLIC_FEED_COMMENT_DELETE_URL, [
  'delete-feed-comment',
]);
const FEED_PROFILE_URL = feedEndpoint(process.env.EXPO_PUBLIC_FEED_PROFILE_URL, ['upsert-feed-profile']);
const PROGRESS_PHOTO_UPLOAD_URL = feedEndpoint(process.env.EXPO_PUBLIC_PROGRESS_PHOTO_UPLOAD_URL, [
  'upload-progress-photo',
]);
const PROGRESS_PHOTO_DELETE_URL = feedEndpoint(process.env.EXPO_PUBLIC_PROGRESS_PHOTO_DELETE_URL, [
  'delete-progress-photo',
]);

export function getFeedApiBase() {
  return FEED_API_BASE;
}

/** Shared campus feed (read / post / delete) — same API host as leaderboard by default. */
export function isFeedCoreConfigured() {
  return Boolean(FEED_API_BASE && FEED_GET_URLS.length && FEED_POST_URL && FEED_DELETE_URL);
}

/** Likes and comments on feed posts. */
export function isFeedEngagementConfigured() {
  return Boolean(FEED_LIKE_URL && FEED_COMMENT_URL);
}

/** Profile avatars visible to everyone on the campus feed. */
export function isFeedProfileConfigured() {
  return Boolean(FEED_PROFILE_URL);
}

/** Private physique progress photo backup (S3 + slim Dynamo metadata). */
export function isProgressPhotoCloudConfigured() {
  return Boolean(PROGRESS_PHOTO_UPLOAD_URL && PROGRESS_PHOTO_DELETE_URL);
}

export type FeedCommentRow = {
  commentId: string;
  postId: string;
  userId: string;
  displayName: string;
  text: string;
  createdAt: string;
  avatarUrl?: string | null;
};

export type FeedPostRow = {
  postId: string;
  userId: string;
  displayName: string;
  caption: string;
  imageUrl: string | null;
  createdAt: string;
  expiresAt: string;
  likeCount?: number;
  commentCount?: number;
  likedByMe?: boolean;
  avatarUrl?: string | null;
  comments?: FeedCommentRow[];
};

export type FeedProfileRow = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  updatedAt: string;
};

export type UpsertFeedProfilePayload = {
  userId: string;
  displayName?: string;
  imageBase64?: string | null;
};

/** @deprecated Prefer isFeedCoreConfigured */
export function isFeedConfigured() {
  return isFeedCoreConfigured();
}

/** GET that sends the user's token when signed in; signed-out reads still work when the API allows them. */
async function fetchPublicGet(url: string) {
  if (await hasCognitoSession()) {
    return fetchWithCognitoAuth(url, { method: 'GET' });
  }
  return fetch(url);
}

async function fetchFeedGetWithFallback(query: string) {
  let lastResponse: Response | null = null;
  let lastData: Record<string, unknown> = { message: 'Feed load failed' };

  for (const base of FEED_GET_URLS) {
    const response = await fetchPublicGet(`${base}?${query}`);
    const data = await readResponseBody(response);
    lastResponse = response;
    lastData = data;

    if (response.ok) {
      return { response, data };
    }
    if (response.status !== 404) {
      break;
    }
  }

  return { response: lastResponse!, data: lastData };
}

export type GetFeedPostsOptions = {
  limit?: number;
  includeComments?: boolean;
  /** Cognito user id — ensures likedByMe is correct when GET authorizer is optional. */
  viewerUserId?: string;
};

/** Load campus feed posts (likes/comments when API returns them). */
export async function getFeedPosts(
  limitOrOptions: number | GetFeedPostsOptions = 30,
): Promise<FeedPostRow[]> {
  if (!isFeedCoreConfigured()) {
    throw new Error('Campus feed API is not configured');
  }

  const options = typeof limitOrOptions === 'number' ? { limit: limitOrOptions } : limitOrOptions;
  const limit = options.limit ?? 30;
  const params = new URLSearchParams({
    limit: String(limit),
    includeComments: options.includeComments ? '1' : '0',
  });
  if (options.viewerUserId?.trim()) {
    params.set('viewerUserId', options.viewerUserId.trim());
  }

  const { response, data } = await fetchFeedGetWithFallback(params.toString());

  if (!response.ok) {
    throw new Error(apiErrorMessage(data, 'Feed load failed', response.status));
  }

  return Array.isArray(data?.posts) ? data.posts : [];
}

export type CreateFeedPostPayload = {
  userId: string;
  displayName: string;
  caption?: string;
  imageBase64?: string | null;
};

/** Upload profile photo so all Coogs see your avatar on feed posts and comments. */
export async function upsertFeedProfile(payload: UpsertFeedProfilePayload) {
  if (!FEED_PROFILE_URL) {
    throw new Error('Feed profile URL is not configured');
  }

  const response = await fetchWithCognitoAuth(FEED_PROFILE_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  const data = await readResponseBody(response);

  if (!response.ok) {
    throw new Error(apiErrorMessage(data, 'Feed profile update failed', response.status));
  }

  return data?.profile as FeedProfileRow | undefined;
}

/** Create a new daily feed post. */
export async function createFeedPost(payload: CreateFeedPostPayload) {
  if (!FEED_POST_URL) {
    throw new Error('Feed POST URL is not configured');
  }

  const response = await fetchWithCognitoAuth(FEED_POST_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  const data = await readResponseBody(response);

  if (!response.ok) {
    throw new Error(apiErrorMessage(data, 'Feed post failed', response.status));
  }

  return data?.post as FeedPostRow | undefined;
}

/** Delete your own feed post. */
export async function deleteFeedPost(postId: string, userId: string) {
  if (!FEED_DELETE_URL) {
    throw new Error('Feed DELETE URL is not configured');
  }

  const response = await fetchWithCognitoAuth(
    `${FEED_DELETE_URL}?postId=${encodeURIComponent(postId)}&userId=${encodeURIComponent(userId)}`,
    { method: 'DELETE' },
  );

  const data = await readResponseBody(response);

  if (!response.ok) {
    throw new Error(apiErrorMessage(data, 'Feed delete failed', response.status));
  }

  return data;
}

export type LikeFeedPostResult = {
  postId: string;
  liked: boolean;
  likeCount: number;
};

/** Toggle like on a feed post. */
export async function likeFeedPost(postId: string, userId: string): Promise<LikeFeedPostResult> {
  if (!isFeedEngagementConfigured()) {
    throw new Error('Feed likes are not configured on the API');
  }

  const response = await fetchWithCognitoAuth(FEED_LIKE_URL, {
    method: 'POST',
    body: JSON.stringify({ postId, userId }),
  });

  const data = await readResponseBody(response);

  if (!response.ok) {
    throw new Error(apiErrorMessage(data, 'Feed like failed', response.status));
  }

  return {
    postId: data?.postId ?? postId,
    liked: Boolean(data?.liked),
    likeCount: Number(data?.likeCount ?? 0),
  };
}

export type CommentOnFeedPostPayload = {
  postId: string;
  userId: string;
  displayName: string;
  text: string;
};

/** Add a comment to a feed post. */
export async function commentOnFeedPost(payload: CommentOnFeedPostPayload) {
  if (!isFeedEngagementConfigured()) {
    throw new Error('Feed comments are not configured on the API');
  }

  const response = await fetchWithCognitoAuth(FEED_COMMENT_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  const data = await readResponseBody(response);

  if (!response.ok) {
    throw new Error(apiErrorMessage(data, 'Feed comment failed', response.status));
  }

  return {
    comment: data?.comment as FeedCommentRow | undefined,
    commentCount: Number(data?.commentCount ?? 0),
  };
}

/** Delete your own comment on a feed post. */
export async function deleteFeedComment(postId: string, commentId: string, userId: string) {
  if (!isFeedEngagementConfigured()) {
    throw new Error('Feed comments are not configured on the API');
  }

  const payload = { postId, commentId, userId, action: 'delete' as const };

  if (FEED_COMMENT_DELETE_URL) {
    const dedicated = await fetchWithCognitoAuth(
      `${FEED_COMMENT_DELETE_URL}?postId=${encodeURIComponent(postId)}&commentId=${encodeURIComponent(commentId)}&userId=${encodeURIComponent(userId)}`,
      { method: 'DELETE' },
    );
    const dedicatedData = await readResponseBody(dedicated);
    if (dedicated.ok) {
      return { commentCount: Number(dedicatedData?.commentCount ?? 0) };
    }
    if (dedicated.status !== 404) {
      throw new Error(apiErrorMessage(dedicatedData, 'Feed comment delete failed', dedicated.status));
    }
  }

  const response = await fetchWithCognitoAuth(FEED_COMMENT_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  const data = await readResponseBody(response);

  if (!response.ok) {
    const hint =
      response.status === 404
        ? 'Redeploy comment-on-feed-post Lambda (comment-feed.zip) with delete support.'
        : '';
    throw new Error(
      apiErrorMessage(data, hint ? `Feed comment delete failed. ${hint}` : 'Feed comment delete failed', response.status),
    );
  }

  return { commentCount: Number(data?.commentCount ?? 0) };
}

/** @deprecated Use getFeedPosts */
export const fetchDailyFeed = getFeedPosts;

/** @deprecated Use createFeedPost */
export const postDailyFeed = createFeedPost;

/** @deprecated Use deleteFeedPost */
export const deleteDailyFeed = deleteFeedPost;

export type UploadProgressPhotoPayload = {
  userId: string;
  photoId: string;
  date: string;
  imageBase64: string;
};

export type UploadedProgressPhoto = {
  id: string;
  date: string;
  cloudKey: string;
  downloadUrl?: string;
};

/** Upload a physique progress photo to private S3. */
export async function uploadProgressPhoto(
  payload: UploadProgressPhotoPayload,
): Promise<UploadedProgressPhoto> {
  if (!isProgressPhotoCloudConfigured()) {
    throw new Error('Progress photo cloud backup is not configured');
  }

  const response = await fetchWithCognitoAuth(PROGRESS_PHOTO_UPLOAD_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  const data = await readResponseBody(response);

  if (!response.ok) {
    throw new Error(apiErrorMessage(data, 'Progress photo upload failed', response.status));
  }

  const photo = data?.photo as UploadedProgressPhoto | undefined;
  if (!photo?.cloudKey || !photo?.id) {
    throw new Error('Progress photo upload returned no cloud key');
  }

  return photo;
}

/** Delete a physique progress photo from private S3. */
export async function deleteProgressPhotoCloud(userId: string, photoId: string, cloudKey?: string) {
  if (!isProgressPhotoCloudConfigured()) {
    throw new Error('Progress photo cloud backup is not configured');
  }

  const params = new URLSearchParams({
    userId,
    photoId,
  });
  if (cloudKey) params.set('cloudKey', cloudKey);

  const response = await fetchWithCognitoAuth(`${PROGRESS_PHOTO_DELETE_URL}?${params.toString()}`, {
    method: 'DELETE',
  });

  const data = await readResponseBody(response);

  if (!response.ok) {
    throw new Error(apiErrorMessage(data, 'Progress photo delete failed', response.status));
  }

  return data;
}

export async function fetchLeaderboard(limit = 50, boardKey?: string): Promise<LeaderboardRow[]> {
  if (!LEADERBOARD_GET_URL) {
    throw new Error('Leaderboard GET URL is not configured');
  }

  const params = new URLSearchParams({ limit: String(limit) });
  if (boardKey) params.set('boardKey', boardKey);
  const response = await fetchPublicGet(`${LEADERBOARD_GET_URL}?${params.toString()}`);
  const data = await readResponseBody(response);

  if (!response.ok) {
    throw new Error(apiErrorMessage(data, 'Leaderboard load failed', response.status));
  }

  return Array.isArray(data?.rows) ? data.rows : [];
}

export async function syncLeaderboardEntry(payload: LeaderboardEntryPayload) {
  if (!LEADERBOARD_SYNC_URL) {
    throw new Error('Leaderboard SYNC URL is not configured');
  }

  const response = await fetchWithCognitoAuth(LEADERBOARD_SYNC_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  const data = await readResponseBody(response);

  if (!response.ok) {
    throw new Error(apiErrorMessage(data, 'Leaderboard sync failed', response.status));
  }

  return data;
}

function unwrapDynamoValue(value: any): any {
  if (!value || typeof value !== 'object') return value;
  if ('S' in value) return value.S;
  if ('N' in value) return Number(value.N);
  if ('BOOL' in value) return value.BOOL;
  if ('NULL' in value) return null;
  if ('L' in value) return value.L.map(unwrapDynamoValue);
  if ('M' in value) return unwrapDynamoItem(value.M);
  return value;
}

function unwrapDynamoItem(item: any): any {
  if (!item || typeof item !== 'object') return item;
  const out: Record<string, any> = {};
  for (const key of Object.keys(item)) out[key] = unwrapDynamoValue(item[key]);
  return out;
}

export async function loadUserData(userId: string) {
  const response = await fetchWithCognitoAuth(
    `${LOAD_API_URL}?userId=${encodeURIComponent(userId)}`,
    { method: 'GET' },
  );
  const data = await readResponseBody(response);

  if (!response.ok) {
    throw new Error(apiErrorMessage(data, 'Cloud load failed', response.status));
  }

  const raw = data?.data || data?.Item || data;
  return raw?.userId?.S || raw?.profile?.M || raw?.workouts?.L ? unwrapDynamoItem(raw) : raw;
}
