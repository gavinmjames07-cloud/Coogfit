import { GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { cognitoSub, docClient, headers } from './feed-shared.mjs';
import { attachAvatars, loadProfileAvatars } from './feed-avatar.mjs';

const POSTS_TABLE = process.env.FEED_TABLE || 'CoogFitDailyFeed';
const INDEX = process.env.FEED_INDEX || 'boardKey-createdAt-index';
const LIKES_TABLE = process.env.FEED_LIKES_TABLE || 'CoogFeedLikes';
const COMMENTS_TABLE = process.env.FEED_COMMENTS_TABLE || 'CoogFeedComments';
const BOARD_KEY = process.env.FEED_BOARD_KEY || 'campus';

const doc = docClient();

async function loadComments(postId, limit = 20) {
  const result = await doc.send(
    new QueryCommand({
      TableName: COMMENTS_TABLE,
      KeyConditionExpression: 'postId = :postId',
      ExpressionAttributeValues: { ':postId': postId },
      ScanIndexForward: true,
      Limit: limit,
    }),
  );

  return (result.Items || []).map((item) => ({
    commentId: item.commentId,
    postId: item.postId,
    userId: item.userId,
    displayName: item.displayName || 'Coog Athlete',
    text: item.text || '',
    createdAt: item.createdAt,
  }));
}

async function viewerLiked(postId, viewerUserId) {
  if (!viewerUserId) return false;
  const result = await doc.send(
    new GetCommand({
      TableName: LIKES_TABLE,
      Key: { postId, userId: viewerUserId },
    }),
  );
  return Boolean(result.Item);
}

export const handler = async (event) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(event.queryStringParameters?.limit || 30)));
    const includeComments = event.queryStringParameters?.includeComments === '1';
    const viewerUserId =
      cognitoSub(event) || String(event.queryStringParameters?.viewerUserId || '').trim() || null;
    const now = Date.now();

    const result = await doc.send(
      new QueryCommand({
        TableName: POSTS_TABLE,
        IndexName: INDEX,
        KeyConditionExpression: 'boardKey = :boardKey',
        ExpressionAttributeValues: { ':boardKey': BOARD_KEY },
        ScanIndexForward: false,
        Limit: limit * 2,
      }),
    );

    const rawPosts = (result.Items || []).filter((item) => {
      const expires = new Date(item.expiresAt || 0).getTime();
      return Number.isFinite(expires) && expires > now;
    }).slice(0, limit);

    const posts = await Promise.all(
      rawPosts.map(async (item) => {
        const postId = item.postId;
        const [likedByMe, comments] = await Promise.all([
          viewerLiked(postId, viewerUserId),
          includeComments ? loadComments(postId) : Promise.resolve([]),
        ]);

        return {
          postId,
          userId: item.userId,
          displayName: item.displayName || 'Coog Athlete',
          caption: item.caption || '',
          imageUrl: item.imageUrl || null,
          createdAt: item.createdAt,
          expiresAt: item.expiresAt,
          likeCount: Number(item.likeCount || 0),
          commentCount: Number(item.commentCount || 0),
          likedByMe,
          comments: includeComments ? comments : undefined,
        };
      }),
    );

    const userIds = posts.flatMap((post) => [
      post.userId,
      ...(post.comments || []).map((c) => c.userId),
    ]);
    const avatarByUser = await loadProfileAvatars(doc, userIds);
    const postsWithAvatars = attachAvatars(posts, avatarByUser);

    return { statusCode: 200, headers, body: JSON.stringify({ posts: postsWithAvatars, boardKey: BOARD_KEY }) };
  } catch (error) {
    console.error('getFeedPosts failed', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Failed to load feed posts', details: error?.message || String(error) }),
    };
  }
};
