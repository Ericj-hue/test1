/** Where lifting videos are kept on phones. The web version is media.web.ts. */
import { Directory, File, Paths } from 'expo-file-system';

const folder = () => {
  const d = new Directory(Paths.document, 'videos');
  if (!d.exists) d.create();
  return d;
};
/** Copies a picked or recorded video into the app and returns a stable name for it. */
export async function keepVideo(id: string, uri: string): Promise<string> {
  const ext = /\.(mp4|mov|m4v|webm)(\?|$)/i.exec(uri)?.[1]?.toLowerCase() ?? 'mp4';
  const to = new File(folder(), `${id}.${ext}`);
  if (to.exists) to.delete();
  await new File(uri).copy(to);
  return to.name;
}
/** A playable address, or null when the file is not on this device. */
export async function playable(name: string | undefined): Promise<string | null> {
  if (!name) return null;
  const f = new File(folder(), name);
  return f.exists ? f.uri : null;
}
export async function dropVideo(name: string | undefined): Promise<void> {
  if (!name) return;
  const f = new File(folder(), name);
  if (f.exists) f.delete();
}
/** Size in bytes, read without loading the file. */
export async function videoSize(name: string): Promise<number> {
  const f = new File(folder(), name);
  if (!f.exists) throw new Error('That video is not on this device.');
  return f.size ?? 0;
}
export async function readVideo(name: string): Promise<{ data: ArrayBuffer; type: string; size: number }> {
  const f = new File(folder(), name);
  const b = await f.bytes();
  return { data: b.buffer as ArrayBuffer, type: name.endsWith('.mov') ? 'video/quicktime' : 'video/mp4', size: b.byteLength };
}
export async function keepBlob(id: string, blob: Blob): Promise<string> {
  const to = new File(folder(), `${id}.mp4`);
  if (to.exists) to.delete();
  to.create();
  to.write(new Uint8Array(await new Response(blob).arrayBuffer()));
  return to.name;
}
