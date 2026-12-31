import { DeleteCommand, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';

export async function deleteFeedCommentItem(doc, tables, { postId, commentId, userId }) {
  const { postsTable, commentsTable } = tables;

  const existing = await doc.send(
    new GetCommand({ TableName: commentsTable, Key: { postId, commentId } }),
  );

  if (!existing.Item) {
    const error = new Error('Comment not found');
    error.statusCode = 404;
    throw error;
  }

  if (existing.Item.userId !== userId) {
    const error = new Error('You can only delete your own comments');
    error.statusCode = 403;
    throw error;
  }

  const post = await doc.send(new GetCommand({ TableName: postsTable, Key: { postId } }));
  if (!post.Item) {
    const error = new Error('Post not found');
    error.statusCode = 404;
    throw error;
  }

  await doc.send(new DeleteCommand({ TableName: commentsTable, Key: { postId, commentId } }));

  const commentCount = Math.max(0, Number(post.Item.commentCount || 0) - 1);
  await doc.send(
    new UpdateCommand({
      TableName: postsTable,
      Key: { postId },
      UpdateExpression: 'SET commentCount = :commentCount',
      ExpressionAttributeValues: { ':commentCount': commentCount },
    }),
  );

  return { postId, commentId, commentCount };
}
