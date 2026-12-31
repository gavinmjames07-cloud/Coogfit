import { File } from 'expo-file-system';
import * as LegacyFileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';

/** Max JPEG bytes we send to the feed API (matches Lambda after deploy). */
export const FEED_IMAGE_MAX_BYTES = 2_000_000;
/** Max JPEG bytes for campus profile avatars (shared on feed). */
export const FEED_AVATAR_MAX_BYTES = 500_000;

const MAX_EDGE = 1600;
const AVATAR_EDGE = 512;
const JPEG_QUALITY = 0.72;
const AVATAR_QUALITY = 0.82;

async function readUriAsBase64(uri: string): Promise<string | null> {
  try {
    const file = new File(uri);
    if (file.exists) {
      const base64 = await file.base64();
      if (base64) return base64;
    }
  } catch (error) {
    console.warn('[CoogFit] File.base64() failed:', error);
  }

  try {
    return await LegacyFileSystem.readAsStringAsync(uri, {
      encoding: LegacyFileSystem.EncodingType.Base64,
    });
  } catch (error) {
    console.warn('[CoogFit] Legacy read failed:', error);
    return null;
  }
}

function base64ByteLength(base64: string) {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

/** Resize/compress a photo, then return base64 for feed upload. */
export async function readImageAsBase64(uri: string): Promise<string | null> {
  if (!uri || uri.startsWith('http')) return null;

  try {
    let workingUri = uri;

    const resized = await ImageManipulator.manipulateAsync(
      workingUri,
      [{ resize: { width: MAX_EDGE } }],
      { compress: JPEG_QUALITY, format: ImageManipulator.SaveFormat.JPEG },
    );
    workingUri = resized.uri;

    let base64 = await readUriAsBase64(workingUri);
    if (!base64) return null;

    if (base64ByteLength(base64) > FEED_IMAGE_MAX_BYTES) {
      const smaller = await ImageManipulator.manipulateAsync(
        workingUri,
        [{ resize: { width: 1080 } }],
        { compress: 0.55, format: ImageManipulator.SaveFormat.JPEG },
      );
      base64 = await readUriAsBase64(smaller.uri);
    }

    if (!base64) return null;

    if (base64ByteLength(base64) > FEED_IMAGE_MAX_BYTES) {
      throw new Error('Photo is still too large. Try a different image or crop it in Photos first.');
    }

    return base64;
  } catch (error) {
    if (error instanceof Error && error.message.includes('too large')) {
      throw error;
    }
    console.warn('[CoogFit] Could not prepare image for feed upload:', error);
    return null;
  }
}

/** Square crop/compress for profile avatar upload (visible to all Coogs on feed). */
export async function readProfileAvatarAsBase64(uri: string): Promise<string | null> {
  if (!uri || uri.startsWith('http')) return null;

  try {
    const info = await LegacyFileSystem.getInfoAsync(uri);
    if (!info.exists) {
      console.warn('[CoogFit] Profile photo file is missing:', uri);
      return null;
    }

    const resized = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: AVATAR_EDGE, height: AVATAR_EDGE } }],
      { compress: AVATAR_QUALITY, format: ImageManipulator.SaveFormat.JPEG },
    );

    let base64 = await readUriAsBase64(resized.uri);
    if (!base64) return null;

    if (base64ByteLength(base64) > FEED_AVATAR_MAX_BYTES) {
      const smaller = await ImageManipulator.manipulateAsync(
        resized.uri,
        [{ resize: { width: 384, height: 384 } }],
        { compress: 0.65, format: ImageManipulator.SaveFormat.JPEG },
      );
      base64 = await readUriAsBase64(smaller.uri);
    }

    if (!base64 || base64ByteLength(base64) > FEED_AVATAR_MAX_BYTES) {
      throw new Error('Profile photo is too large. Try a smaller image.');
    }

    return base64;
  } catch (error) {
    if (error instanceof Error && error.message.includes('too large')) {
      throw error;
    }
    console.warn('[CoogFit] Could not prepare profile avatar:', error);
    return null;
  }
}
