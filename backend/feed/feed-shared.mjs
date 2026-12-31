import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

export const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-2';

export const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
};

export function docClient() {
  return DynamoDBDocumentClient.from(new DynamoDBClient({ region }));
}

export function parseRequestBody(event) {
  if (!event?.body) return {};
  if (typeof event.body === 'object') return event.body;
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  return JSON.parse(raw);
}

export function cognitoSub(event) {
  const authorizer = event.requestContext?.authorizer;
  return authorizer?.claims?.sub || authorizer?.jwt?.claims?.sub || null;
}

/** Rejects the request unless API Gateway verified a signed-in user who matches userId. */
export function assertOwner(userId, sub) {
  if (!sub) {
    const error = new Error('Sign in required');
    error.statusCode = 401;
    throw error;
  }
  if (sub !== userId) {
    const error = new Error('userId must match signed-in user');
    error.statusCode = 403;
    throw error;
  }
}
