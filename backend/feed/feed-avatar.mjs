import { BatchGetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { region } from './feed-shared.mjs';

export const PROFILES_TABLE = process.env.FEED_PROFILES_TABLE || 'CoogFitFeedProfiles';
export const FEED_BUCKET = process.env.FEED_BUCKET || '';
/** ~500 KB decoded JPEG for profile avatars. */
export const MAX_AVATAR_BYTES = 500_000;

const s3 = new S3Client({ region });

function normalizeBase64(raw) {
  if (!raw) return null;
  const text = String(raw).trim();
  const marker = 'base64,';
  const index = text.indexOf(marker);
  return index >= 0 ? text.slice(index + marker.length) : text;
}

export async function uploadProfileAvatar(base64, userId) {
  const normalized = normalizeBase64(base64);
  if (!normalized) return null;

  if (!FEED_BUCKET) {
    throw new Error('FEED_BUCKET is not set (use coogfit-feed-images-gj)');
  }

  const buffer = Buffer.from(normalized, 'base64');
  if (!buffer.length) {
    throw new Error('Profile photo data was empty');
  }
  if (buffer.length > MAX_AVATAR_BYTES) {
    throw new Error('Profile photo too large (max ~500 KB)');
  }

  const key = `profiles/${userId}/avatar.jpg`;
  await s3.send(
    new PutObjectCommand({
      Bucket: FEED_BUCKET,
      Key: key,
      Body: buffer,
      ContentType: 'image/jpeg',
      CacheControl: 'max-age=300',
    }),
  );

  const version = Date.now();
  return `https://${FEED_BUCKET}.s3.${region}.amazonaws.com/${key}?v=${version}`;
}

export async function saveProfileRecord(doc, { userId, displayName, avatarUrl }) {
  const now = new Date().toISOString();
  const existing = await loadProfileAvatars(doc, [userId]);
  const prior = existing.get(userId);

  const item = {
    userId,
    displayName: displayName || 'Coog Athlete',
    avatarUrl: avatarUrl ?? prior ?? null,
    updatedAt: now,
  };

  await doc.send(new PutCommand({ TableName: PROFILES_TABLE, Item: item }));
  return item;
}

/** @returns {Map<string, string>} userId → avatarUrl */
export async function loadProfileAvatars(doc, userIds) {
  const unique = [...new Set(userIds.filter(Boolean))];
  const map = new Map();
  if (!unique.length) return map;

  for (let i = 0; i < unique.length; i += 100) {
    const chunk = unique.slice(i, i + 100);
    const result = await doc.send(
      new BatchGetCommand({
        RequestItems: {
          [PROFILES_TABLE]: {
            Keys: chunk.map((userId) => ({ userId })),
          },
        },
      }),
    );

    for (const item of result.Responses?.[PROFILES_TABLE] || []) {
      if (item?.userId && item.avatarUrl) {
        map.set(item.userId, item.avatarUrl);
      }
    }
  }

  return map;
}

export function attachAvatars(posts, avatarByUser) {
  return posts.map((post) => ({
    ...post,
    avatarUrl: avatarByUser.get(post.userId) || post.avatarUrl || null,
    comments: (post.comments || []).map((comment) => ({
      ...comment,
      avatarUrl: avatarByUser.get(comment.userId) || comment.avatarUrl || null,
    })),
  }));
}
