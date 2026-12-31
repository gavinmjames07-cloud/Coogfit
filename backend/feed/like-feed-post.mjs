import { DeleteCommand, GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { cognitoSub, docClient, headers, parseRequestBody, assertOwner } from './feed-shared.mjs';

const POSTS_TABLE = process.env.FEED_TABLE || 'CoogFitDailyFeed';
const LIKES_TABLE = process.env.FEED_LIKES_TABLE || 'CoogFeedLikes';

const doc = docClient();

export const handler = async (event) => {
  try {
    const body = parseRequestBody(event);
    const postId = String(body.postId || '').trim();
    const userId = String(body.userId || '').trim();
    assertOwner(userId, cognitoSub(event));

    if (!postId || !userId) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'postId and userId are required' }) };
    }

    const post = await doc.send(new GetCommand({ TableName: POSTS_TABLE, Key: { postId } }));
    if (!post.Item) {
      return { statusCode: 404, headers, body: JSON.stringify({ error: 'Post not found' }) };
    }

    const existingLike = await doc.send(
      new GetCommand({ TableName: LIKES_TABLE, Key: { postId, userId } }),
    );

    let liked = false;
    let likeCount = Number(post.Item.likeCount || 0);

    if (existingLike.Item) {
      await doc.send(new DeleteCommand({ TableName: LIKES_TABLE, Key: { postId, userId } }));
      likeCount = Math.max(0, likeCount - 1);
      liked = false;
    } else {
      await doc.send(
        new PutCommand({
          TableName: LIKES_TABLE,
          Item: { postId, userId, createdAt: new Date().toISOString() },
        }),
      );
      likeCount += 1;
      liked = true;
    }

    await doc.send(
      new UpdateCommand({
        TableName: POSTS_TABLE,
        Key: { postId },
        UpdateExpression: 'SET likeCount = :likeCount',
        ExpressionAttributeValues: { ':likeCount': likeCount },
      }),
    );

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ ok: true, postId, liked, likeCount }),
    };
  } catch (error) {
    const statusCode = error.statusCode || 403;
    console.error('likeFeedPost failed', error);
    return {
      statusCode: error.statusCode || 500,
      headers,
      body: JSON.stringify({ error: 'Failed to like feed post', details: error?.message || String(error) }),
    };
  }
};
