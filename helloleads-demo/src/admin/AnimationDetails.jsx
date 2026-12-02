import React, { useLayoutEffect, useRef } from 'react';
import { X, Play } from 'lucide-react';
import { detailContent, evaluateTimeline } from '../animation/timeline.js';
import { animationView, detailAnchor, detailPosition } from '../animation/renderer.js';
import FormattedText from './FormattedText.jsx';

export default function AnimationDetails({ scene, compiled, time, canvas, focus, disabled, onResume, onClose }) {
  const popup = useRef(null), resume = useRef(null), content = detailContent(scene);
  useLayoutEffect(() => {
    const element = popup.current, surface = canvas.current, stage = surface.parentElement;
    function position() {
      const bounds = surface.getBoundingClientRect(), frame = stage.getBoundingClientRect();
      if (!bounds.width || !frame.width) return;
      const state = evaluateTimeline(compiled, time, animationView(surface.width, surface.height, compiled.settings.showInstructions));
      const anchor = detailAnchor(state), scale = bounds.width / surface.width;
      const point = { left: anchor.left * scale, top: anchor.top * scale, width: 0, height: 0 };
      const { x, y } = detailPosition(point, { width: element.offsetWidth, height: element.offsetHeight }, { width: bounds.width, height: bounds.height }, content.placement);
      element.style.left = `${Math.max(8, Math.min(stage.clientWidth - element.offsetWidth - 8, x + bounds.left - frame.left))}px`;
      element.style.top = `${Math.max(8, Math.min(stage.clientHeight - element.offsetHeight - 8, y + bounds.top - frame.top))}px`;
    }
    const observer = new ResizeObserver(position); observer.observe(element); observer.observe(surface); observer.observe(stage); position();
    return () => observer.disconnect();
  }, [compiled, time, canvas, content.placement]);
  useLayoutEffect(() => { if (focus) resume.current?.focus({ preventScroll: true }); }, [focus, scene.id]);
  return <div ref={popup} className="animation-details" role="dialog" aria-modal="false" aria-labelledby="animation-detail-title" style={{ width: ({ compact: 260, wide: 480 })[content.size], background: content.style.background, color: content.style.foreground, borderRadius: content.style.radiusPx }} onKeyDown={e => { if (e.key === 'Escape' && !disabled) { e.preventDefault(); e.stopPropagation(); onClose(); } }}>
    <div className="animation-detail-heading"><h3 id="animation-detail-title"><FormattedText text={content.title} marks={content.titleMarks}/></h3><button aria-label="Close details and stay paused" disabled={disabled} onClick={onClose}><X size={18}/></button></div>
    <div className="animation-detail-body"><FormattedText text={content.body} marks={content.bodyMarks}/></div>
    <div className="animation-detail-actions"><span>Animation paused</span><button ref={resume} className="primary" disabled={disabled} onClick={onResume}><Play size={15}/>Resume</button></div>
  </div>;
}
