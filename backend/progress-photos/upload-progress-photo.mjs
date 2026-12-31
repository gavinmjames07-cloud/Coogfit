import { PutObjectCommand } from '@aws-sdk/client-s3';
import {
  MAX_IMAGE_BYTES,
  PROGRESS_BUCKET,
  assertOwner,
  cognitoSub,
  headers,
  normalizeBase64,
  parseRequestBody,
  progressPhotoKey,
  region,
  s3Client,
  signedProgressGetUrl,
} from './progress-photo-shared.mjs';

const s3 = s3Client();

export const handler = async (event) => {
  try {
    const body = parseRequestBody(event);
    const userId = String(body.userId || '').trim();
    const photoId = String(body.photoId || '').trim();
    const date = String(body.date || new Date().toISOString());
    assertOwner(userId, cognitoSub(event));

    if (!userId || !photoId) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'userId and photoId are required' }),
      };
    }

    if (!PROGRESS_BUCKET) {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({
          error: 'PROGRESS_BUCKET is not set (or FEED_BUCKET fallback)',
        }),
      };
    }

    const normalized = normalizeBase64(body.imageBase64);
    if (!normalized) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'imageBase64 is required' }),
      };
    }

    const buffer = Buffer.from(normalized, 'base64');
    if (!buffer.length) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Photo data was empty — try choosing the image again' }),
      };
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
      return {
        statusCode: 413,
        headers,
        body: JSON.stringify({ error: 'Image too large (max ~2 MB). Try a smaller photo.' }),
      };
    }

    const cloudKey = progressPhotoKey(userId, photoId);
    await s3.send(
      new PutObjectCommand({
        Bucket: PROGRESS_BUCKET,
        Key: cloudKey,
        Body: buffer,
        ContentType: 'image/jpeg',
        // Private by default — do not add public-read ACL.
      }),
    );

    const downloadUrl = await signedProgressGetUrl(s3, cloudKey, 3600);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        ok: true,
        photo: {
          id: photoId,
          date,
          cloudKey,
          downloadUrl,
          bucket: PROGRESS_BUCKET,
          region,
        },
      }),
    };
  } catch (error) {
    const statusCode = error.statusCode || 500;
    console.error('uploadProgressPhoto failed', error);
    return {
      statusCode,
      headers,
      body: JSON.stringify({
        error: 'Failed to upload progress photo',
        details: error?.message || String(error),
      }),
    };
  }
};
