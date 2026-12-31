import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, DeleteCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3';

const TABLE = process.env.FEED_TABLE || 'CoogFitDailyFeed';
const FEED_BUCKET = process.env.FEED_BUCKET || '';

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

function s3KeyFromUrl(url) {
  if (!url || !FEED_BUCKET) return null;
  const marker = `.amazonaws.com/`;
  const index = url.indexOf(marker);
  if (index < 0) return null;
  return url.slice(index + marker.length);
}

export const handler = async (event) => {
  try {
    const postId = String(event.queryStringParameters?.postId || '').trim();
    const userId = String(event.queryStringParameters?.userId || '').trim();
    const sub = cognitoSub(event);

    if (!postId || !userId) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'postId and userId are required' }) };
    }

    if (!sub) {
      return { statusCode: 401, headers, body: JSON.stringify({ error: 'Sign in required' }) };
    }
    if (sub !== userId) {
      return { statusCode: 403, headers, body: JSON.stringify({ error: 'Not allowed' }) };
    }

    const existing = await doc.send(new GetCommand({ TableName: TABLE, Key: { postId } }));
    if (!existing.Item) {
      return { statusCode: 404, headers, body: JSON.stringify({ error: 'Post not found' }) };
    }

    if (existing.Item.userId !== userId) {
      return { statusCode: 403, headers, body: JSON.stringify({ error: 'You can only delete your own posts' }) };
    }

    const imageKey = s3KeyFromUrl(existing.Item.imageUrl);
    if (imageKey) {
      await s3.send(new DeleteObjectCommand({ Bucket: FEED_BUCKET, Key: imageKey }));
    }

    await doc.send(new DeleteCommand({ TableName: TABLE, Key: { postId } }));

    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, postId }) };
  } catch (error) {
    console.error('delete-feed failed', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Failed to delete feed post', details: error?.message || String(error) }),
    };
  }
};
