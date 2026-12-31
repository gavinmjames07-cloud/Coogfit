import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';

const TABLE = process.env.FEED_TABLE || 'CoogFitDailyFeed';
const INDEX = process.env.FEED_INDEX || 'boardKey-createdAt-index';
const BOARD_KEY = process.env.FEED_BOARD_KEY || 'campus';

const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-2';
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
};

export const handler = async (event) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(event.queryStringParameters?.limit || 30)));
    const now = Date.now();

    const result = await doc.send(
      new QueryCommand({
        TableName: TABLE,
        IndexName: INDEX,
        KeyConditionExpression: 'boardKey = :boardKey',
        ExpressionAttributeValues: { ':boardKey': BOARD_KEY },
        ScanIndexForward: false,
        Limit: limit * 2,
      }),
    );

    const posts = (result.Items || [])
      .filter((item) => {
        const expires = new Date(item.expiresAt || 0).getTime();
        return Number.isFinite(expires) && expires > now;
      })
      .slice(0, limit)
      .map((item) => ({
        postId: item.postId,
        userId: item.userId,
        displayName: item.displayName || 'Coog Athlete',
        caption: item.caption || '',
        imageUrl: item.imageUrl || null,
        createdAt: item.createdAt,
        expiresAt: item.expiresAt,
      }));

    return { statusCode: 200, headers, body: JSON.stringify({ posts, boardKey: BOARD_KEY }) };
  } catch (error) {
    console.error('get-feed failed', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Failed to load feed', details: error?.message || String(error) }),
    };
  }
};
