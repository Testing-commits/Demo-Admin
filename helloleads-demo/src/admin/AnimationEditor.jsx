import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Plus, Copy, Trash2, ArrowUp, ArrowDown, Download } from 'lucide-react';
import { newAnimation, newScene, moveScene, outputSize, compileTimeline, validateAnimation, popupPlacements, cursorStyles, detailsEnabled } from '../animation/model.js';
import { drawAnimationFrame, captionLayout, detailLayout, resizePreview } from '../animation/renderer.js';
import { loadAnimationImages } from '../animation/assets.js';
import { destination, popupPauseBetween, popupSceneAt } from '../animation/timeline.js';
import { renderAnimationHtml } from '../animation/render-html.js';
import { animationRuntime } from '../animation/player-source.js';
import { encodeBlob } from '../tour/storage.js';
import { uid } from '../tour/model.js';
import { contentsCss, openTourContents } from '../tour/contents.js';
import { popupPositions } from '../tour/geometry.js';
import AnimationDetails from './AnimationDetails.jsx';
import TextField from './TextField.jsx';

const seconds = ms => (ms / 1000).toFixed(1);
function download(blob, title, extension) {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = `${title.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 80) || 'tour'}-animation.${extension}`;
  link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function AnimationEditor({ project, urls, onChange, getSnapshot, onEditStep }) {
  const animation = project.animation, known = animation?.version === 1 && Array.isArray(animation.scenes);
  const [selected, setSelected] = useState(null), [time, setTime] = useState(0), [playing, setPlaying] = useState(false);
  const [autoPaused, setAutoPaused] = useState(null);
  const [videoPopupPreview, setVideoPopupPreview] = useState(false);
  const [images, setImages] = useState(null), [loadError, setLoadError] = useState(''), [message, setMessage] = useState('');
  const [formats, setFormats] = useState([]), [checking, setChecking] = useState(false), [format, setFormat] = useState('mp4');
  const [job, setJob] = useState(null), [progress, setProgress] = useState(0), [rebuild, setRebuild] = useState(false), [pane, setPane] = useState('player'), [addStep, setAddStep] = useState('');
  const canvas = useRef(null), raf = useRef(null), clock = useRef(0), abort = useRef(null), playButton = useRef(null);
  const player = useRef(null), fullButton = useRef(null);
  const [fullPreview, setFullPreview] = useState(false);
  const compiled = useMemo(() => known ? compileTimeline(project, animation) : null, [project, animation]);
  const issues = useMemo(() => known ? validateAnimation(project, animation, new Set(Object.keys(urls))) : [], [project, animation, urls]);
  const size = outputSize(animation?.aspect ?? '16:9', animation?.resolution ?? 720, compiled?.scenes.map(s => s.asset));
  // Source-matched video exports may be much larger than the display.
  const previewSize = animation?.resolution === 'source' ? outputSize(animation.aspect, 'source') : size;
  const captionIssues = useMemo(() => {
    if (!compiled || issues.length) return [];
    const ctx = document.createElement('canvas').getContext('2d'), unit = Math.min(size.width, size.height) / 720;
    return compiled.scenes.flatMap(s => [
      ...(animation.showInstructions && captionLayout(ctx, s, size.width - 84 * unit, unit).height > 190 * unit ? [{ sceneId: s.id, message: 'Instructions are too long for a video caption. Shorten the source text or turn off instructions.' }] : []),
      ...(s.popupStartMs !== null && detailLayout(ctx, s, size.width, size.height).height > size.height - 48 * unit ? [{ sceneId: s.id, message: 'Click details are too long for a video frame. Shorten the popup text.' }] : []),
    ]);
  }, [compiled, issues, size.width, size.height]);
  const errors = [...issues, ...captionIssues], valid = compiled && !errors.length;
  const scene = animation?.scenes?.find(s => s.id === selected), item = compiled?.scenes.find(s => s.id === selected);
  const activePopup = valid && !playing ? popupSceneAt(compiled, time) : null;
  const clickPopup = scene?.clickPopup ?? { enabled: null, holdMs: 3000, content: null, placement: 'source', backdrop: true };
  const showDetails = scene && detailsEnabled(scene, item?.step);
  const imageKey = valid ? [...new Set(compiled.scenes.map(s => s.asset.id))].sort().join('|') : '';
  useEffect(() => {
    if (!animation?.scenes?.some(s => s.id === selected)) setSelected(animation?.scenes?.[0]?.id ?? null);
  }, [animation, selected]);
  useEffect(() => {
    setPlaying(false); setImages(null); setLoadError('');
    if (!imageKey) return;
    let retired = false, resources;
    loadAnimationImages(compiled, urls).then(result => { if (retired) result.dispose(); else { resources = result; setImages(result.images); } }).catch(e => { if (!retired) setLoadError(e.message); });
    return () => { retired = true; cancelAnimationFrame(raf.current); resources?.dispose(); };
  }, [imageKey, urls]);
  useEffect(() => {
    if (!known) return;
    let retired = false; setChecking(true); setFormats([]);
    import('../animation/export-video.js').then(m => m.videoFormats(size.width, size.height, animation.fps)).then(result => { if (!retired) { setFormats(result); setFormat(current => result.some(f => f.id === current) ? current : result[0]?.id ?? ''); } }).catch(() => { if (!retired) setFormats([]); }).finally(() => { if (!retired) setChecking(false); });
    return () => { retired = true; };
  }, [known, size.width, size.height, animation?.fps]);
  useEffect(() => () => { abort.current?.abort(); cancelAnimationFrame(raf.current); }, []);
  useEffect(() => {
    if (compiled && time > compiled.durationMs) { clock.current = compiled.durationMs; setTime(compiled.durationMs); }
    if (!playing && images && valid && canvas.current && compiled.scenes.every(s => images.has(s.asset.id))) drawAnimationFrame(canvas.current, compiled, Math.min(time, compiled.durationMs), images, { interactive: !videoPopupPreview });
  }, [compiled, images, time, playing, valid, videoPopupPreview]);
  useEffect(() => {
    const surface = canvas.current;
    if (!surface || !valid || !images || !compiled.scenes.every(s => images.has(s.asset.id))) return;
    function resize() {
      if (resizePreview(surface, previewSize.width, previewSize.height)) drawAnimationFrame(surface, compiled, clock.current, images, { interactive: !videoPopupPreview });
    }
    const observer = new ResizeObserver(resize);
    observer.observe(surface); window.addEventListener('resize', resize); resize();
    return () => { observer.disconnect(); window.removeEventListener('resize', resize); };
  }, [compiled, valid, images, previewSize.width, previewSize.height, videoPopupPreview]);
  useEffect(() => {
    if (!playing || !images || !valid) return;
    const start = performance.now(), offset = clock.current;
    function tick(now) {
      const next = Math.min(compiled.durationMs, offset + now - start), stop = popupPauseBetween(compiled, clock.current, next), t = stop ? stop.popupStartMs : next;
      if (compiled.scenes.some(s => !images.has(s.asset.id))) { setPlaying(false); return; }
      const frame = drawAnimationFrame(canvas.current, compiled, t, images, { interactive: true });
      clock.current = t; setTime(t); setSelected(frame.scene.id);
      if (stop) { setVideoPopupPreview(false); setAutoPaused(stop.id); setPlaying(false); }
      else if (t >= compiled.durationMs) setPlaying(false); else raf.current = requestAnimationFrame(tick);
    }
    function hidden() { if (document.hidden) setPlaying(false); }
    raf.current = requestAnimationFrame(tick); document.addEventListener('visibilitychange', hidden);
    return () => { cancelAnimationFrame(raf.current); document.removeEventListener('visibilitychange', hidden); };
  }, [playing, compiled, images, valid]);
  useEffect(() => {
    if (!fullPreview) return;
    const leave = () => { setFullPreview(false); fullButton.current?.focus({ preventScroll: true }); };
    const changed = () => { if (!document.fullscreenElement) leave(); };
    const keydown = e => { if (e.key === 'Escape' && !document.fullscreenElement) leave(); };
    // The in-page fallback has the same keyboard scope as native fullscreen.
    const siblings = [];
    for (let node = player.current; node && node !== document.body; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling !== node && !sibling.inert) { sibling.inert = true; siblings.push(sibling); }
      }
    }
    document.addEventListener('fullscreenchange', changed);
    document.addEventListener('keydown', keydown);
    return () => {
      siblings.forEach(el => { el.inert = false; });
      document.removeEventListener('fullscreenchange', changed); document.removeEventListener('keydown', keydown);
      fullButton.current?.focus({ preventScroll: true });
    };
  }, [fullPreview]);
  async function openFullPreview() {
    setPane('player'); setVideoPopupPreview(false); setFullPreview(true);
    try { await player.current.requestFullscreen(); } catch { /* The expanded player also works in embedded browsers. */ }
    player.current?.querySelector('.exit-preview')?.focus({ preventScroll: true });
  }
  function exitFullPreview() {
    if (document.fullscreenElement === player.current) document.exitFullscreen();
    else { setFullPreview(false); fullButton.current?.focus({ preventScroll: true }); }
  }
  function seek(t) {
    setPlaying(false); setAutoPaused(null); setVideoPopupPreview(false); clock.current = t; setTime(t);
    const current = compiled?.scenes.find(s => t < s.endMs) ?? compiled?.scenes.at(-1);
    if (current) setSelected(current.id);
  }
  function update(next) { setPlaying(false); setAutoPaused(null); setMessage(''); onChange(next); }
  function changeDefaultZoom(zoom) {
    // Old drafts stored the former default on every scene.
    const scenes = animation.zoom == null ? animation.scenes.map(s => s.zoom === 1.7 ? { ...s, zoom: null } : s) : animation.scenes;
    update({ ...animation, scenes, zoom });
  }
  function changeScene(changes) { update({ ...animation, scenes: animation.scenes.map(s => s.id === selected ? { ...s, ...changes } : s) }); }
  function changePopup(changes) { if ('enabled' in changes) setVideoPopupPreview(false); changeScene({ clickPopup: { ...clickPopup, ...changes } }); }
  function previewPopup() { seek(item.popupStartMs); setVideoPopupPreview(true); setPane('player'); requestAnimationFrame(() => playButton.current?.focus({ preventScroll: true })); }
  function dismissPopup(resume) { seek(activePopup.popupEndMs); setPlaying(resume); (animation.videoOnly ? canvas.current : playButton.current)?.focus({ preventScroll: true }); }
  function togglePlayback() { if (!valid || !images || job) return; if (activePopup) return dismissPopup(true); if (time >= compiled.durationMs) seek(0); setPlaying(!playing); }
  function select(id) { setSelected(id); seek(compiled.scenes.find(s => s.id === id).startMs); setPane('player'); }
  function browseScenes() {
    setPlaying(false);
    openTourContents(compiled.scenes.map((s, i) => s.step.popup?.title || s.step.name || `Scene ${i + 1}`), compiled.scenes.findIndex(s => s.id === selected),
      index => select(compiled.scenes[index].id), 'Animation scenes');
  }
  function create() { const generated = newAnimation(project); update(known ? { ...animation, scenes: generated.scenes } : generated); seek(0); setRebuild(false); }
  function add(duplicate = false) {
    const next = duplicate && scene ? { ...structuredClone(scene), id: uid() } : newScene(addStep || project.steps[0]?.id);
    if (!next.stepId) return;
    const scenes = [...animation.scenes], index = scenes.findIndex(s => s.id === selected); scenes.splice(index + 1, 0, next);
    update({ ...animation, scenes }); setSelected(next.id);
  }
  async function generate(video) {
    setPlaying(false); setMessage(''); setProgress(0); setJob(video ? 'video' : 'html');
    const controller = new AbortController(); abort.current = controller;
    let resources;
    try {
      const snapshot = getSnapshot(), a = snapshot.project.animation;
      const found = validateAnimation(snapshot.project, a, new Set(snapshot.blobs.keys()));
      if (found.length) throw new Error(found.map(i => i.message).join(' '));
      const timeline = compileTimeline(snapshot.project, a);
      resources = await loadAnimationImages(timeline, snapshot.blobs, controller.signal);
      if (video) {
        const exporter = await import('../animation/export-video.js'), dimensions = outputSize(a.aspect, a.resolution, timeline.scenes.map(s => s.asset));
        const choice = (await exporter.videoFormats(dimensions.width, dimensions.height, a.fps)).find(f => f.id === format);
        if (!choice) throw new Error('This video format is unavailable. Choose another format or download animation HTML.');
        const output = document.createElement('canvas'); output.width = dimensions.width; output.height = dimensions.height;
        const blob = await exporter.exportVideo({ canvas: output, durationMs: timeline.durationMs, fps: a.fps, format: choice.id, codec: choice.codec, signal: controller.signal, onProgress: setProgress, draw: t => drawAnimationFrame(output, timeline, t, resources.images) });
        download(blob, snapshot.project.title, choice.id); setMessage(`${choice.label} download created. ${seconds(timeline.durationMs)} seconds at ${a.fps} fps.`);
      } else {
        const encoded = new Map();
        for (const id of new Set(timeline.scenes.map(s => s.asset.id))) { controller.signal.throwIfAborted(); encoded.set(id, await encodeBlob(snapshot.blobs.get(id))); }
        controller.signal.throwIfAborted();
        download(new Blob([renderAnimationHtml(snapshot.project, a, encoded, animationRuntime)], { type: 'text/html;charset=utf-8' }), snapshot.project.title, 'html');
        setMessage('Animation HTML download created. It plays offline with its screenshots included.');
      }
    } catch (e) { setMessage(e.name === 'AbortError' ? 'Export canceled. Your scenes are unchanged.' : `Could not export: ${e.message}`); }
    finally { resources?.dispose(); abort.current = null; setJob(null); }
  }
  if (!known) return <main className="animation-start"><h2>Create an animation</h2><p>Turn your screenshot steps into a camera-and-cursor walkthrough.</p>{animation && <p role="alert">Unknown animation version. Your saved settings have been preserved.</p>}<button className="primary" disabled={!project.steps.length} onClick={() => animation ? setRebuild(true) : create()}>Create from steps</button><button onClick={() => onEditStep(null)}>Open Tour editor</button>{rebuild && <div className="notice">Replace the saved animation settings with scenes from the current steps?<button onClick={create}>Replace animation settings</button><button onClick={() => setRebuild(false)}>Cancel</button></div>}</main>;
  const positionFields = (key, label) => <div className="geometry-fields">{['x', 'y'].map(axis => <label key={axis}>{label} {axis.toUpperCase()} (%)<input aria-label={`${label} ${axis.toUpperCase()} (%)`} type="number" min="0" max="100" step="0.1" value={Number(((scene[key]?.[axis] ?? .5) * 100).toFixed(2))} onChange={e => changeScene({ [key]: { ...scene[key], [axis]: Math.max(0, Math.min(1, Number(e.target.value) / 100)) } })}/></label>)}</div>;
  return <div className={`animation-studio animation-pane-${pane}`}>
    <style>{contentsCss}</style>
    <div className="animation-heading"><div><h2>Animation</h2><p>{animation.scenes.length} scenes · {seconds(compiled.durationMs)} seconds</p></div><button ref={fullButton} disabled={!valid || !images || !!job} onClick={openFullPreview}>Full-Screen Preview</button><button onClick={() => setRebuild(true)} disabled={!!job}>Rebuild from steps</button></div>
    {rebuild && <div className="animation-notice">Rebuilding replaces scene order, timing, and camera settings.<button onClick={create}>Rebuild scenes</button><button onClick={() => setRebuild(false)}>Cancel</button></div>}
    <div className="animation-panel-tabs"><button aria-pressed={pane === 'scenes'} onClick={() => setPane('scenes')}>Scenes</button><button aria-pressed={pane === 'player'} onClick={() => setPane('player')}>Player</button><button aria-pressed={pane === 'settings'} onClick={() => setPane('settings')}>Settings</button></div>
    <div className="animation-layout">
      <aside className="animation-scenes" aria-label="Animation scenes"><h3>Scenes</h3><ol>{compiled.scenes.map((s, i) => <li key={s.id} draggable={!job} onDragStart={e => e.dataTransfer.setData('text/scene-id', s.id)} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const id = e.dataTransfer.getData('text/scene-id'); if (id) update(moveScene(animation, id, i)); }}><button className="scene-select" aria-current={s.id === selected ? 'true' : undefined} onClick={() => select(s.id)}><span className="scene-thumb">{urls[s.step?.assetId] && <img src={urls[s.step.assetId]} alt=""/>}<span>{i + 1}</span></span><span>{s.step?.name || 'Missing step'}<small>{seconds(s.durationMs)} s</small></span></button></li>)}</ol>
        <label>Step to add<select aria-label="Step to add" value={addStep || project.steps[0]?.id || ''} onChange={e => setAddStep(e.target.value)}>{project.steps.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><button onClick={() => add()} disabled={!project.steps.length || !!job}><Plus size={15}/>Add scene</button>
        <div className="scene-actions"><button onClick={() => add(true)} disabled={!scene || !!job}><Copy size={14}/>Duplicate scene</button><button onClick={() => update({ ...animation, scenes: animation.scenes.filter(s => s.id !== selected) })} disabled={!scene || !!job}><Trash2 size={14}/>Remove scene</button><button onClick={() => update(moveScene(animation, selected, animation.scenes.findIndex(s => s.id === selected) - 1))} disabled={!scene || animation.scenes[0]?.id === selected || !!job}><ArrowUp size={14}/>Move scene up</button><button onClick={() => update(moveScene(animation, selected, animation.scenes.findIndex(s => s.id === selected) + 1))} disabled={!scene || animation.scenes.at(-1)?.id === selected || !!job}><ArrowDown size={14}/>Move scene down</button></div><p className="hint">This is a linear movie. Arrange scenes to choose the path you want to show.</p>
      </aside>
      <main ref={player} role={fullPreview ? 'dialog' : undefined} aria-label={fullPreview ? 'Full-screen preview' : undefined} aria-modal={fullPreview || undefined} className={`animation-player${fullPreview ? ' full-preview' : ''}${animation.videoOnly ? ' video-only' : ''}`}>
        {fullPreview && <button className="exit-preview" onClick={exitFullPreview}>Exit preview</button>}
        <div className="animation-stage" style={{ '--aspect': size.width / size.height }}>{valid && images ? <canvas ref={canvas} width={previewSize.width} height={previewSize.height} role={animation.videoOnly ? 'button' : 'img'} tabIndex={animation.videoOnly ? 0 : undefined} aria-label={animation.videoOnly ? (playing ? 'Pause video' : 'Play video') : 'Animation preview'} onClick={() => { if (animation.videoOnly && !activePopup) togglePlayback(); }} onKeyDown={e => { if (animation.videoOnly && !activePopup && !e.repeat && [' ', 'Enter'].includes(e.key)) { e.preventDefault(); togglePlayback(); } }}/> : <div className="animation-placeholder"><h3>{errors.length ? 'Review scene settings' : loadError ? 'Screenshot unavailable' : animation.scenes.length ? 'Preparing screenshots…' : 'Add your first scene'}</h3><p>{loadError || (errors.length ? 'Choose an issue below to edit the scene.' : 'Scenes reuse the screenshots and targets from your tour.')}</p></div>}{activePopup && images && !videoPopupPreview && <AnimationDetails scene={activePopup} compiled={compiled} time={time} canvas={canvas} focus={autoPaused === activePopup.id} disabled={!!job} onResume={() => dismissPopup(true)} onClose={() => dismissPopup(false)}/>}
        {videoPopupPreview && activePopup && <button className="frame-resume" onClick={() => dismissPopup(true)}>Resume</button>}</div>
        {videoPopupPreview && activePopup && <p className="hint animation-video-preview" role="status">Video frame preview: this is the popup position and backdrop used in the download. Resume continues playback.</p>}
        <div className="playback-controls"><button ref={playButton} disabled={!valid || !images || !!job} onClick={togglePlayback} aria-label={playing ? 'Pause animation' : 'Play animation'}>{playing ? <Pause size={16}/> : <Play size={16}/>}<span>{playing ? 'Pause' : activePopup ? 'Resume' : 'Play'}</span></button><button disabled={!valid || !images || !!job} aria-label="Restart animation" onClick={() => seek(0)}><RotateCcw size={16}/></button>{fullPreview && compiled.scenes.length > 1 && <button type="button" aria-haspopup="dialog" onClick={browseScenes}>Scenes</button>}<button className="compact-downloads" onClick={() => setPane('settings')}>Downloads</button><time>{seconds(time)} / {seconds(compiled.durationMs)} s</time><span>{size.width} × {size.height} · {animation.fps} fps</span></div>
        <label className="timeline-label">Animation time<input aria-label="Animation time" type="range" min="0" max={Math.max(1, compiled.durationMs)} step="1" value={Math.min(time, compiled.durationMs)} disabled={!valid || !images || !!job} onChange={e => seek(Number(e.target.value))}/></label>
        <div className="animation-timeline" aria-label="Scene timeline">{compiled.scenes.map(s => <button key={s.id} style={{ flexGrow: s.durationMs }} aria-label={`Seek to ${s.step?.name || 'missing step'}`} onClick={() => select(s.id)}>{urls[s.step?.assetId] && <img src={urls[s.step.assetId]} alt=""/>}<span>{s.step?.name || 'Missing step'}</span><small>{seconds(s.durationMs)} s</small></button>)}</div>
        {errors.length > 0 && <div className="animation-issues" role="alert">{errors.map((e, i) => <button key={i} onClick={() => { if (e.sceneId) { setSelected(e.sceneId); setPane('settings'); } }}>{e.message}</button>)}</div>}
      </main>
      <aside className="animation-settings" aria-label="Animation settings">
        <section className="animation-export" aria-label="Animation downloads"><h3>Download animation</h3><div><label>Video format<select aria-label="Video format" value={format} disabled={!!job || checking || !formats.length} onChange={e => setFormat(e.target.value)}>{formats.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label><button className="primary" disabled={!valid || !images || !!job || checking || !formats.length} onClick={() => generate(true)}><Download size={15}/>Export video</button><button disabled={!valid || !images || !!job} onClick={() => generate(false)}>Download animation HTML</button></div>
          {checking && <p className="hint">Checking video formats…</p>}{!checking && !formats.length && <p className="hint">{globalThis.isSecureContext === false ? 'Video export requires HTTPS or localhost. Preview and animation HTML downloads are available on this Wi-Fi address.' : 'Video encoding is unavailable in this browser. Animation HTML is available.'}</p>}{job && <div className="animation-progress" role="status"><progress max="1" value={progress}/><span>{job === 'video' ? `Exporting video · ${Math.round(progress * 100)}%` : 'Preparing HTML…'}</span><button onClick={() => abort.current?.abort()}>Cancel export</button></div>}{message && <p role="status" className="animation-message">{message}</p>}
        </section>
        <h3>Output</h3><label>Aspect ratio<select aria-label="Animation aspect ratio" value={animation.aspect} onChange={e => update({ ...animation, aspect: e.target.value })}><option value="16:9">Landscape · 16:9</option><option value="9:16">Portrait · 9:16</option><option value="1:1">Square · 1:1</option></select></label><div className="two-fields"><label>Resolution<select aria-label="Animation resolution" value={animation.resolution} onChange={e => update({ ...animation, resolution: e.target.value === 'source' ? 'source' : Number(e.target.value) })}><option value="source">Match screenshots</option><option value="720">720p</option><option value="1080">1080p</option><option value="2160">2160p</option></select></label><label>Frame rate<select aria-label="Animation frame rate" value={animation.fps} onChange={e => update({ ...animation, fps: Number(e.target.value) })}><option value="24">24 fps</option><option value="30">30 fps</option></select></label></div>
        <label className="animation-check"><input type="checkbox" checked={!!animation.videoOnly} onChange={e => update({ ...animation, videoOnly: e.target.checked })}/>Video only (hide playback controls)</label>
        <label>Default camera zoom ({(animation.zoom ?? 1.7).toFixed(1)}×)<input aria-label="Default camera zoom" type="range" min="1" max="3" step="0.1" value={animation.zoom ?? 1.7} onChange={e => changeDefaultZoom(Number(e.target.value))}/></label>
        <label>Cursor style<select value={animation.cursorStyle ?? 'arrow'} disabled={!animation.showCursor} onChange={e => update({ ...animation, cursorStyle: e.target.value })}>{cursorStyles.map(style => <option key={style} value={style}>{style[0].toUpperCase() + style.slice(1)}</option>)}</select></label>
        {['showCursor', 'cursorTrail', 'showInstructions', 'reducedMotion'].map(key => <label className="animation-check" key={key}><input type="checkbox" checked={animation[key]} disabled={key === 'cursorTrail' && !animation.showCursor} onChange={e => update({ ...animation, [key]: e.target.checked })}/>{({ showCursor: 'Show cursor', cursorTrail: 'Soft cursor trail', showInstructions: 'Show instructions', reducedMotion: 'Reduced motion' })[key]}</label>)}
        {scene && <section><h3>Selected scene</h3><label>Source step<select aria-label="Scene source step" value={scene.stepId} onChange={e => changeScene({ stepId: e.target.value })}>{!item?.step && <option value={scene.stepId}>Missing step</option>}{project.steps.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><div className="two-fields"><label>Duration (s)<input aria-label="Scene duration (s)" type="number" min="1.5" max="30" step="0.1" value={scene.durationMs / 1000} onChange={e => changeScene({ durationMs: Number(e.target.value) * 1000 })}/></label><label>Travel (s)<input aria-label="Cursor travel (s)" type="number" min="0.2" max="3" step="0.1" value={scene.travelMs / 1000} onChange={e => changeScene({ travelMs: Number(e.target.value) * 1000, durationMs: Math.max(scene.durationMs, Number(e.target.value) * 1000 + 600) })}/></label></div><label>Camera zoom ({item.zoom.toFixed(1)}×)<input aria-label="Camera zoom" type="range" min="1" max="3" step="0.1" value={item.zoom} onChange={e => changeScene({ zoom: Number(e.target.value) })}/></label>
          {scene.zoom != null && <button className="text-button" onClick={() => changeScene({ zoom: null })}>Use animation zoom</button>}
          {item?.transitionMs > 0 && <p className="hint">A new screenshot adds {seconds(item.transitionMs)} seconds to zoom out, blend pictures, and settle before cursor movement.</p>}
          <label className="animation-check"><input type="checkbox" checked={scene.focus === null} onChange={e => changeScene({ focus: e.target.checked ? null : destination(item) ?? { x: .5, y: .5 } })}/>Automatic camera focus</label>{scene.focus && positionFields('focus', 'Camera')}
          <label className="animation-check"><input type="checkbox" checked={scene.cursor === null} onChange={e => changeScene({ cursor: e.target.checked ? null : destination(item) ?? { x: .5, y: .5 } })}/>Automatic cursor destination</label>{scene.cursor && positionFields('cursor', 'Cursor')}
          <label className="animation-check"><input type="checkbox" checked={scene.click} onChange={e => changeScene({ click: e.target.checked, clickPopup: { ...clickPopup, enabled: e.target.checked && showDetails } })}/>Simulate click</label>
          <div className="animation-popup-settings"><label className="animation-check"><input type="checkbox" checked={!!showDetails} disabled={!scene.click || !destination(item)} onChange={e => changePopup({ enabled: e.target.checked })}/>Show details after click</label>
            {clickPopup.enabled != null && <button className="text-button" onClick={() => changePopup({ enabled: null })}>Use source step click setting</button>}
            {showDetails && <><p className="hint">Preview and HTML pause until Resume. Videos show details for the reading time below, then continue.</p><label>Video reading time (s)<input aria-label="Popup reading time (s)" type="number" min="0.5" max="30" step="0.5" value={clickPopup.holdMs / 1000} onChange={e => changePopup({ holdMs: Number(e.target.value) * 1000 })}/></label><p className="hint">Adds {seconds(clickPopup.holdMs)} seconds to this scene.</p>
              <label>Popup position<select aria-label="Video popup position" value={clickPopup.placement ?? 'source'} onChange={e => changePopup({ placement: e.target.value })}>{popupPlacements.map(value => <option key={value} value={value}>{value === 'source' ? 'Use source step' : popupPositions[value]}</option>)}</select></label>
              <label>Popup width<select value={clickPopup.size ?? 'source'} onChange={e => changePopup({ size: e.target.value === 'source' ? null : e.target.value })}><option value="source">Use source step</option><option value="compact">Compact</option><option value="standard">Standard</option><option value="wide">Wide</option></select></label>
              <label className="animation-check"><input type="checkbox" checked={clickPopup.backdrop ?? true} onChange={e => changePopup({ backdrop: e.target.checked })}/>Show backdrop behind popup</label>
              <button className="animation-preview-popup" disabled={!valid || !images || !!job || item?.popupStartMs == null} onClick={previewPopup}>Preview popup in video</button><p className="hint">Near-button positions adjust to stay inside the frame. Frame positions are fixed in the video.</p>
              <label className="animation-check"><input type="checkbox" checked={!clickPopup.content} disabled={!item?.step} onChange={e => changePopup({ content: e.target.checked ? null : { title: item.step.popup.title, body: item.step.popup.body, titleMarks: structuredClone(item.step.popup.titleMarks ?? []), bodyMarks: structuredClone(item.step.popup.bodyMarks ?? []) } })}/>Use source step text</label>
              {clickPopup.content && <><TextField label="Detail title" value={clickPopup.content.title} marks={clickPopup.content.titleMarks} onChange={(title, titleMarks) => changePopup({ content: { ...clickPopup.content, title, titleMarks } })}/><TextField label="Detail text" multiline value={clickPopup.content.body} marks={clickPopup.content.bodyMarks} onChange={(body, bodyMarks) => changePopup({ content: { ...clickPopup.content, body, bodyMarks } })}/></>}
            </>}
          </div><button disabled={!item?.step} onClick={() => onEditStep(scene.stepId)}>Edit source step</button><p className="hint">Popup style and highlight effects come from the source step. Camera and cursor positions use screenshot percentages.</p></section>}
      </aside>
    </div>
  </div>;
}
