import React, { useEffect, useRef, useState } from 'react';
import { newAnimation, validateAnimation } from '../animation/model.js';
import { animationRuntime } from '../animation/player-source.js';
import { renderAnimationHtml } from '../animation/render-html.js';
import { encodeBlob } from '../tour/storage.js';
import { downloadFile } from './download.js';

const layouts = [
  ['tour', 'Interactive tour', 'Viewers click through the steps and follow hotspots.'],
  ['minimal', 'Full-screen animation', 'Fills the window with play/pause and a full-screen button.'],
  ['standard', 'Title, description and controls', 'Includes a timeline, scene navigation and playback controls.'],
  ['only', 'Animation only', 'Plays automatically. Pop-ups use their reading time.']
];

export default function HtmlDownload({ project, fromTour, getSnapshot, downloadTour, onDescription, onClose }) {
  const dialog = useRef(null);
  const [layout, setLayout] = useState(fromTour ? 'tour' : project.animation?.videoOnly ? 'only' : 'standard');
  const [description, setDescription] = useState(project.description ?? '');
  const [working, setWorking] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  async function submit(event) {
    event.preventDefault();
    setWorking(true); setError('');
    try {
      if (layout === 'tour') {
        await downloadTour();
      } else {
        const { project: draft, blobs } = getSnapshot();
        const animation = draft.animation ?? newAnimation(draft);
        const issues = validateAnimation(draft, animation, new Set(blobs.keys()));
        if (issues.length) throw new Error(issues[0].message);
        const steps = new Map(draft.steps.map(step => [step.id, step]));
        const ids = new Set(animation.scenes.map(scene => steps.get(scene.stepId).assetId));
        const assets = new Map(await Promise.all([...ids].map(async id => [id, await encodeBlob(blobs.get(id))])));
        const html = renderAnimationHtml({ ...draft, description }, animation, assets, animationRuntime, layout);
        downloadFile(new Blob([html], { type: 'text/html;charset=utf-8' }), draft.title, '-animation.html');
        if (layout === 'standard' && description !== (draft.description ?? '')) onDescription(description);
      }
      onClose();
    } catch (e) { setError(e.message); setWorking(false); }
  }
  return <dialog className="html-download" aria-labelledby="html-download-title" ref={dialog} onCancel={e => { e.preventDefault(); if (!working) onClose(); }}>
    <form onSubmit={submit}><h2 id="html-download-title">Download HTML</h2>
      <fieldset disabled={working}><legend>How should this file open?</legend>
        {layouts.filter(([id]) => fromTour || id !== 'tour').map(([id, title, hint]) =>
          <label className="layout-choice" key={id}><input type="radio" name="layout" value={id} checked={layout === id} onChange={() => { setLayout(id); setError(''); }}/><span><strong>{title}</strong><small>{hint}</small></span></label>)}
        {layout !== 'tour' && !project.animation && <p className="hint">This animation follows your tour steps in order.</p>}
        {layout === 'standard' && <label className="export-description">Description (optional)<textarea value={description} onChange={e => setDescription(e.target.value)}/></label>}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" disabled={working} onClick={onClose}>Cancel</button><button className="primary" disabled={working}>{working ? 'Preparing file…' : 'Download file'}</button></div>
    </form>
  </dialog>;
}
