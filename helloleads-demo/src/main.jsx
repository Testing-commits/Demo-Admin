import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { screens, steps } from './screens.js';
import { placePopup } from './tour/geometry.js';
import { contentsCss, openTourContents } from './tour/contents.js';
import './styles.css';

const lastStep = steps.length - 1;
const getStepIndex = () => location.hash === '#tour-complete' ? steps.length : Math.max(0, steps.findIndex((step) => `#${step.id}` === location.hash));
const screenshotUrl = (screen) => `${import.meta.env.BASE_URL}screens/${screen.file}`;

function Tour() {
  const [index, setIndex] = useState(getStepIndex);
  const [showTip, setShowTip] = useState(true);
  const finished = index === steps.length;
  const viewer = useRef(null);
  const highlight = useRef(null);
  const tip = useRef(null);
  const reveal = useRef(null);
  const step = steps[Math.min(index, lastStep)];
  const screen = screens[step.screen];
  const [x, y, width, height] = step.target;

  function goTo(next, restart = false) {
    if (next < 0 || next > steps.length) return;
    const hash = next === steps.length ? '#tour-complete' : `#${steps[next].id}`;
    if (location.hash !== hash) history.pushState({ previousTourStep: restart ? null : index }, '', hash);
    setIndex(next); setShowTip(true);
  }

  const hasPrevious = Number.isInteger(history.state?.previousTourStep);
  function back() {
    if (hasPrevious) history.back();
    else goTo(index - 1, true);
  }
  function browse() {
    openTourContents(steps.map(item => item.title), finished ? -1 : index, next => goTo(next));
  }

  useEffect(() => {
    function syncStep() {
      setIndex(getStepIndex());
      setShowTip(true);

    }
    window.addEventListener('hashchange', syncStep);
    window.addEventListener('popstate', syncStep);
    return () => {
      window.removeEventListener('hashchange', syncStep);
      window.removeEventListener('popstate', syncStep);
    };
  }, []);

  useEffect(() => {
    function keyDown(event) {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === 'Escape' && showTip) {
        setShowTip(false);
        requestAnimationFrame(() => reveal.current?.focus());
      }
      if (event.target === viewer.current) return;
      if (event.key === 'ArrowRight' && !finished) {
        event.preventDefault();
        goTo(index + 1);
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        back();
      }
    }
    window.addEventListener('keydown', keyDown);
    return () => window.removeEventListener('keydown', keyDown);
  });

  useEffect(() => {
    if (index >= lastStep) return;
    const nextImage = new Image();
    nextImage.src = screenshotUrl(screens[steps[index + 1].screen]);
  }, [index]);

  useLayoutEffect(() => {
    if (!showTip || finished) return;
    const frame = viewer.current;
    const target = highlight.current;
    const note = tip.current;

    function positionTip() {
      const bounds = target.getBoundingClientRect();
      const p = placePopup(bounds, { width: note.offsetWidth, height: note.offsetHeight }, { width: frame.clientWidth, height: frame.clientHeight }, 'above');
      note.style.left = `${p.x}px`; note.style.top = `${p.y}px`;
      note.style.setProperty('--arrow-x', `${p.arrowX}px`);
      note.toggleAttribute('data-anchored', p.side === 'above');
    }
    positionTip();
    const observer = new ResizeObserver(positionTip);
    observer.observe(frame);
    observer.observe(note);
    return () => {
      observer.disconnect();
    };
  }, [index, showTip, finished]);

  return (
    <main>
      <style>{contentsCss}</style>
      <h1 className="sr-only">Tour Studio interactive tour</h1>
      <div className="viewer" ref={viewer} role="region" aria-label="Sample CRM application screenshot" tabIndex={0}>
        <div className="capture">
          <img key={screen.file} src={screenshotUrl(screen)} width={1440} height={900} alt={screen.alt} draggable={false} />
          <a className="capture-brand" href="./admin.html" aria-label="Open Tour Studio">
            <img src={`${import.meta.env.BASE_URL}tour-studio-logo.svg`} width="32" height="32" alt="" aria-hidden="true" />
          </a>
          {showTip && !finished && (
            <button
              className="highlight"
              type="button"
              ref={highlight}
              aria-label={step.hotspot}
              style={{ left: `${x / 14.4}%`, top: `${y / 9}%`, width: `${width / 14.4}%`, height: `${height / 9}%` }}
              onClick={() => goTo(index + 1)}
            />
          )}
        </div>
      </div>

      {showTip ? (
        <aside key={finished ? 'complete' : 'step'} className={`tip${finished ? ' tip-finished' : ''}`} ref={tip} aria-label="Tour instructions">
          <button className="close" type="button" aria-label="Hide instructions" onClick={() => {
            setShowTip(false);
            requestAnimationFrame(() => reveal.current?.focus());
          }}>×</button>
          <div aria-live="polite">
            <h2>{finished ? 'Tour complete' : step.title}</h2>
            <p>{finished ? 'Create your own walkthrough with screenshots, highlights, and instructions.' : step.text}</p>
          </div>
          {finished ? (
            <div className="controls complete">
              <button type="button" aria-haspopup="dialog" onClick={browse}>Review steps</button>
              <button type="button" onClick={() => goTo(0, true)}>Restart</button>
              <a className="next" href="./admin.html">Open Tour Studio</a>
            </div>
          ) : (
            <div className="controls">
              <button type="button" className="steps-menu" aria-haspopup="dialog" aria-label={`Tour steps, step ${index + 1} of ${steps.length}`} onClick={browse}>Steps {index + 1}/{steps.length} ▾</button>
              <button type="button" disabled={index === 0 && !hasPrevious} onClick={back}>Back</button>
              <button className="next" type="button" onClick={() => goTo(index + 1)}>{index === lastStep ? 'Finish' : 'Next'}</button>
            </div>
          )}
        </aside>
      ) : (
        <button className="reveal" ref={reveal} type="button" onClick={() => {
          setShowTip(true);
          requestAnimationFrame(() => tip.current?.querySelector('.close')?.focus());
        }}>Show instructions</button>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')).render(<Tour />);
