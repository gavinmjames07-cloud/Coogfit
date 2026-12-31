import { randomUUID } from 'crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const TABLE = process.env.FEED_TABLE || 'CoogFitDailyFeed';
const BOARD_KEY = process.env.FEED_BOARD_KEY || 'campus';
const FEED_BUCKET = process.env.FEED_BUCKET || '';
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_IMAGE_BYTES = 350_000;

const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-2';
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));
const s3 = new S3Client({ region });

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
};

function parseRequestBody(event) {
  if (!event?.body) return {};
  if (typeof event.body === 'object') return event.body;
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  return JSON.parse(raw);
}

function cognitoSub(event) {
  const authorizer = event.requestContext?.authorizer;
  return authorizer?.claims?.sub || authorizer?.jwt?.claims?.sub || null;
}

async function uploadFeedImage(base64, userId) {
  if (!FEED_BUCKET || !base64) return null;

  const buffer = Buffer.from(String(base64), 'base64');
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('Image too large (max ~350 KB)');
  }

  const key = `feed/${userId}/${randomUUID()}.jpg`;
  await s3.send(
    new PutObjectCommand({
      Bucket: FEED_BUCKET,
      Key: key,
      Body: buffer,
      ContentType: 'image/jpeg',
    }),
  );

  return `https://${FEED_BUCKET}.s3.${region}.amazonaws.com/${key}`;
}

export const handler = async (event) => {
  try {
    const body = parseRequestBody(event);
    const userId = String(body.userId || '').trim();
    const sub = cognitoSub(event);

    if (!userId) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'userId is required' }) };
    }

    if (!sub) {
      return { statusCode: 401, headers, body: JSON.stringify({ error: 'Sign in required' }) };
    }
    if (sub !== userId) {
      return { statusCode: 403, headers, body: JSON.stringify({ error: 'userId must match signed-in user' }) };
    }

    const caption = String(body.caption || '').trim().slice(0, 280);
    const displayName = String(body.displayName || 'Coog Athlete').trim().slice(0, 60) || 'Coog Athlete';
    const imageUrl = await uploadFeedImage(body.imageBase64, userId);

    if (!imageUrl && !caption) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Caption or photo is required' }),
      };
    }

    const now = new Date();
    const postId = randomUUID();
    const createdAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + DAY_MS).toISOString();

    const item = {
      postId,
      boardKey: BOARD_KEY,
      userId,
      displayName,
      caption,
      imageUrl,
      createdAt,
      expiresAt,
    };

    await doc.send(new PutCommand({ TableName: TABLE, Item: item }));

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ ok: true, post: { postId, userId, displayName, caption, imageUrl, createdAt, expiresAt } }),
    };
  } catch (error) {
    console.error('post-feed failed', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Failed to post feed', details: error?.message || String(error) }),
    };
  }
};
