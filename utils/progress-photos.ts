import * as LegacyFileSystem from 'expo-file-system/legacy';
import { isReadablePhotoUri } from './profile-photo';
import { readImageAsBase64 } from './feed-image';

export type ProgressPhotoRecord = {
  id: string;
  uri: string;
  date: string;
  /** Private S3 object key `progress/{userId}/{id}.jpg` when cloud-backed. */
  cloudKey?: string;
};

export type CloudProgressPhotoMeta = {
  id: string;
  date: string;
  cloudKey: string;
};

function progressPhotoDir(owner: string) {
  const root = LegacyFileSystem.documentDirectory;
  if (!root || !owner) return null;
  return `${root}progress-photos/${owner}/`;
}

async function ensureDir(dir: string) {
  const info = await LegacyFileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await LegacyFileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
}

/** Copy a picker/cache URI into durable per-user storage. */
export async function persistProgressPhotoUri(
  owner: string,
  photoId: string,
  sourceUri: string,
): Promise<string> {
  const dir = progressPhotoDir(owner);
  if (!dir) return sourceUri;

  await ensureDir(dir);
  const dest = `${dir}${photoId}.jpg`;
  if (sourceUri === dest) {
    return (await isReadablePhotoUri(dest)) ? dest : sourceUri;
  }

  await LegacyFileSystem.copyAsync({ from: sourceUri, to: dest });
  return dest;
}

export async function deleteProgressPhotoFile(uri: string | null | undefined) {
  if (!uri) return;
  if (uri.startsWith('http://') || uri.startsWith('https://')) return;
  try {
    const info = await LegacyFileSystem.getInfoAsync(uri);
    if (info.exists) {
      await LegacyFileSystem.deleteAsync(uri, { idempotent: true });
    }
  } catch (error) {
    console.warn('[CoogFit] Progress photo file delete failed:', error);
  }
}

async function downloadProgressPhotoToLocal(
  owner: string,
  photoId: string,
  remoteUrl: string,
): Promise<string | null> {
  const dir = progressPhotoDir(owner);
  if (!dir || !remoteUrl.startsWith('http')) return null;

  try {
    await ensureDir(dir);
    const dest = `${dir}${photoId}.jpg`;
    const result = await LegacyFileSystem.downloadAsync(remoteUrl, dest);
    if (result?.uri && (await isReadablePhotoUri(result.uri))) {
      return result.uri;
    }
  } catch (error) {
    console.warn('[CoogFit] Progress photo download failed:', error);
  }
  return null;
}

/** Keep readable photos only, newest taken date first. Downloads signed URLs to local storage. */
export async function resolveProgressPhotos(
  photos: ProgressPhotoRecord[],
  owner?: string,
): Promise<ProgressPhotoRecord[]> {
  if (!Array.isArray(photos) || photos.length === 0) return [];

  const resolved: ProgressPhotoRecord[] = [];
  for (const photo of photos) {
    if (!photo?.id) continue;

    const id = String(photo.id);
    const date = photo.date || new Date().toISOString();
    const cloudKey = photo.cloudKey ? String(photo.cloudKey) : undefined;
    let uri = photo.uri || '';

    if (uri && !(await isReadablePhotoUri(uri))) {
      uri = '';
    }

    if (uri.startsWith('http') && owner) {
      const local = await downloadProgressPhotoToLocal(owner, id, uri);
      if (local) uri = local;
    }

    if (!uri && cloudKey) {
      // Metadata-only until a signed URL is provided by load-user-data.
      continue;
    }

    if (!uri) continue;

    resolved.push({
      id,
      uri,
      date,
      ...(cloudKey ? { cloudKey } : {}),
    });
  }

  return sortProgressPhotos(resolved);
}

export function sortProgressPhotos(photos: ProgressPhotoRecord[]) {
  return [...photos].sort((a, b) => {
    const byDate = new Date(b.date).getTime() - new Date(a.date).getTime();
    if (byDate !== 0) return byDate;
    return String(b.id).localeCompare(String(a.id));
  });
}

export function createProgressPhotoId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Dynamo-safe metadata only (no local file paths or image bytes). */
export function slimProgressPhotosForCloud(photos: ProgressPhotoRecord[]): CloudProgressPhotoMeta[] {
  if (!Array.isArray(photos)) return [];
  return photos
    .filter((photo) => photo?.id && photo?.cloudKey)
    .map((photo) => ({
      id: String(photo.id),
      date: photo.date || new Date().toISOString(),
      cloudKey: String(photo.cloudKey),
    }));
}

export function mergeProgressPhotoRecords(...lists: ProgressPhotoRecord[][]) {
  const map = new Map<string, ProgressPhotoRecord>();

  const preferUri = (a?: string, b?: string) => {
    const aLocal = a && !a.startsWith('http');
    const bLocal = b && !b.startsWith('http');
    if (aLocal) return a!;
    if (bLocal) return b!;
    return a || b || '';
  };

  for (const list of lists) {
    for (const photo of list || []) {
      if (!photo?.id) continue;
      const prev = map.get(photo.id);
      if (!prev) {
        map.set(photo.id, {
          id: String(photo.id),
          uri: photo.uri || '',
          date: photo.date || new Date().toISOString(),
          ...(photo.cloudKey ? { cloudKey: String(photo.cloudKey) } : {}),
        });
        continue;
      }
      map.set(photo.id, {
        id: prev.id,
        uri: preferUri(prev.uri, photo.uri),
        date: photo.date || prev.date,
        cloudKey: photo.cloudKey || prev.cloudKey,
      });
    }
  }

  return sortProgressPhotos([...map.values()].filter((photo) => photo.uri || photo.cloudKey));
}

/** Prepare JPEG base64 for progress photo upload (reuses feed compression). */
export async function readProgressPhotoAsBase64(uri: string): Promise<string | null> {
  return readImageAsBase64(uri);
}
