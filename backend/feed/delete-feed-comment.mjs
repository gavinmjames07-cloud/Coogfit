import { cognitoSub, docClient, headers, parseRequestBody, assertOwner } from './feed-shared.mjs';
import { deleteFeedCommentItem } from './feed-comment-delete.mjs';

const POSTS_TABLE = process.env.FEED_TABLE || 'CoogFitDailyFeed';
const COMMENTS_TABLE = process.env.FEED_COMMENTS_TABLE || 'CoogFeedComments';

const doc = docClient();

export const handler = async (event) => {
  try {
    const body = parseRequestBody(event);
    const qs = event.queryStringParameters || {};
    const postId = String(body.postId || qs.postId || '').trim();
    const commentId = String(body.commentId || qs.commentId || '').trim();
    const userId = String(body.userId || qs.userId || '').trim();

    assertOwner(userId, cognitoSub(event));

    if (!postId || !commentId || !userId) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'postId, commentId, and userId are required' }),
      };
    }

    const result = await deleteFeedCommentItem(doc, {
      postsTable: POSTS_TABLE,
      commentsTable: COMMENTS_TABLE,
    }, { postId, commentId, userId });

    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, ...result }) };
  } catch (error) {
    const statusCode = error.statusCode || 500;
    console.error('deleteFeedComment failed', error);
    return {
      statusCode,
      headers,
      body: JSON.stringify({
        error: 'Failed to delete comment',
        details: error?.message || String(error),
      }),
    };
  }
};
