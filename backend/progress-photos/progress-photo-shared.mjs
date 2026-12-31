import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-2';

/** Prefer a dedicated private bucket; falls back to the feed images bucket. */
export const PROGRESS_BUCKET =
  process.env.PROGRESS_BUCKET || process.env.FEED_BUCKET || '';

export const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
};

/** ~2 MB decoded JPEG (API Gateway allows ~10 MB request bodies). */
export const MAX_IMAGE_BYTES = 2_000_000;

export function docClient() {
  return DynamoDBDocumentClient.from(new DynamoDBClient({ region }));
}

export function s3Client() {
  return new S3Client({ region });
}

export function parseRequestBody(event) {
  if (!event?.body) return {};
  if (typeof event.body === 'object') return event.body;
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  return JSON.parse(raw);
}

export function cognitoSub(event) {
  const authorizer = event.requestContext?.authorizer;
  return authorizer?.claims?.sub || authorizer?.jwt?.claims?.sub || null;
}

export function assertOwner(userId, sub) {
  if (sub && sub !== userId) {
    const error = new Error('userId must match signed-in user');
    error.statusCode = 403;
    throw error;
  }
}

export function normalizeBase64(raw) {
  if (!raw) return null;
  const text = String(raw).trim();
  const marker = 'base64,';
  const index = text.indexOf(marker);
  return index >= 0 ? text.slice(index + marker.length) : text;
}

export function progressPhotoKey(userId, photoId) {
  return `progress/${userId}/${photoId}.jpg`;
}

export function assertOwnedProgressKey(key, userId) {
  const expectedPrefix = `progress/${userId}/`;
  if (!key || typeof key !== 'string' || !key.startsWith(expectedPrefix) || key.includes('..')) {
    const error = new Error('Invalid progress photo key for this user');
    error.statusCode = 403;
    throw error;
  }
  return key;
}

export async function signedProgressGetUrl(s3, key, expiresIn = 3600) {
  if (!PROGRESS_BUCKET) {
    throw new Error('PROGRESS_BUCKET (or FEED_BUCKET) is not set');
  }
  return getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: PROGRESS_BUCKET, Key: key }),
    { expiresIn },
  );
}
