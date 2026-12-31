import { DeleteCommand, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { cognitoSub, docClient, headers, assertOwner, region } from './feed-shared.mjs';

const POSTS_TABLE = process.env.FEED_TABLE || 'CoogFitDailyFeed';
const LIKES_TABLE = process.env.FEED_LIKES_TABLE || 'CoogFeedLikes';
const COMMENTS_TABLE = process.env.FEED_COMMENTS_TABLE || 'CoogFeedComments';
const FEED_BUCKET = process.env.FEED_BUCKET || '';

const doc = docClient();
const s3 = new S3Client({ region });

function s3KeyFromUrl(url) {
  if (!url || !FEED_BUCKET) return null;
  const marker = `.amazonaws.com/`;
  const index = url.indexOf(marker);
  if (index < 0) return null;
  return url.slice(index + marker.length);
}

async function deleteAllForPost(tableName, postId) {
  let lastKey;
  do {
    const page = await doc.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'postId = :postId',
        ExpressionAttributeValues: { ':postId': postId },
        ExclusiveStartKey: lastKey,
      }),
    );
    for (const item of page.Items || []) {
      const key =
        tableName === LIKES_TABLE
          ? { postId, userId: item.userId }
          : { postId, commentId: item.commentId };
      await doc.send(new DeleteCommand({ TableName: tableName, Key: key }));
    }
    lastKey = page.LastEvaluatedKey;
  } while (lastKey);
}

export const handler = async (event) => {
  try {
    const postId = String(event.queryStringParameters?.postId || '').trim();
    const userId = String(event.queryStringParameters?.userId || '').trim();
    assertOwner(userId, cognitoSub(event));

    if (!postId || !userId) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'postId and userId are required' }) };
    }

    const existing = await doc.send(new GetCommand({ TableName: POSTS_TABLE, Key: { postId } }));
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

    await Promise.all([
      deleteAllForPost(LIKES_TABLE, postId),
      deleteAllForPost(COMMENTS_TABLE, postId),
    ]);

    await doc.send(new DeleteCommand({ TableName: POSTS_TABLE, Key: { postId } }));

    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, postId }) };
  } catch (error) {
    const statusCode = error.statusCode || 500;
    console.error('deleteFeedPost failed', error);
    return {
      statusCode,
      headers,
      body: JSON.stringify({ error: 'Failed to delete feed post', details: error?.message || String(error) }),
    };
  }
};
