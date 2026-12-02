import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ArrowUp, ArrowDown, Plus, Copy, Trash2, MousePointer2, SquareDashed, MapPin, Play, Download, PanelLeft, SlidersHorizontal, X } from 'lucide-react';
import Canvas from './Canvas.jsx';
import StepInspector from './StepInspector.jsx';
import ImageEditor from './ImageEditor.jsx';
import AnimationEditor from './AnimationEditor.jsx';
import { transformImageTarget } from '../tour/image-edits.js';
import { effectCss } from '../tour/effects.js';
import { newProject, newStep, sampleProject, uid, reorderStep, incomingLinks, deleteStep, validateProject } from '../tour/model.js';
import { listProjects, loadProject, saveProject, decodeUpload, encodeBlob } from '../tour/storage.js';
import { renderTourHtml } from '../tour/render-html.js';
import HtmlDownload from './HtmlDownload.jsx';
import { downloadFile } from './download.js';
import './styles.css';
import './animation.css';

function Brand() {
  return <span className="brand"><img src={`${import.meta.env.BASE_URL}tour-studio-logo.svg`} width="28" height="28" alt="" aria-hidden="true"/><span>Tour Studio</span></span>;
}
function App() {
  const [project, setProject] = useState(null), [selected, setSelected] = useState(null), [drafts, setDrafts] = useState([]);
  const [status, setStatus] = useState('Saved'), [error, setError] = useState(null), [urls, setUrls] = useState({});
  const [mode, setMode] = useState('select'), [panel, setPanel] = useState('canvas'), [uploading, setUploading] = useState([]);
  const [uploadErrors, setUploadErrors] = useState([]), [issues, setIssues] = useState([]), [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null), [previewWidth, setPreviewWidth] = useState('100%');
  const [remove, setRemove] = useState(null), [replacement, setReplacement] = useState('sequence'), [notice, setNotice] = useState('');
  const [snap, setSnap] = useState(true), [imageEdit, setImageEdit] = useState(null);
  const [workspaceView, setWorkspaceView] = useState('tour');
  const [htmlDialog, setHtmlDialog] = useState(false);
  const archiveInput = useRef(null);
  function getSnapshot() {
    return { project: structuredClone(session.current.project), blobs: new Map(session.current.blobs) };
  }
  async function exportArchive() {
    const snapshot = getSnapshot();
    setBusy(true);
    try {
      const { exportProjectArchive } = await import('../tour/project-archive.js');
      downloadFile(await exportProjectArchive(snapshot.project, snapshot.blobs), snapshot.project.title, '.tour.zip');
    } catch (e) { setError({ message: e.message }); } finally { setBusy(false); }
  }
  async function importArchive(file) {
    if (!file) return;
    setBusy(true); setError(null);
    try {
      const { importProjectArchive } = await import('../tour/project-archive.js');
      const { project, blobs } = await importProjectArchive(file);
      project.revision = await saveProject(project, blobs, 0);
      open(project, blobs);
    } catch (e) { setError({ message: e.message }); } finally { setBusy(false); }
  }
  const session = useRef(null), timer = useRef(null), uploadInput = useRef(null), dragStep = useRef(null), urlCache = useRef({}), previewReturn = useRef(null);
  const step = project?.steps.find(s => s.id === selected), asset = project?.assets.find(a => a.id === step?.assetId);
  useEffect(() => { listProjects().then(setDrafts).catch(e => setError({ message: `Local drafts unavailable: ${e.message}` })); }, []);
  useEffect(() => {
    const beforeUnload = e => { const s = session.current; if (s && s.version !== s.savedVersion) { e.preventDefault(); e.returnValue = ''; } };
    addEventListener('beforeunload', beforeUnload);
    return () => { removeEventListener('beforeunload', beforeUnload); Object.values(urlCache.current).forEach(URL.revokeObjectURL); };
  }, []);
  useEffect(() => {
    if (!remove && !preview) return;
    const previous = document.activeElement;
    const dialog = document.querySelector('.preview-modal,.confirm-modal');
    function keydown(event) {
      if (event.key === 'Escape') { event.preventDefault(); if (preview) endPreview(); else setRemove(null); return; }
      if (event.key !== 'Tab') return;
      const controls = [...dialog.querySelectorAll('button,input,select,textarea,iframe,a[href],summary')].filter(e => !e.disabled && e.getClientRects().length);
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0]?.focus(); }
    }
    document.addEventListener('keydown', keydown);
    return () => { document.removeEventListener('keydown', keydown); previous?.focus(); };
  }, [remove, preview]);
  function showUrls(blobs) {
    const next = Object.fromEntries([...blobs].map(([id, blob]) => [id, URL.createObjectURL(blob)]));
    const previous = urlCache.current;
    urlCache.current = next; setUrls(next);
    requestAnimationFrame(() => Object.values(previous).forEach(URL.revokeObjectURL));
  }
  function open(project, blobs, saved = true) {
    clearTimeout(timer.current);
    session.current = { project, blobs, revision: project.revision, version: 0, savedVersion: saved ? 0 : -1, writing: null };
    setProject(project); setSelected(project.entryStepId ?? project.steps[0]?.id ?? null); showUrls(blobs); setWorkspaceView('tour');
    setError(null); setIssues([]); setUploadErrors([]); setPanel('canvas'); setStatus(saved ? 'Saved' : 'Saving');
    if (!saved) scheduleSave();
  }
  function scheduleSave() { clearTimeout(timer.current); timer.current = setTimeout(() => flush(), 400); }
  function edit(update) {
    const s = session.current;
    if (!s) return;
    s.project = typeof update === 'function' ? update(s.project) : update;
    s.version++; setProject(s.project); setStatus('Saving'); setNotice(''); setIssues([]); scheduleSave();
  }
  async function flush() {
    clearTimeout(timer.current);
    const s = session.current;
    if (!s) return true;
    if (s.writing) return s.writing;
    s.writing = (async () => {
      while (s.savedVersion !== s.version) {
        const version = s.version, snapshot = structuredClone(s.project), blobs = new Map(s.blobs);
        try {
          setStatus('Saving');
          s.revision = await saveProject(snapshot, blobs, s.revision);
          s.savedVersion = version;
          s.project = { ...s.project, revision: s.revision };
          if (session.current === s) setProject(s.project);
        } catch (e) {
          setStatus('Could not save'); setError({ message: e.message, conflict: e.name === 'ConflictError' }); return false;
        }
      }
      setStatus('Saved'); setError(null); return true;
    })();
    try { return await s.writing; } finally { s.writing = null; }
  }
  async function create(sample = false) {
    if (uploading.length || !(await flush())) return;
    setBusy(true);
    try {
      const p = sample ? sampleProject() : newProject(), blobs = new Map();
      if (sample) {
        const images = await Promise.all(p.assets.map(async a => {
          const response = await fetch(`${import.meta.env.BASE_URL}screens/${a.filename}`);
          if (!response.ok) throw new Error(`Could not load ${a.filename}.`);
          const blob = await response.blob(); await decodeUpload(new File([blob], a.filename, { type: a.mimeType }));
          return [a.id, blob];
        }));
        images.forEach(([id, blob]) => blobs.set(id, blob));
      }
      open(p, blobs, false);
    } catch (e) { setError({ message: e.message }); } finally { setBusy(false); }
  }
  async function choose(id) {
    if (uploading.length || !(await flush())) return;
    setBusy(true);
    try { const loaded = await loadProject(id); open(loaded.project, loaded.blobs); }
    catch (e) { setError({ message: e.message }); } finally { setBusy(false); }
  }
  async function projects() {
    if (uploading.length || !(await flush())) return;
    try { setDrafts(await listProjects()); setProject(null); session.current = null; setError(null); }
    catch (e) { setError({ message: e.message }); }
  }
  function changeStep(changes) { edit(p => ({ ...p, steps: p.steps.map(s => s.id === selected ? { ...s, ...changes } : s) })); }
  function addStep(duplicate = false) {
    const s = duplicate && step ? { ...structuredClone(step), id: uid(), name: `${step.name} copy` } : newStep(step?.assetId ?? project.assets[0]?.id ?? null);
    edit(p => {
      const steps = [...p.steps], i = steps.findIndex(s => s.id === selected);
      steps.splice(i + 1, 0, s);
      return { ...p, steps, entryStepId: p.entryStepId ?? s.id };
    });
    setSelected(s.id); setPanel('inspector');
  }
  async function upload(files) {
    const list = [...files]; if (!list.length) return;
    const s = session.current, selectedAtStart = selected;
    setUploading(list.map(f => f.name)); setUploadErrors([]);
    const results = await Promise.allSettled(list.map(async file => ({ file, dimensions: await decodeUpload(file) })));
    const failures = [], additions = [];
    results.forEach((result, index) => {
      if (result.status === 'rejected') failures.push(`${list[index].name}: ${result.reason.message}`);
      else { const { file, dimensions } = result.value, id = uid(); additions.push({ id, filename: file.name, mimeType: file.type, ...dimensions, alt: file.name.replace(/\.[^.]+$/, '') }); s.blobs.set(id, file); }
    });
    if (session.current === s && additions.length) {
      showUrls(s.blobs);
      edit(p => {
        const next = { ...p, assets: [...p.assets, ...additions] };
        const chosen = next.steps.find(st => st.id === selectedAtStart);
        if (chosen && !chosen.assetId) next.steps = next.steps.map(st => st.id === chosen.id ? { ...st, assetId: additions[0].id } : st);
        if (!next.steps.length) { const first = newStep(additions[0].id); next.steps = [first]; next.entryStepId = first.id; setSelected(first.id); }
        return next;
      });
    }
    setUploadErrors(failures); setUploading([]);
    if (uploadInput.current) uploadInput.current.value = '';
  }
  async function generate(fromHere, download) {
    if (uploading.length) { setError({ message: `Wait for upload: ${uploading.join(', ')}` }); return; }
    const snapshot = structuredClone(session.current.project), blobs = new Map(session.current.blobs);
    const found = validateProject(snapshot, new Set(blobs.keys()));
    setIssues(found);
    if (found.some(i => i.severity === 'error')) { setNotice('Review the issues below before previewing or downloading.'); return; }
    setBusy(true);
    try {
      const needed = new Set(snapshot.steps.map(s => s.assetId));
      const encoded = await Promise.all([...needed].map(async id => {
        const a = snapshot.assets.find(a => a.id === id), blob = blobs.get(id);
        try { await decodeUpload(new File([blob], a.filename, { type: a.mimeType })); }
        catch { throw new Error(`${a.filename}: image can no longer be decoded. Upload a replacement.`); }
        return [id, await encodeBlob(blob)];
      }));
      const html = renderTourHtml(snapshot, new Map(encoded), { entryStepId: fromHere ? selected : snapshot.entryStepId });
      if (download) {
        downloadFile(new Blob([html], { type: 'text/html;charset=utf-8' }), snapshot.title, '.html');
        setNotice('HTML download created. Open the downloaded file to play your tour.');
      } else { previewReturn.current = document.activeElement; setPreview(html); }
    } catch (e) { setError({ message: `Could not generate tour: ${e.message}` }); } finally { setBusy(false); }
  }
  function applyImageEdit({ blob, width, height, edit: imageChanges }) {
    const s = session.current, sourceAsset = s.project.assets.find(a => a.id === imageEdit.assetId);
    const sourceStep = s.project.steps.find(st => st.id === imageEdit.stepId);
    if (!sourceAsset || !sourceStep) throw new Error('The source image or step is no longer available.');
    const id = uid(), target = transformImageTarget(sourceStep.target, imageChanges.crop, imageChanges.rotation, imageChanges.flipX, imageChanges.flipY);
    const editedAsset = { id, filename: `${sourceAsset.filename.replace(/\.[^.]+$/, '')}-edited.png`, mimeType: 'image/png', width, height, alt: sourceAsset.alt, derivedFrom: sourceAsset.id };
    s.blobs.set(id, blob); showUrls(s.blobs);
    edit(p => ({ ...p, assets: [...p.assets, editedAsset], steps: p.steps.map(st => st.id === sourceStep.id ? { ...st, assetId: id, target, reviewTarget: !!st.target } : st) }));
    setImageEdit(null);
    setNotice(sourceStep.target && !target ? 'Edited copy saved. The old target was outside the crop; draw a new target.' : 'Edited copy saved. Review the target on the edited screenshot.');
  }
  function endPreview() { setPreview(null); requestAnimationFrame(() => previewReturn.current?.focus()); }
  function removeConfirmed() {
    if (remove.kind === 'step') {
      const next = deleteStep(project, remove.id, replacement === 'sequence' ? { kind: 'sequence' } : { kind: 'step', stepId: replacement });
      edit(next); setSelected(next.steps[Math.min(project.steps.findIndex(s => s.id === remove.id), next.steps.length - 1)]?.id ?? null);
    } else {
      edit(p => ({ ...p, assets: p.assets.filter(a => a.id !== remove.id), steps: p.steps.map(s => s.assetId === remove.id ? { ...s, assetId: replacement, reviewTarget: !!s.target } : s) }));
      session.current.blobs.delete(remove.id); showUrls(session.current.blobs);
    }
    setRemove(null);
  }
  async function saveCopy() {
    const s = session.current, p = { ...structuredClone(s.project), id: uid(), revision: 0, title: `${s.project.title} copy` };
    open(p, new Map(s.blobs), false); await flush();
  }
  async function reloadSaved() {
    try { const loaded = await loadProject(session.current.project.id); open(loaded.project, loaded.blobs); }
    catch (e) { setError({ message: e.message }); }
  }
  const errorBlock = error && <div role="alert" className="error-banner"><span>{error.message} {project && ' Your current edits remain available for preview and download.'}</span>{project && <button onClick={flush}>Retry save</button>}{project && <button onClick={saveCopy}>Save as a new draft</button>}{error.conflict && <button onClick={reloadSaved}>Reload saved draft</button>}<button aria-label="Dismiss error" onClick={() => setError(null)}><X size={16}/></button></div>;
  if (!project) return <div className="home"><header><Brand/><a href="./">View sample tour</a></header><main><div className="home-title"><h1>Screenshot tours</h1><p>Turn a product walkthrough into a file anyone can open.</p></div>{errorBlock}<div className="home-actions"><button className="primary" disabled={busy} onClick={() => create()}><Plus size={17}/>New tour</button><button disabled={busy} onClick={() => create(true)}>Edit sample tour</button><button disabled={busy} onClick={() => archiveInput.current.click()}>Import project</button><input ref={archiveInput} type="file" hidden accept=".zip,application/zip" aria-label="Import project ZIP" onChange={e => { const file = e.target.files[0]; e.target.value = ''; importArchive(file); }}/></div><section className="draft-list"><h2>Local drafts</h2><p className="hint">Saved in this browser on this device.</p>{drafts.length ? drafts.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)).map(p => <button className="draft-row" key={p.id} disabled={busy} onClick={() => choose(p.id)}><span><strong>{p.title}</strong><small>{p.steps.length} steps · {p.assets.length} screenshots</small></span><span>{p.updatedAt ? new Date(p.updatedAt).toLocaleDateString() : 'Draft'} →</span></button>) : <div className="first-draft"><p>No saved tours yet.</p><p>Start with your screenshots, or explore the six-step sample tour.</p></div>}</section></main><footer>No account needed. Your screenshots stay in your browser until you export.</footer></div>;
  return <div className="studio">
    <style>{effectCss}</style>
    <header className="studio-header"><button className="icon-button" aria-label="Back to projects" onClick={projects} disabled={!!uploading.length}><ArrowLeft size={18}/></button><Brand/><div className="tour-title"><h1 className="sr-only">Tour editor</h1><input aria-label="Tour title" value={project.title} onChange={e => edit(p => ({ ...p, title: e.target.value }))}/><span role="status" className={status === 'Could not save' ? 'save-error' : ''}>{status}</span></div><button className="archive-export" disabled={busy || !!uploading.length} title="Export project with screenshots" onClick={exportArchive}>Export project</button>{workspaceView === 'tour' && <div className="header-actions"><button onClick={() => generate(false, false)} disabled={busy || !!uploading.length}><Play size={16}/>Preview</button><button className="primary" onClick={() => setHtmlDialog(true)} disabled={busy || !!uploading.length}><Download size={16}/>Download HTML</button></div>}</header>
    {errorBlock}
    <div className="workspace-tabs" role="tablist" aria-label="Workspace" onKeyDown={e => { if (['ArrowLeft', 'ArrowRight'].includes(e.key) && !uploading.length) { e.preventDefault(); const next = workspaceView === 'tour' ? 'animation' : 'tour'; setWorkspaceView(next); e.currentTarget.querySelector(`#${next}-tab`).focus(); } }}><button id="tour-tab" role="tab" aria-controls="tour-panel" tabIndex={workspaceView === 'tour' ? 0 : -1} aria-selected={workspaceView === 'tour'} disabled={!!uploading.length} onClick={() => setWorkspaceView('tour')}>Tour editor</button><button id="animation-tab" role="tab" aria-controls="animation-panel" tabIndex={workspaceView === 'animation' ? 0 : -1} aria-selected={workspaceView === 'animation'} disabled={!!uploading.length} onClick={() => setWorkspaceView('animation')}>Animation</button></div>
    <div className="workspace-panel" role="tabpanel" id={`${workspaceView}-panel`} aria-labelledby={`${workspaceView}-tab`}>
    {workspaceView === 'animation' ? <AnimationEditor project={project} urls={urls} onChange={animation => edit(p => ({ ...p, animation }))} getSnapshot={getSnapshot} onDownloadHtml={() => setHtmlDialog(true)} onEditStep={id => { if (id) setSelected(id); setWorkspaceView('tour'); setPanel('canvas'); }}/> : <>
    <div className="mobile-tabs"><button aria-pressed={panel === 'steps'} onClick={() => setPanel('steps')}><PanelLeft size={16}/>Steps ({project.steps.length})</button><button aria-pressed={panel === 'canvas'} onClick={() => setPanel('canvas')}>Canvas</button><button aria-pressed={panel === 'inspector'} onClick={() => setPanel('inspector')}><SlidersHorizontal size={16}/>Properties</button></div>
    <div className={`editor-layout panel-${panel}`}>
      <aside className="step-panel" aria-label="Tour steps"><div className="panel-heading"><h2>Steps</h2><span>{project.steps.length}</span></div><button className="add-step" onClick={() => addStep()}><Plus size={16}/>Add step</button><ol className="steps">{project.steps.map((s, index) => <li key={s.id} draggable onDragStart={e => { dragStep.current = s.id; e.dataTransfer.effectAllowed = 'move'; }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (dragStep.current) edit(p => reorderStep(p, dragStep.current, index)); dragStep.current = null; }}>
        <button aria-current={s.id === selected ? 'step' : undefined} className="step-select" onClick={() => { setSelected(s.id); setPanel('canvas'); }}><span className="step-thumb">{urls[s.assetId] ? <img src={urls[s.assetId]} alt=""/> : <SquareDashed size={22}/>}<span>{index + 1}</span></span><span className="step-name">{s.name || 'Unnamed step'}{s.id === project.entryStepId && <small>Start</small>}</span></button>
      </li>)}</ol>{!project.steps.length && <p className="hint">Add your first step to start building.</p>}<div className="step-operations"><button disabled={!step} onClick={() => addStep(true)}><Copy size={15}/>Duplicate</button><button disabled={!step} onClick={() => { setReplacement('sequence'); setRemove({ kind: 'step', id: selected }); }}><Trash2 size={15}/>Delete</button><button disabled={!step || project.steps[0]?.id === selected} onClick={() => edit(p => reorderStep(p, selected, p.steps.findIndex(s => s.id === selected) - 1))}><ArrowUp size={15}/>Move up</button><button disabled={!step || project.steps.at(-1)?.id === selected} onClick={() => edit(p => reorderStep(p, selected, p.steps.findIndex(s => s.id === selected) + 1))}><ArrowDown size={15}/>Move down</button></div><button disabled={!step || selected === project.entryStepId} onClick={() => edit(p => ({ ...p, entryStepId: selected }))}>Set as start</button><div className="local-note"><strong>Browser-local draft</strong><p>Changes save automatically. Download HTML when you’re ready to share.</p></div></aside>
      <main className="workbench" onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }} onDrop={e => { if (e.dataTransfer.files.length) { e.preventDefault(); upload(e.dataTransfer.files); } }}>
        <div className="canvas-toolbar">
          <div className="tool-group" role="group" aria-label="Canvas tools">{[['select', MousePointer2, 'Select / move'], ['rect', SquareDashed, 'Draw rectangle'], ['point', MapPin, 'Place point']].map(([value, Icon, label]) => <button key={value} aria-label={label} aria-pressed={mode === value} disabled={!asset} onClick={() => { setMode(value); setPanel('canvas'); }}><Icon size={16}/><span>{label}</span></button>)}</div>
          <div className="canvas-actions"><button disabled={!asset} onClick={() => setImageEdit({ assetId: asset.id, stepId: step.id })}>Edit screenshot</button><button disabled={!step || busy} onClick={() => generate(true, false)}>Preview from here</button></div>
        </div>
        <label className="snap-toggle"><input type="checkbox" checked={snap} onChange={e => setSnap(e.target.checked)}/>Snap to buttons and existing highlights <span>Hold Alt to draw freely</span></label>
        <div className="canvas-heading"><h2>{step?.name || 'New tour'}</h2><span>{asset ? `${asset.width} × ${asset.height} px` : 'No screenshot selected'}</span></div>
        <Canvas key={selected} step={step} asset={asset} url={urls[step?.assetId]} mode={mode} snap={snap} existingTargets={project.steps.filter(st => st.assetId === step?.assetId && st.target?.kind === 'rect').map(st => st.target)} onTarget={target => changeStep({ target, reviewTarget: false })}/>
        <section className="library" aria-label="Screenshot library"><div className="panel-heading"><h2>Screenshots <span>({project.assets.length})</span></h2><button onClick={() => uploadInput.current.click()} disabled={!!uploading.length}><Plus size={16}/>Upload screenshots</button><input ref={uploadInput} className="sr-only" type="file" multiple accept="image/png,image/jpeg,image/webp" aria-label="Upload screenshot files" onChange={e => upload(e.target.files)}/></div><p className="hint">Drop images here. PNG, JPEG or WebP. Reuse any image across steps.</p>{uploading.length > 0 && <p role="status">Decoding {uploading.join(', ')}…</p>}{uploadErrors.map(message => <p className="upload-error" role="alert" key={message}>{message}</p>)}<div className="asset-list">{project.assets.map(a => <button key={a.id} className={a.id === step?.assetId ? 'selected-asset' : ''} disabled={!step} aria-label={`Use ${a.filename}`} onClick={() => changeStep({ assetId: a.id, reviewTarget: !!step.target && a.id !== step.assetId })}><img src={urls[a.id]} alt=""/><span>{a.filename}</span></button>)}</div>{!project.assets.length && <button className="upload-empty" onClick={() => uploadInput.current.click()}>Choose your first screenshot</button>}</section>
        {(issues.length > 0 || notice) && <div className="validation" aria-live="polite">{notice && <p>{notice}</p>}{issues.map((issue, i) => <button key={i} className={issue.severity} onClick={() => { if (issue.stepId) { setSelected(issue.stepId); setPanel('inspector'); } }}>{issue.severity === 'error' ? 'Fix' : 'Note'} · {project.steps.find(s => s.id === issue.stepId)?.name ?? 'Tour'}: {issue.message}</button>)}</div>}
      </main>
      <StepInspector project={project} step={step} asset={asset} urls={urls} onChange={changeStep} onAssetChange={id => changeStep({ assetId: id, reviewTarget: !!step?.target && id !== step.assetId })} onAssetAlt={alt => edit(p => ({ ...p, assets: p.assets.map(a => a.id === asset.id ? { ...a, alt } : a) }))} onRemoveAsset={id => { setReplacement(project.assets.find(a => a.id !== id)?.id ?? ''); setRemove({ kind: 'asset', id }); }}/>
    </div>
    </>}
    </div>
    {htmlDialog && <HtmlDownload project={project} fromTour={workspaceView === 'tour'} getSnapshot={getSnapshot} downloadTour={() => generate(false, true)} onDescription={description => edit(p => ({ ...p, description }))} onClose={() => setHtmlDialog(false)}/>}
    {imageEdit && <ImageEditor asset={project.assets.find(a => a.id === imageEdit.assetId)} url={urls[imageEdit.assetId]} onApply={applyImageEdit} onClose={() => setImageEdit(null)}/>}
    {remove && <div className="modal-backdrop"><section className="confirm-modal" role="dialog" aria-modal="true" aria-label={remove.kind === 'step' ? 'Delete step' : 'Remove screenshot'}><h2>{remove.kind === 'step' ? 'Delete this step?' : 'Remove this screenshot?'}</h2>{remove.kind === 'step' ? <><p>{incomingLinks(project, remove.id).length ? `Linked from: ${incomingLinks(project, remove.id).map(s => s.name).join(', ')}. Choose where those links should go.` : 'Other steps keep their current configuration.'}</p><label>Redirect incoming links<select value={replacement} onChange={e => setReplacement(e.target.value)}><option value="sequence">Next in sequence</option>{project.steps.filter(s => s.id !== remove.id).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label></> : <><p>{project.steps.filter(s => s.assetId === remove.id).map(s => s.name).join(', ') || 'No steps use this screenshot.'}</p>{project.steps.some(s => s.assetId === remove.id) && <label>Replacement image<select value={replacement} onChange={e => setReplacement(e.target.value)}><option value="">Choose a replacement</option>{project.assets.filter(a => a.id !== remove.id).map(a => <option key={a.id} value={a.id}>{a.filename}</option>)}</select></label>}</>}<div className="modal-actions"><button autoFocus onClick={() => setRemove(null)}>Cancel</button><button className="primary" disabled={remove.kind === 'asset' && project.steps.some(s => s.assetId === remove.id) && !replacement} onClick={removeConfirmed}>{remove.kind === 'step' ? 'Delete step' : 'Remove image'}</button></div></section></div>}
    {preview && <div className="preview-modal" role="dialog" aria-modal="true" aria-label="Tour preview" onKeyDown={e => { if (e.key === 'Escape') endPreview(); }}><header><h2>Tour preview</h2><label>Viewport<select value={previewWidth} onChange={e => setPreviewWidth(e.target.value)}><option value="100%">Desktop</option><option value="768px">Tablet · 768 px</option><option value="390px">Phone · 390 px</option></select></label><button autoFocus onClick={endPreview}><X size={17}/>End preview</button></header><div className="preview-well"><iframe title="Generated tour preview" sandbox="allow-scripts" srcDoc={preview} style={{ width: previewWidth }}/></div></div>}
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
