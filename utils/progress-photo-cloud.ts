import { isProgressPhotoCloudConfigured, uploadProgressPhoto } from '../api';
import { readProgressPhotoAsBase64, sortProgressPhotos, type ProgressPhotoRecord } from './progress-photos';

/**
 * Upload any local progress photos that are missing a cloudKey.
 * Returns the same array reference when nothing changed.
 */
export async function backupProgressPhotosToCloud(
  owner: string,
  photos: ProgressPhotoRecord[],
): Promise<ProgressPhotoRecord[]> {
  if (!owner || owner === 'guest' || !isProgressPhotoCloudConfigured()) {
    return photos;
  }
  if (!Array.isArray(photos) || photos.length === 0) return photos;

  let changed = false;
  const next: ProgressPhotoRecord[] = [];

  for (const photo of photos) {
    if (photo.cloudKey || !photo.uri || photo.uri.startsWith('http')) {
      next.push(photo);
      continue;
    }

    try {
      const imageBase64 = await readProgressPhotoAsBase64(photo.uri);
      if (!imageBase64) {
        console.warn('[CoogFit] Skipping progress photo backup — could not read', photo.id);
        next.push(photo);
        continue;
      }

      const uploaded = await uploadProgressPhoto({
        userId: owner,
        photoId: photo.id,
        date: photo.date,
        imageBase64,
      });

      changed = true;
      next.push({
        ...photo,
        cloudKey: uploaded.cloudKey,
      });
    } catch (error) {
      console.warn('[CoogFit] Progress photo backup failed for', photo.id, error);
      next.push(photo);
    }
  }

  return changed ? sortProgressPhotos(next) : photos;
}
