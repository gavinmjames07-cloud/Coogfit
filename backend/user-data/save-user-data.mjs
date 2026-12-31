import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';

const TABLE = process.env.USERS_TABLE || 'CoogFitUsers';
const MAX_BYTES = 380_000;

const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-2';
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
};

function cognitoSub(event) {
  const authorizer = event.requestContext?.authorizer;
  return authorizer?.claims?.sub || authorizer?.jwt?.claims?.sub || null;
}

function parseRequestBody(event) {
  if (!event?.body) return {};
  if (typeof event.body === 'object') return event.body;

  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;

  const parsed = JSON.parse(raw);
  if (parsed?.body && typeof parsed.body === 'string') {
    return JSON.parse(parsed.body);
  }
  return parsed;
}

export const handler = async (event) => {
  const started = Date.now();
  try {
    const body = parseRequestBody(event);
    const userId = String(body.userId || '').trim();
    const sub = cognitoSub(event);

    if (!userId) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'userId is required' }),
      };
    }

    if (sub && sub !== userId) {
      return {
        statusCode: 403,
        headers,
        body: JSON.stringify({ error: 'userId must match the signed-in Cognito user' }),
      };
    }

    const item = {
      userId,
      email: body.email || null,
      profile: body.profile || {},
      workouts: Array.isArray(body.workouts) ? body.workouts : [],
      favoriteWorkouts: Array.isArray(body.favoriteWorkouts) ? body.favoriteWorkouts : [],
      badges: Array.isArray(body.badges) ? body.badges : [],
      schedule: Array.isArray(body.schedule) ? body.schedule : [],
      settings: body.settings || {},
      updatedAt: new Date().toISOString(),
    };

    const bytes = Buffer.byteLength(JSON.stringify(item), 'utf8');
    if (bytes > MAX_BYTES) {
      return {
        statusCode: 413,
        headers,
        body: JSON.stringify({
          error: 'Save payload too large for DynamoDB (400 KB item limit)',
          bytes,
        }),
      };
    }

    await doc.send(new PutCommand({ TableName: TABLE, Item: item }));

    const workoutCount = item.workouts.length;
    const settingsKeys = Object.keys(item.settings || {}).length;
    const profileKeys = Object.keys(item.profile || {}).length;

    console.log('save-user-data ok', {
      userId,
      bytes,
      workoutCount,
      settingsKeys,
      profileKeys,
      ms: Date.now() - started,
      region,
    });

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        ok: true,
        userId,
        bytes,
        workoutCount,
        settingsKeys,
        profileKeys,
      }),
    };
  } catch (error) {
    console.error('save-user-data failed', { ms: Date.now() - started, error });
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: 'Failed to save user data',
        details: error?.message || String(error),
      }),
    };
  }
};
