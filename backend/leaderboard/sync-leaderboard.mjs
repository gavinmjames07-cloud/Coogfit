import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';

const TABLE = process.env.LEADERBOARD_TABLE || 'CoogFitLeaderboard';
const BOARD_PREFIX = process.env.LEADERBOARD_BOARD_PREFIX || 'campus';

function currentBoardKey() {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${BOARD_PREFIX}:${year}-${month}`;
}

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
};

function cognitoSub(event) {
  const authorizer = event.requestContext?.authorizer;
  return authorizer?.claims?.sub || authorizer?.jwt?.claims?.sub || null;
}

export const handler = async (event) => {
  try {
    const body = JSON.parse(event.body || '{}');
    const userId = String(body.userId || '').trim();
    const score = Number(body.score);

    if (!userId || !Number.isFinite(score)) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'userId and numeric score are required' }),
      };
    }

    const sub = cognitoSub(event);
    if (!sub) {
      return { statusCode: 401, headers, body: JSON.stringify({ error: 'Sign in required' }) };
    }
    if (sub !== userId) {
      return {
        statusCode: 403,
        headers,
        body: JSON.stringify({ error: 'userId must match the signed-in Cognito user' }),
      };
    }

    const boardKey = String(body.boardKey || currentBoardKey()).trim() || currentBoardKey();

    const item = {
      userId,
      boardKey,
      displayName: String(body.displayName || 'Coog Athlete').trim() || 'Coog Athlete',
      score,
      tag: String(body.tag || 'Campus Athlete'),
      metric: String(body.metric || ''),
      runMiles: Number(body.runMiles || 0),
      streak: Number(body.streak || 0),
      sessions: Number(body.sessions || 0),
      checkIns: Number(body.checkIns || 0),
      badgeBoost: Number(body.badgeBoost || 0),
      unlockedBadges: Array.isArray(body.unlockedBadges) ? body.unlockedBadges.slice(0, 32) : [],
      recentAchievements: Array.isArray(body.recentAchievements) ? body.recentAchievements.slice(0, 8) : [],
      updatedAt: new Date().toISOString(),
    };

    await doc.send(new PutCommand({ TableName: TABLE, Item: item }));

    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, userId, score }) };
  } catch (error) {
    console.error('sync-leaderboard failed', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Failed to sync leaderboard entry', details: error.message }),
    };
  }
};
