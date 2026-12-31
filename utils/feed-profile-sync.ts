import { isFeedProfileConfigured, upsertFeedProfile } from '../api';
import { readProfileAvatarAsBase64 } from './feed-image';

export async function syncFeedProfilePhoto(options: {
  userId: string;
  displayName: string;
  photoUri: string | null;
}): Promise<string | null> {
  if (!isFeedProfileConfigured() || !options.userId || !options.photoUri) {
    return null;
  }

  const imageBase64 = await readProfileAvatarAsBase64(options.photoUri);
  if (!imageBase64) {
    return null;
  }

  const profile = await upsertFeedProfile({
    userId: options.userId,
    displayName: options.displayName,
    imageBase64,
  });

  return profile?.avatarUrl ?? null;
}
