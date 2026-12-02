/** Lifting videos in the browser, kept in IndexedDB on this computer. */
function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open('ironforge-videos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('v');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction('v', mode);
    const r = f(t.objectStore('v'));
    t.oncomplete = () => { db.close(); ok(r.result); };
    t.onerror = () => { db.close(); no(t.error); };
    t.onabort = () => { db.close(); no(t.error ?? new Error('There is not enough space for this video.')); };
  });
}
const urls = new Map<string, string>();

export async function keepBlob(id: string, blob: Blob): Promise<string> {
  await run('readwrite', (s) => s.put(blob, id));
  urls.delete(id);
  return id;
}
export async function keepVideo(id: string, uri: string): Promise<string> {
  return keepBlob(id, await (await fetch(uri)).blob());
}
export async function playable(name: string | undefined): Promise<string | null> {
  if (!name) return null;
  if (urls.has(name)) return urls.get(name)!;
  const b = await run<Blob | undefined>('readonly', (s) => s.get(name));
  if (!b) return null;
  const u = URL.createObjectURL(b);
  urls.set(name, u);
  return u;
}
export async function dropVideo(name: string | undefined): Promise<void> {
  if (!name) return;
  await run('readwrite', (s) => s.delete(name));
  const u = urls.get(name);
  if (u) URL.revokeObjectURL(u);
  urls.delete(name);
}
export async function videoSize(name: string): Promise<number> {
  return (await readVideo(name)).size;
}
export async function readVideo(name: string): Promise<{ data: Blob; type: string; size: number }> {
  const b = await run<Blob | undefined>('readonly', (s) => s.get(name));
  if (!b) throw new Error('That video is not on this device.');
  return { data: b, type: b.type || 'video/mp4', size: b.size };
}
