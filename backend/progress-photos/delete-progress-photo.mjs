import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import {
  PROGRESS_BUCKET,
  assertOwnedProgressKey,
  assertOwner,
  cognitoSub,
  headers,
  parseRequestBody,
  progressPhotoKey,
  s3Client,
} from './progress-photo-shared.mjs';

const s3 = s3Client();

export const handler = async (event) => {
  try {
    const body = parseRequestBody(event);
    const query = event.queryStringParameters || {};
    const userId = String(body.userId || query.userId || '').trim();
    const photoId = String(body.photoId || query.photoId || '').trim();
    const rawKey = String(body.cloudKey || query.cloudKey || '').trim();
    assertOwner(userId, cognitoSub(event));

    if (!userId) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'userId is required' }),
      };
    }

    const cloudKey = assertOwnedProgressKey(
      rawKey || (photoId ? progressPhotoKey(userId, photoId) : ''),
      userId,
    );

    if (!PROGRESS_BUCKET) {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({
          error: 'PROGRESS_BUCKET is not set (or FEED_BUCKET fallback)',
        }),
      };
    }

    await s3.send(
      new DeleteObjectCommand({
        Bucket: PROGRESS_BUCKET,
        Key: cloudKey,
      }),
    );

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ ok: true, cloudKey }),
    };
  } catch (error) {
    const statusCode = error.statusCode || 500;
    console.error('deleteProgressPhoto failed', error);
    return {
      statusCode,
      headers,
      body: JSON.stringify({
        error: 'Failed to delete progress photo',
        details: error?.message || String(error),
      }),
    };
  }
};
