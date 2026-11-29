import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { screens, steps } from './screens.js';
import './styles.css';

const lastStep = steps.length - 1;
const getStepIndex = () => Math.max(0, steps.findIndex((step) => `#${step.id}` === location.hash));
const screenshotUrl = (screen) => `${import.meta.env.BASE_URL}screens/${screen.file}`;

function Tour() {
  const [index, setIndex] = useState(getStepIndex);
  const [showTip, setShowTip] = useState(true);
  const [finished, setFinished] = useState(false);
  const viewer = useRef(null);
  const highlight = useRef(null);
  const tip = useRef(null);
  const reveal = useRef(null);
  const step = steps[index];
  const screen = screens[step.screen];
  const [x, y, width, height] = step.target;

  function goTo(next) {
    if (next < 0) return;
    setShowTip(true);
    if (next > lastStep) {
      setFinished(true);
      return;
    }
    const hash = `#${steps[next].id}`;
    setIndex(next);
    setFinished(false);
    if (location.hash !== hash) location.hash = hash;
  }

  useEffect(() => {
    function syncStep() {
      setIndex(getStepIndex());
      setShowTip(true);
      setFinished(false);
    }
    window.addEventListener('hashchange', syncStep);
    return () => window.removeEventListener('hashchange', syncStep);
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
        goTo(index - 1);
      }
    }
    window.addEventListener('keydown', keyDown);
    return () => window.removeEventListener('keydown', keyDown);
  });

  useEffect(() => {
    if (index === lastStep) return;
    const nextImage = new Image();
    nextImage.src = screenshotUrl(screens[steps[index + 1].screen]);
  }, [index]);

  useLayoutEffect(() => {
    if (!showTip || finished) {
      viewer.current.style.removeProperty('--tip-room');
      return;
    }
    const frame = viewer.current;
    const target = highlight.current;
    const note = tip.current;

    function positionTip() {
      const bounds = target.getBoundingClientRect();
      const noteWidth = note.offsetWidth;
      const noteHeight = note.offsetHeight;
      const center = bounds.left + bounds.width / 2;
      const left = Math.max(8, Math.min(frame.clientWidth - noteWidth - 8, center - noteWidth / 2));
      const anchored = bounds.top >= noteHeight + 18 && bounds.top < frame.clientHeight &&
        bounds.right > 0 && bounds.left < frame.clientWidth;
      note.style.left = `${left}px`;
      note.style.top = `${Math.max(8, Math.min(frame.clientHeight - noteHeight - 8, bounds.top - noteHeight - 14))}px`;
      note.style.setProperty('--arrow-x', `${Math.min(noteWidth - 15, Math.max(15, center - left))}px`);
      note.toggleAttribute('data-anchored', anchored);
    }

    function frameTarget() {
      const room = Math.max(0, note.offsetHeight + 22 - target.offsetTop);
      frame.style.setProperty('--tip-room', `${room}px`);
      frame.scrollLeft = target.offsetLeft + target.offsetWidth / 2 - frame.clientWidth / 2;
      frame.scrollTop = Math.max(0, target.offsetTop + room - Math.max(note.offsetHeight + 22, frame.clientHeight * .42));
      positionTip();
    }

    frameTarget();
    const observer = new ResizeObserver(frameTarget);
    observer.observe(frame);
    observer.observe(note);
    frame.addEventListener('scroll', positionTip, { passive: true });
    return () => {
      observer.disconnect();
      frame.removeEventListener('scroll', positionTip);
    };
  }, [index, showTip, finished]);

  return (
    <main>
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
        <aside className={`tip${finished ? ' tip-finished' : ''}`} ref={tip} aria-label="Tour instructions">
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
              <button type="button" onClick={() => goTo(0)}>Restart</button>
              <a className="next" href="./admin.html">Open Tour Studio</a>
            </div>
          ) : (
            <div className="controls">
              <span aria-label={`Step ${index + 1} of ${steps.length}`}>{index + 1} / {steps.length}</span>
              <button type="button" disabled={index === 0} onClick={() => goTo(index - 1)}>Back</button>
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
