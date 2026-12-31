import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_PREFIX = 'coogfitFeedLikedPosts';

function storageKey(owner: string) {
  return `${KEY_PREFIX}:${owner}`;
}

export async function loadFeedLikedPostIds(owner: string): Promise<Set<string>> {
  if (!owner || owner === 'guest') return new Set();
  try {
    const raw = await AsyncStorage.getItem(storageKey(owner));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? (parsed as string[]) : []);
  } catch {
    return new Set();
  }
}

export async function persistFeedLikedPostIds(owner: string, ids: Iterable<string>) {
  if (!owner || owner === 'guest') return;
  await AsyncStorage.setItem(storageKey(owner), JSON.stringify([...ids]));
}

export async function setFeedPostLiked(owner: string, postId: string, liked: boolean) {
  const ids = await loadFeedLikedPostIds(owner);
  if (liked) ids.add(postId);
  else ids.delete(postId);
  await persistFeedLikedPostIds(owner, ids);
  return ids;
}

export function mergeLikedPosts<T extends { id: string; likedByMe: boolean }>(
  posts: T[],
  likedIds: Set<string>,
): T[] {
  return posts.map((post) => ({
    ...post,
    likedByMe: Boolean(post.likedByMe) || likedIds.has(post.id),
  }));
}

export async function syncLikedCacheFromPosts(owner: string, posts: { id: string; likedByMe: boolean }[]) {
  const ids = new Set<string>();
  for (const post of posts) {
    if (post.likedByMe) ids.add(post.id);
  }
  await persistFeedLikedPostIds(owner, ids);
}
