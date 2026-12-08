/**
 * Private video storage and file export. On iOS and Android videos are copied
 * into the app's own document folder, which other apps cannot read. On the web
 * the browser keeps the picked file only for the current page.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

export async function storeVideoPrivately(uri: string, id: string): Promise<string> {
  if (Platform.OS === 'web') return uri;
  const dir = new Directory(Paths.document, 'videos');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const ext = (uri.split('?')[0].match(/\.(\w{2,4})$/)?.[1] ?? 'mp4').toLowerCase();
  const dest = new File(dir, `${id}.${ext}`);
  await new File(uri).copy(dest);
  return dest.uri;
}

export function deleteStoredVideo(uri: string): void {
  if (Platform.OS === 'web') return;
  try {
    const f = new File(uri);
    if (f.exists && uri.includes('/videos/')) f.delete();
  } catch {
    // Already gone.
  }
}

export function deleteAllVideos(): void {
  if (Platform.OS === 'web') return;
  try {
    const dir = new Directory(Paths.document, 'videos');
    if (dir.exists) dir.delete();
  } catch {
    // Nothing to delete.
  }
}

/** Save text to a file and open the share sheet (download on the web). */
export async function exportTextFile(name: string, content: string, mimeType: string): Promise<void> {
  if (Platform.OS === 'web') {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
  else await Share.share({ message: content });
}

/**
 * Render an HTML document to PDF and open the share sheet.
 * On the web the browser print dialog opens for the report (choose "Save as PDF"),
 * because expo-print would print the app page itself there.
 */
export async function exportPdf(name: string, html: string): Promise<void> {
  if (Platform.OS === 'web') {
    const win = window.open('', '_blank');
    if (!win) throw new Error('The browser blocked the print window. Allow pop-ups for this site and try again.');
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
    return;
  }
  const { uri } = await Print.printToFileAsync({ html, margins: { top: 36, bottom: 36, left: 36, right: 36 } });
  const target = new File(Paths.cache, name);
  if (target.exists) target.delete();
  new File(uri).move(target);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(target.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: name });
}
