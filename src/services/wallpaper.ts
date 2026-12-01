/** The player's own background picture. It stays on this device. */
import { File as DeviceFile, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

const MAX_SIDE = 1280;

/** Returns the address of the stored picture, or `null` when cancelled. */
export async function pickWallpaper(previous: string | null): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  if (result.canceled) return null;
  const { uri } = result.assets[0];
  if (Platform.OS === 'web') return shrink(uri);

  const copy = new DeviceFile(Paths.document, `wallpaper-${Date.now()}.jpg`);
  await new DeviceFile(uri).copy(copy);
  if (previous?.startsWith('file:')) {
    try {
      const old = new DeviceFile(previous);
      if (old.exists) old.delete();
    } catch {
      // A leftover file is harmless.
    }
  }
  return copy.uri;
}

/** Browsers have little storage, so keep a smaller copy. */
function shrink(uri: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = document.createElement('img');
    image.onload = () => {
      const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.naturalWidth * scale);
      canvas.height = Math.round(image.naturalHeight * scale);
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    image.onerror = () => reject(new Error('This picture could not be opened.'));
    image.src = uri;
  });
}
