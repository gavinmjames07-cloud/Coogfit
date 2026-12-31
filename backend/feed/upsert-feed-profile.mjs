import { cognitoSub, docClient, headers, parseRequestBody, assertOwner } from './feed-shared.mjs';
import { uploadProfileAvatar, saveProfileRecord } from './feed-avatar.mjs';

const doc = docClient();

export const handler = async (event) => {
  try {
    const body = parseRequestBody(event);
    const userId = String(body.userId || '').trim();
    assertOwner(userId, cognitoSub(event));

    if (!userId) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'userId is required' }) };
    }

    const displayName = String(body.displayName || 'Coog Athlete').trim().slice(0, 60) || 'Coog Athlete';
    const avatarUrl = body.imageBase64 ? await uploadProfileAvatar(body.imageBase64, userId) : null;

    if (!avatarUrl && !body.displayName) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'imageBase64 or displayName is required' }),
      };
    }

    const profile = await saveProfileRecord(doc, { userId, displayName, avatarUrl });

    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, profile }) };
  } catch (error) {
    const statusCode = error.statusCode || 500;
    console.error('upsertFeedProfile failed', error);
    return {
      statusCode,
      headers,
      body: JSON.stringify({
        error: 'Failed to update feed profile',
        details: error?.message || String(error),
      }),
    };
  }
};
