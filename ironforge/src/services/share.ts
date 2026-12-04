/** Sharing cards as images or text, on phones and in browsers. */
import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import { Platform, Share, type View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

export type ViewRef = RefObject<ComponentRef<typeof View> | null>;
export type Outcome = 'shared' | 'copied' | 'saved' | 'cancelled' | 'failed';
const aborted = (e: unknown) => e instanceof Error && e.name === 'AbortError';

function download(uri: string, name: string) {
  const a = document.createElement('a');
  a.href = uri;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
export async function shareImage(view: ViewRef, name: string, save = false): Promise<Outcome> {
  try {
    if (Platform.OS === 'web') {
      const uri = await captureRef(view, { format: 'png', quality: 1, result: 'data-uri' });
      if (!save) {
        const file = new window.File([await (await fetch(uri)).blob()], `${name}.png`, { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({ files: [file] });
            return 'shared';
          } catch (e) {
            if (aborted(e)) return 'cancelled';
          }
        }
      }
      download(uri, `${name}.png`);
      return 'saved';
    }
    const uri = await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile' });
    if (!(await Sharing.isAvailableAsync())) return 'failed';
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    return 'shared';
  } catch {
    return 'failed';
  }
}
export async function shareText(text: string): Promise<Outcome> {
  try {
    if (Platform.OS === 'web') {
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ text });
          return 'shared';
        } catch (e) {
          if (aborted(e)) return 'cancelled';
        }
      }
      await Clipboard.setStringAsync(text);
      return 'copied';
    }
    return (await Share.share({ message: text })).action === Share.dismissedAction ? 'cancelled' : 'shared';
  } catch {
    return 'failed';
  }
}
export async function saveFile(name: string, text: string, type = 'application/json'): Promise<Outcome> {
  try {
    if (Platform.OS === 'web') {
      const url = URL.createObjectURL(new Blob([text], { type }));
      download(url, name);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      return 'saved';
    }
    const f = new File(Paths.cache, name);
    if (f.exists) f.delete();
    f.create();
    f.write(text);
    await Sharing.shareAsync(f.uri, { mimeType: type });
    return 'shared';
  } catch {
    return 'failed';
  }
}
export const outcomeText = (o: Outcome) => ({ copied: 'Copied to the clipboard', saved: 'Saved to your downloads', failed: 'Sharing is not available on this device', shared: null, cancelled: null })[o];
