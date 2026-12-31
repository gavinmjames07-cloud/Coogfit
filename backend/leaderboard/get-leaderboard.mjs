import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchGetCommand, DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';

const TABLE = process.env.LEADERBOARD_TABLE || 'CoogFitLeaderboard';
const INDEX = process.env.LEADERBOARD_INDEX || 'boardKey-score-index';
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
const PROFILES_TABLE = process.env.FEED_PROFILES_TABLE || 'CoogFitFeedProfiles';

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));

/** @returns {Map<string, string>} userId → avatarUrl */
async function loadProfileAvatars(userIds) {
  const unique = [...new Set(userIds.filter(Boolean))];
  const map = new Map();
  if (!unique.length) return map;

  for (let i = 0; i < unique.length; i += 100) {
    const chunk = unique.slice(i, i + 100);
    const result = await doc.send(
      new BatchGetCommand({
        RequestItems: {
          [PROFILES_TABLE]: {
            Keys: chunk.map((userId) => ({ userId })),
          },
        },
      }),
    );

    for (const item of result.Responses?.[PROFILES_TABLE] || []) {
      if (item?.userId && item.avatarUrl) {
        map.set(item.userId, item.avatarUrl);
      }
    }
  }

  return map;
}

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
};

export const handler = async (event) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(event.queryStringParameters?.limit || 50)));
    const boardKey = resolveBoardKey(event.queryStringParameters?.boardKey);

    const result = await doc.send(
      new QueryCommand({
        TableName: TABLE,
        IndexName: INDEX,
        KeyConditionExpression: 'boardKey = :boardKey',
        ExpressionAttributeValues: { ':boardKey': boardKey },
        ScanIndexForward: false,
        Limit: limit,
      }),
    );

    const sorted = (result.Items || [])
      .filter((item) => item.userId && Number.isFinite(Number(item.score)))
      .sort((a, b) => Number(b.score) - Number(a.score));

    const avatarByUser = await loadProfileAvatars(sorted.map((item) => item.userId));

    const rows = sorted.map((item, index) => ({
      userId: item.userId,
      displayName: item.displayName || 'Coog Athlete',
      score: Number(item.score),
      tag: item.tag || 'Campus Athlete',
      metric: item.metric || '',
      runMiles: Number(item.runMiles || 0),
      streak: Number(item.streak || 0),
      sessions: Number(item.sessions || 0),
      checkIns: Number(item.checkIns || 0),
      badgeBoost: Number(item.badgeBoost || 0),
      avatarUrl: avatarByUser.get(item.userId) || null,
      unlockedBadges: Array.isArray(item.unlockedBadges) ? item.unlockedBadges : [],
      recentAchievements: Array.isArray(item.recentAchievements) ? item.recentAchievements : [],
      rank: index + 1,
      updatedAt: item.updatedAt || null,
    }));

    return { statusCode: 200, headers, body: JSON.stringify({ rows, boardKey }) };
  } catch (error) {
    console.error('get-leaderboard failed', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Failed to load leaderboard', details: error.message }),
    };
  }
};
