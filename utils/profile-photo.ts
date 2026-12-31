import * as LegacyFileSystem from 'expo-file-system/legacy';

/** Local picker/cache URIs can expire; documentDirectory copies survive app restarts. */
export async function isReadablePhotoUri(uri: string | null | undefined): Promise<boolean> {
  if (!uri) return false;
  if (uri.startsWith('http://') || uri.startsWith('https://')) return true;
  try {
    const info = await LegacyFileSystem.getInfoAsync(uri);
    return Boolean(info.exists);
  } catch {
    return false;
  }
}

export async function resolveProfilePhotoUri(uri: string | null | undefined): Promise<string | null> {
  if (!uri) return null;
  return (await isReadablePhotoUri(uri)) ? uri : null;
}

export async function persistProfilePhotoUri(owner: string, sourceUri: string): Promise<string> {
  const dir = LegacyFileSystem.documentDirectory;
  if (!dir || !owner) return sourceUri;

  const dest = `${dir}profile-${owner}.jpg`;
  if (sourceUri === dest) {
    return (await isReadablePhotoUri(dest)) ? dest : sourceUri;
  }

  await LegacyFileSystem.copyAsync({ from: sourceUri, to: dest });
  return dest;
}
