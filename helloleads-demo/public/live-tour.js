(() => {
  if (window.HelloLeadsTour) return;

  const helloLeadsSteps = [
    {
      route: '#/dashboard',
      targets: ['a[ng-click*="switchTabv1(1)"]'],
      title: 'Read your lead stages',
      text: 'See how many leads are at each stage. Select a count to open the matching leads.',
    },
    {
      route: '#/events',
      targets: ['#createListBtn'],
      title: 'Organize leads in lists',
      text: 'Choose Create List to group leads from an event, a source, or a team.',
    },
    {
      route: '#/viewLeads',
      targets: ["th[ng-click*=\"sortColumn('name')\"]", '[ng-click="toggleSearchBar()"]'],
      title: 'Find and open a lead',
      text: 'Search for a lead or filter by list or stage. Open a lead to review its details and set a follow-up.',
    },
    {
      route: '#/followupCalendar',
      targets: ['.fuc-title'],
      title: 'Review the follow-up calendar',
      text: 'Check what’s scheduled across your leads and which items need your attention.',
    },
  ];

  let stop;
  const sessionKey = 'helloleads-tour.active.v2';
  const screen = () => location.pathname + location.search + location.hash;
  function routeURL(route) {
    if (typeof route !== 'string' || !/^(?:\/|#)/.test(route) || /^\/[/\\]/.test(route)) {
      throw new TypeError('Use an application path or hash for the screen.');
    }
    const url = new URL(route, location.href);
    if (url.origin !== location.origin || url.protocol !== location.protocol) throw new TypeError('Tour screens must belong to this application.');
    return url;
  }
  function onScreen(step) {
    if (!step.route) return true;
    if (step.route.startsWith('#/') && !step.route.includes('?')) return location.hash.split('?')[0] === step.route;
    return routeURL(step.route).href === location.href;
  }
  function clearSession() {
    try { sessionStorage.removeItem(sessionKey); } catch {}
  }
  function targetLabel(el) {
    const text = el.labels?.[0]?.textContent ?? (el.matches('button,a,label,[role=button],[role=tab],h1,h2,h3,h4') ? el.textContent : '');
    return text.trim().replace(/\s+/g, ' ');
  }
  window.HelloLeadsTour = {
    start, screen, onScreen, validate, targetLabel, close: () => stop?.(),
    preset: () => helloLeadsSteps.map(step => ({ ...step, targets: [...step.targets] })),
  };

  function start(config) {
    if (config === undefined && (stop || location.origin !== 'https://app.helloleads.io')) return;
    const index = config === undefined ? Math.max(0, helloLeadsSteps.findIndex(onScreen)) : 0;
    run(config === undefined ? helloLeadsSteps : config, index);
  }

  function validate(source) {
    if (!Array.isArray(source) || !source.length) throw new TypeError('Supply at least one tour step.');
    const fragment = document.createDocumentFragment();
    return source.map((step, index) => {
      const targets = step?.target === undefined ? step?.targets : [step.target];
      if (!Array.isArray(targets) || !targets.length || !targets.every(s => typeof s === 'string' && s.trim())
          || typeof step.title !== 'string' || !step.title.trim() || typeof step.text !== 'string' || !step.text.trim()) {
        throw new TypeError('Invalid tour step ' + (index + 1) + '. Check the target, title and text.');
      }
      if (step.route !== undefined) routeURL(step.route);
      if (step.targetText !== undefined && typeof step.targetText !== 'string') throw new TypeError('The target label must be text.');
      for (const selector of targets) fragment.querySelector(selector);
      return { ...step, targets: [...targets] };
    });
  }

  function run(source, index) {
    const steps = validate(source);
    stop?.();
    let opener = document.activeElement;
    while (opener?.shadowRoot?.activeElement) opener = opener.shadowRoot.activeElement;
    const host = document.createElement('div');
    host.setAttribute('data-helloleads-tour-ui', '');
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host { all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; }
        aside { position: absolute; box-sizing: border-box; width: min(360px, calc(100vw - 16px)); max-height: calc(100vh - 16px); overflow-wrap: anywhere; padding: 12px 14px 10px; border: 1px solid #72a88b; border-radius: 10px; color: #152923; background: white; box-shadow: 0 5px 20px #122e2333; font: 14px/1.42 system-ui, sans-serif; pointer-events: auto; }
        aside[data-anchored]::after { position: absolute; content: ''; left: var(--tip-x); bottom: -6px; width: 10px; height: 10px; background: white; border-right: 1px solid #72a88b; border-bottom: 1px solid #72a88b; transform: translateX(-50%) rotate(45deg); }
        aside[data-anchored="below"]::after { top: -6px; bottom: auto; transform: translateX(-50%) rotate(225deg); }
        h2 { margin: 0 34px 4px 0; max-height: 24vh; overflow: auto; font: 650 17px/1.2 system-ui, sans-serif; }
        p { margin: 0; max-height: 38vh; overflow: auto; white-space: pre-line; color: #435c50; }
        footer { display: flex; gap: 6px; align-items: center; margin-top: 8px; }
        footer span { color: #435c50; margin-right: auto; }
        button { font: inherit; background: white; border: 1px solid #ceded5; color: #153c2e; border-radius: 6px; padding: 5px 10px; cursor: pointer; }
        button:focus-visible { outline: 2px solid #16734e; outline-offset: 2px; }
        button:disabled { opacity: .44; cursor: default; }
        .close { position: absolute; right: 8px; top: 5px; border: 0; font-size: 20px; padding: 0 6px; }
        .next { background: #164e3a; color: white; border-color: #164e3a; }
        .spot { position: absolute; box-sizing: border-box; border: 2px solid #21835d; border-radius: 6px; }
        @media (pointer: coarse) { button { min-height: 44px; } .close { min-width: 44px; } }
      </style>
      <div class="spot" hidden aria-hidden="true"></div>
      <aside aria-label="Tour Studio guided tour">
        <button class="close" type="button" aria-label="Close tour">×</button>
        <h2></h2><p></p><button type="button" class="locate" hidden>Show control</button>
        <footer><span aria-live="polite"></span><button type="button" class="back">Back</button><button type="button" class="next">Next</button></footer>
      </aside>`;
    const note = shadow.querySelector('aside');
    const spot = shadow.querySelector('.spot');
    const locate = shadow.querySelector('.locate');
    const close = shadow.querySelector('.close');
    const back = shadow.querySelector('.back');
    const next = shadow.querySelector('.next');
    let seenURL = location.href;
    let pending = 0;
    let scrollToTarget = true;
    let candidates;
    let previousLayout;
    let previousStatus;
    document.body.append(host);

    function position() {
      if (location.href !== seenURL) {
        seenURL = location.href;
        if (!onScreen(steps[index])) {
          const match = steps.findIndex(step => step.route && onScreen(step));
          if (match === -1) { stop(); return; }
          index = match;
          show(false);
          return;
        }
      }
      const step = steps[index];
      candidates ??= step.targets.flatMap(selector => [...document.querySelectorAll(selector)]);
      const target = candidates.find(element => {
        if (step.targetText && targetLabel(element) !== step.targetText) return false;
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && getComputedStyle(element).visibility === 'visible';
      });
      let bounds = target?.getBoundingClientRect();
      if (bounds && scrollToTarget) {
        scrollToTarget = false;
        const offPage = bounds.top >= innerHeight || bounds.bottom <= 0;
        target.scrollIntoView({ block: offPage ? 'center' : 'nearest', inline: 'nearest' });
        bounds = target.getBoundingClientRect();
      }

      const visible = bounds && bounds.bottom > 0 && bounds.top < innerHeight && bounds.right > 0 && bounds.left < innerWidth;
      const status = visible ? 'shown' : bounds ? 'offscreen' : 'missing';
      if (status !== previousStatus) {
        previousStatus = status;
        locate.hidden = status !== 'offscreen';
        note.querySelector('h2').textContent = visible ? step.title : bounds ? 'Control is outside the view' : 'Waiting for this control';
        note.querySelector('p').textContent = visible ? step.text : bounds ? 'Bring the highlighted control back into view to continue here.' : 'Open the section that contains this control, or continue the tour.';
      }
      const height = note.offsetHeight;
      const width = note.offsetWidth;
      // Layout can move without a DOM mutation, for example during a CSS transition.
      pending = requestAnimationFrame(position);
      const layout = [bounds?.x, bounds?.y, bounds?.width, bounds?.height, width, height, innerWidth, innerHeight].join(',');
      if (layout === previousLayout) return;
      previousLayout = layout;
      const above = visible && bounds.top >= height + 20;
      const below = visible && !above && bounds.bottom + height + 20 <= innerHeight;
      const center = visible ? (Math.max(0, bounds.left) + Math.min(innerWidth, bounds.right)) / 2 : innerWidth / 2;
      const left = Math.min(Math.max(8, center - width / 2), Math.max(8, innerWidth - width - 8));
      note.style.left = `${left}px`;
      note.style.top = `${above ? bounds.top - height - 12 : below ? bounds.bottom + 12 : 8}px`;
      note.style.setProperty('--tip-x', `${Math.min(Math.max(15, center - left), width - 15)}px`);
      if (above || below) note.dataset.anchored = above ? 'above' : 'below';
      else note.removeAttribute('data-anchored');
      spot.hidden = !visible;
      if (!spot.hidden) {
        Object.assign(spot.style, {
          top: `${bounds.top - 3}px`, left: `${bounds.left - 3}px`,
          width: `${bounds.width + 6}px`, height: `${bounds.height + 6}px`,
        });
      }
    }

    function show(changeRoute) {
      const step = steps[index];
      note.querySelector('footer span').textContent = `Step ${index + 1} of ${steps.length}`;
      back.disabled = index === 0;
      next.textContent = index === steps.length - 1 ? 'Finish' : 'Next';
      scrollToTarget = true; locate.hidden = true;
      candidates = previousLayout = previousStatus = undefined;
      cancelAnimationFrame(pending);
      const destination = step.route ? routeURL(step.route) : new URL(location.href);
      const navigate = changeRoute && !onScreen(step);
      try {
        sessionStorage.setItem(sessionKey, JSON.stringify({ steps, index, url: navigate ? destination.href : location.href }));
      } catch {
        if (navigate && (destination.pathname !== location.pathname || destination.search !== location.search)) {
          spot.hidden = true;
          note.removeAttribute('data-anchored');
          note.querySelector('h2').textContent = 'Open the next screen';
          note.querySelector('p').textContent = 'This browser could not keep your tour progress across pages. Open the screen and choose Tour this screen.';
          return;
        }
      }
      if (navigate) {
        spot.hidden = true;
        if (destination.pathname !== location.pathname || destination.search !== location.search) {
          note.hidden = true;
          // A fresh document loads the same library and resumes from the saved step.
          location.assign(destination.href);
          return;
        }
        location.hash = destination.hash;
      }
      seenURL = location.href;
      position();
    }

    const observer = new MutationObserver(() => { candidates = undefined; });
    observer.observe(document.body, { childList: true, attributes: true, subtree: true });
    locate.addEventListener('click', () => {
      scrollToTarget = true;
      next.focus({ preventScroll: true });
    });
    close.addEventListener('click', () => stop());
    back.addEventListener('click', () => { index -= 1; show(true); });
    next.addEventListener('click', () => {
      if (index === steps.length - 1) stop();
      else { index += 1; show(true); }
    });
    function onKeyDown(event) { if (event.key === 'Escape') stop(); }
    window.addEventListener('keydown', onKeyDown);

    function detach() {
      observer.disconnect();
      cancelAnimationFrame(pending);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pagehide', detach);
      host.remove();
      stop = undefined;
    }
    window.addEventListener('pagehide', detach);
    stop = () => {
      detach();
      clearSession();
      opener?.focus?.({ preventScroll: true });
    };
    show(true);
    close.focus({ preventScroll: true });
  }

  function resume() {
    if (stop) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(sessionKey));
      if (!saved) return;
      let index = saved.index;
      if (!Number.isInteger(index) || !saved.steps?.[index]) throw new Error();
      if (saved.url !== location.href) index = saved.steps.findIndex(step => step.route && onScreen(step));
      if (index < 0) clearSession();
      else run(saved.steps, index);
    } catch { clearSession(); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', resume, { once: true });
  else resume();
  window.addEventListener('pageshow', event => { if (event.persisted) resume(); });
})();
