import { randomUUID } from 'crypto';
import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { cognitoSub, docClient, headers, parseRequestBody, assertOwner, region } from './feed-shared.mjs';

const TABLE = process.env.FEED_TABLE || 'CoogFitDailyFeed';
const BOARD_KEY = process.env.FEED_BOARD_KEY || 'campus';
const FEED_BUCKET = process.env.FEED_BUCKET || '';
const DAY_MS = 24 * 60 * 60 * 1000;
/** ~2 MB decoded JPEG (API Gateway allows ~10 MB request bodies). */
const MAX_IMAGE_BYTES = 2_000_000;

const doc = docClient();
const s3 = new S3Client({ region });

function normalizeBase64(raw) {
  if (!raw) return null;
  const text = String(raw).trim();
  const marker = 'base64,';
  const index = text.indexOf(marker);
  return index >= 0 ? text.slice(index + marker.length) : text;
}

async function uploadFeedImage(base64, userId) {
  const normalized = normalizeBase64(base64);
  if (!normalized) return null;

  if (!FEED_BUCKET) {
    throw new Error('FEED_BUCKET is not set on create-feed-post Lambda (use coogfit-feed-images-gj)');
  }

  const buffer = Buffer.from(normalized, 'base64');
  if (!buffer.length) {
    throw new Error('Photo data was empty — try choosing the image again');
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('Image too large (max ~2 MB). Try a smaller photo.');
  }

  const key = `feed/${userId}/${randomUUID()}.jpg`;
  try {
    await s3.send(
      new PutObjectCommand({ Bucket: FEED_BUCKET, Key: key, Body: buffer, ContentType: 'image/jpeg' }),
    );
  } catch (error) {
    const message = error?.message || String(error);
    throw new Error(`S3 upload failed for bucket ${FEED_BUCKET}: ${message}`);
  }

  return `https://${FEED_BUCKET}.s3.${region}.amazonaws.com/${key}`;
}

export const handler = async (event) => {
  try {
    const body = parseRequestBody(event);
    const userId = String(body.userId || '').trim();
    assertOwner(userId, cognitoSub(event));

    if (!userId) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'userId is required' }) };
    }

    const caption = String(body.caption || '').trim().slice(0, 280);
    const displayName = String(body.displayName || 'Coog Athlete').trim().slice(0, 60) || 'Coog Athlete';
    const imageUrl = await uploadFeedImage(body.imageBase64, userId);

    if (!imageUrl && !caption) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'Caption or photo is required' }) };
    }

    const now = new Date();
    const postId = randomUUID();
    const createdAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + DAY_MS).toISOString();

    const post = {
      postId,
      boardKey: BOARD_KEY,
      userId,
      displayName,
      caption,
      imageUrl,
      createdAt,
      expiresAt,
      likeCount: 0,
      commentCount: 0,
    };

    await doc.send(new PutCommand({ TableName: TABLE, Item: post }));

    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, post }) };
  } catch (error) {
    const statusCode = error.statusCode || 500;
    console.error('createFeedPost failed', error);
    return {
      statusCode,
      headers,
      body: JSON.stringify({ error: 'Failed to create feed post', details: error?.message || String(error) }),
    };
  }
};
