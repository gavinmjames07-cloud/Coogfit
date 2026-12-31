import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';

const TABLE = process.env.LEADERBOARD_TABLE || 'CoogFitLeaderboard';
const BOARD_PREFIX = process.env.LEADERBOARD_BOARD_PREFIX || 'campus';

/** The app sends campus:YYYY-MM. Anything else falls back to the current month in Central time. */
function currentBoardKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const part = (type) => parts.find((p) => p.type === type).value;
  return `${BOARD_PREFIX}:${part('year')}-${part('month')}`;
}

function resolveBoardKey(value) {
  const key = String(value || '').trim();
  const month = key.startsWith(`${BOARD_PREFIX}:`) ? key.slice(BOARD_PREFIX.length + 1) : '';
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? key : currentBoardKey();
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

    const boardKey = resolveBoardKey(body.boardKey);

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
