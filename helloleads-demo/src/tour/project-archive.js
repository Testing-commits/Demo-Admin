import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { uid } from './model.js';
import { validTextMarks } from './text.js';
import { decodeUpload } from './storage.js';

const extensions = new Map([['image/png', 'png'], ['image/jpeg', 'jpg'], ['image/webp', 'webp']]);
function screenshotPath(asset, index) {
  const stem = asset.filename.replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 80) || 'screenshot';
  return `screenshots/${index + 1}-${stem}.${extensions.get(asset.mimeType)}`;
}

export async function exportProjectArchive(project, blobs) {
  const files = { 'project.json': strToU8(JSON.stringify({ format: 'tour-studio', version: 1, project }, null, 2)) };
  for (const [i, asset] of project.assets.entries()) {
    const blob = blobs.get(asset.id);
    if (!blob) throw new Error(`Missing screenshot: ${asset.filename}`);
    files[screenshotPath(asset, i)] = new Uint8Array(await blob.arrayBuffer());
  }
  // The source images are already compressed. Stored entries preserve their exact bytes.
  return new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' });
}

function validRows(rows) {
  return Array.isArray(rows) && rows.every(row => typeof row?.id === 'string' && row.id.length && !Object.hasOwn(Object.prototype, row.id)) &&
    new Set(rows.map(row => row.id)).size === rows.length;
}
function validCopy(popup) {
  return ['title', 'body'].every(key => typeof popup?.[key] === 'string' && validTextMarks(popup[key], popup[key + 'Marks']));
}
function validDraft(project) {
  if (project?.schemaVersion !== 1 || typeof project.title !== 'string' || (project.description != null && typeof project.description !== 'string') ||
      !validRows(project.assets) || !validRows(project.steps)) return false;
  if (!project.assets.every(a => typeof a.filename === 'string' && extensions.has(a.mimeType) && Number.isSafeInteger(a.width) && Number.isSafeInteger(a.height))) return false;
  if (!project.steps.every(s => typeof s.name === 'string' && validCopy(s.popup) && s.popup.style &&
      ['foreground', 'background', 'highlight', 'border'].every(key => /^#[0-9a-f]{6}$/i.test(s.popup.style[key])) &&
      Number.isFinite(s.popup.style.radiusPx) && typeof s.next?.kind === 'string' && typeof s.hotspot?.kind === 'string' && (s.zoom == null || Number.isFinite(s.zoom)))) return false;
  const a = project.animation;
  return a == null || a.version === 1 && validRows(a.scenes) && ['16:9', '9:16', '1:1'].includes(a.aspect) &&
    [720, 1080, 2160, 'source'].includes(a.resolution) && (a.zoom == null || Number.isFinite(a.zoom)) &&
    a.scenes.every(s => typeof s.stepId === 'string' && Number.isFinite(s.durationMs) && Number.isFinite(s.travelMs) &&
      (s.zoom == null || Number.isFinite(s.zoom)) && (s.clickPopup?.content == null || validCopy(s.clickPopup.content)));
}

export async function importProjectArchive(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let files, manifest;
  try {
    let remaining = bytes.length;
    files = unzipSync(bytes, { filter(entry) {
      if (entry.name !== 'project.json' && !/^screenshots\/[\w.-]+$/.test(entry.name)) return false;
      // Studio writes stored entries. Verify sizes before allocating space for an entry.
      if (entry.compression !== 0 || entry.originalSize !== entry.size || entry.size > remaining) throw new Error();
      remaining -= entry.size;
      return true;
    } });
    manifest = JSON.parse(strFromU8(files['project.json']));
  } catch { throw new Error('Choose a project ZIP exported by Tour Studio.'); }
  if (manifest?.format !== 'tour-studio' || manifest.version !== 1 || !validDraft(manifest.project)) throw new Error('Unsupported or damaged Tour Studio project.');
  const project = { ...manifest.project, id: uid(), revision: 0 }, blobs = new Map();
  for (const [i, asset] of project.assets.entries()) {
    const data = files[screenshotPath(asset, i)];
    if (!data) throw new Error(`Missing screenshot: ${asset.filename}`);
    const blob = new File([data], asset.filename, { type: asset.mimeType });
    const head = Array.from(data.subarray(0, 12));
    const matchesType = asset.mimeType === 'image/png' ? head.slice(0, 8).join() === '137,80,78,71,13,10,26,10' :
      asset.mimeType === 'image/jpeg' ? head.slice(0, 3).join() === '255,216,255' :
      String.fromCharCode(...head.slice(0, 4), ...head.slice(8)) === 'RIFFWEBP';
    if (!matchesType) throw new Error(`Invalid screenshot: ${asset.filename}`);
    const { width, height } = await decodeUpload(blob);
    if (width !== asset.width || height !== asset.height) throw new Error(`Unexpected screenshot dimensions: ${asset.filename}`);
    blobs.set(asset.id, blob);
  }
  return { project, blobs };
}
