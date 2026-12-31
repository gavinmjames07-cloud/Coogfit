import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const TABLE = process.env.USERS_TABLE || 'CoogFitUsers';
const PROGRESS_BUCKET = process.env.PROGRESS_BUCKET || process.env.FEED_BUCKET || '';
const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-2';

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));
const s3 = new S3Client({ region });

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
};

function cognitoSub(event) {
  const authorizer = event.requestContext?.authorizer;
  return authorizer?.claims?.sub || authorizer?.jwt?.claims?.sub || null;
}

function ownedProgressKey(key, userId) {
  const expected = `progress/${userId}/`;
  return typeof key === 'string' && key.startsWith(expected) && !key.includes('..');
}

async function withSignedProgressPhotos(data, userId) {
  if (!data?.profile || !PROGRESS_BUCKET || !userId) return data;

  const photos = data.profile.progressPhotos;
  if (!Array.isArray(photos) || photos.length === 0) return data;

  const signed = await Promise.all(
    photos.map(async (photo) => {
      if (!photo || typeof photo !== 'object') return photo;
      const cloudKey = String(photo.cloudKey || '').trim();
      if (!ownedProgressKey(cloudKey, userId)) return photo;

      try {
        const downloadUrl = await getSignedUrl(
          s3,
          new GetObjectCommand({ Bucket: PROGRESS_BUCKET, Key: cloudKey }),
          { expiresIn: 3600 },
        );
        return { ...photo, uri: downloadUrl, downloadUrl };
      } catch (error) {
        console.warn('progress photo sign failed', cloudKey, error?.message || error);
        return photo;
      }
    }),
  );

  return {
    ...data,
    profile: {
      ...data.profile,
      progressPhotos: signed,
    },
  };
}

export const handler = async (event) => {
  try {
    const userId = String(event.queryStringParameters?.userId || '').trim();
    const sub = cognitoSub(event);

    if (!userId) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'userId query parameter is required' }),
      };
    }

    if (sub && sub !== userId) {
      return {
        statusCode: 403,
        headers,
        body: JSON.stringify({ error: 'userId must match the signed-in Cognito user' }),
      };
    }

    const result = await doc.send(new GetCommand({ TableName: TABLE, Key: { userId } }));
    const data = await withSignedProgressPhotos(result.Item || null, userId);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ ok: true, data }),
    };
  } catch (error) {
    console.error('load-user-data failed', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: 'Failed to load user data',
        details: error?.message || String(error),
      }),
    };
  }
};
