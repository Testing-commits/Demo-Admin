let database;
export function openDatabase() {
  if (database) return database;
  database = new Promise((resolve, reject) => {
    // Retain the database name so the branding change preserves existing drafts.
    const request = indexedDB.open('helloleads-tour-studio', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('projects', { keyPath: 'id' });
      db.createObjectStore('assets', { keyPath: ['projectId', 'assetId'] });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = null; reject(request.error); };
    request.onblocked = () => { database = null; reject(new Error('Close other Tour Studio tabs to update local storage.')); };
  });
  return database;
}
export async function listProjects() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction('projects').objectStore('projects').getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function loadProject(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['projects', 'assets']);
    const doc = tx.objectStore('projects').get(id);
    const assets = tx.objectStore('assets').getAll(IDBKeyRange.bound([id, ''], [id, '\uffff']));
    tx.oncomplete = () => {
      if (!doc.result) return reject(new Error('Draft was not found.'));
      if (doc.result.schemaVersion !== 1) return reject(new Error('Unknown draft version. The original draft has been preserved.'));
      resolve({ project: doc.result, blobs: new Map(assets.result.map(a => [a.assetId, a.blob])) });
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Loading was interrupted.'));
  });
}
export async function saveProject(project, blobs, expectedRevision) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['projects', 'assets'], 'readwrite');
    const store = tx.objectStore('projects'), assets = tx.objectStore('assets');
    let conflict;
    store.get(project.id).onsuccess = event => {
      const saved = event.target.result;
      if ((saved?.revision ?? 0) !== expectedRevision) {
        conflict = new Error('This draft changed in another tab. Save a copy or reload the saved draft.');
        conflict.name = 'ConflictError';
        tx.abort();
        return;
      }
      try {
        store.put({ ...project, revision: expectedRevision + 1, updatedAt: Date.now() });
        for (const a of project.assets) {
          if (blobs.has(a.id)) assets.put({ projectId: project.id, assetId: a.id, blob: blobs.get(a.id) });
        }
        assets.openCursor(IDBKeyRange.bound([project.id, ''], [project.id, '\uffff'])).onsuccess = e => {
          const cursor = e.target.result;
          if (!cursor) return;
          if (!project.assets.some(a => a.id === cursor.value.assetId)) cursor.delete();
          cursor.continue();
        };
      } catch (e) { conflict = e; tx.abort(); }
    };
    tx.oncomplete = () => resolve(expectedRevision + 1);
    tx.onerror = () => reject(conflict || tx.error || new Error('Could not save draft.'));
    tx.onabort = () => reject(conflict || tx.error || new Error('Saving was interrupted.'));
  });
}
const encoded = new WeakMap();
export function encodeBlob(blob) {
  if (!encoded.has(blob)) encoded.set(blob, new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => { encoded.delete(blob); reject(reader.error); };
    reader.readAsDataURL(blob);
  }));
  return encoded.get(blob);
}
export async function decodeUpload(file) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Use a PNG, JPEG or WebP image.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('Image has no readable pixels.');
    return { width: img.naturalWidth, height: img.naturalHeight };
  } catch { throw new Error('The image could not be decoded.'); }
  finally { URL.revokeObjectURL(url); }
}
