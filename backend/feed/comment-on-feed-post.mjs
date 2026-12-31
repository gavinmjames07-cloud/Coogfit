import { PutCommand, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'crypto';
import { cognitoSub, docClient, headers, parseRequestBody, assertOwner } from './feed-shared.mjs';
import { loadProfileAvatars } from './feed-avatar.mjs';
import { deleteFeedCommentItem } from './feed-comment-delete.mjs';

const POSTS_TABLE = process.env.FEED_TABLE || 'CoogFitDailyFeed';
const COMMENTS_TABLE = process.env.FEED_COMMENTS_TABLE || 'CoogFeedComments';

const doc = docClient();

function requestMethod(event) {
  return event.requestContext?.http?.method || event.httpMethod || 'POST';
}

function isDeleteRequest(event, body) {
  if (body.action === 'delete' || body.delete === true) return true;
  return requestMethod(event) === 'DELETE';
}

export const handler = async (event) => {
  try {
    const body = parseRequestBody(event);
    const qs = event.queryStringParameters || {};
    const postId = String(body.postId || qs.postId || '').trim();
    const userId = String(body.userId || qs.userId || '').trim();
    const commentId = String(body.commentId || qs.commentId || '').trim();

    assertOwner(userId, cognitoSub(event));

    if (isDeleteRequest(event, body)) {
      if (!postId || !commentId || !userId) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'postId, commentId, and userId are required to delete' }),
        };
      }

      const result = await deleteFeedCommentItem(doc, {
        postsTable: POSTS_TABLE,
        commentsTable: COMMENTS_TABLE,
      }, { postId, commentId, userId });

      return { statusCode: 200, headers, body: JSON.stringify({ ok: true, ...result }) };
    }

    const displayName = String(body.displayName || 'Coog Athlete').trim().slice(0, 60) || 'Coog Athlete';
    const text = String(body.text || '').trim().slice(0, 280);

    if (!postId || !userId || !text) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'postId, userId, and text are required' }),
      };
    }

    const post = await doc.send(new GetCommand({ TableName: POSTS_TABLE, Key: { postId } }));
    if (!post.Item) {
      return { statusCode: 404, headers, body: JSON.stringify({ error: 'Post not found' }) };
    }

    const createdAt = new Date().toISOString();
    const newCommentId = `${createdAt}#${randomUUID()}`;

    const avatarByUser = await loadProfileAvatars(doc, [userId]);
    const avatarUrl = avatarByUser.get(userId) || null;

    const comment = {
      postId,
      commentId: newCommentId,
      userId,
      displayName,
      text,
      createdAt,
      avatarUrl,
    };

    await doc.send(new PutCommand({ TableName: COMMENTS_TABLE, Item: comment }));

    const commentCount = Number(post.Item.commentCount || 0) + 1;
    await doc.send(
      new UpdateCommand({
        TableName: POSTS_TABLE,
        Key: { postId },
        UpdateExpression: 'SET commentCount = :commentCount',
        ExpressionAttributeValues: { ':commentCount': commentCount },
      }),
    );

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ ok: true, comment, commentCount }),
    };
  } catch (error) {
    const statusCode = error.statusCode || 500;
    console.error('commentOnFeedPost failed', error);
    return {
      statusCode,
      headers,
      body: JSON.stringify({ error: 'Failed to comment on feed post', details: error?.message || String(error) }),
    };
  }
};
