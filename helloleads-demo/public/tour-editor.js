(() => {
  if (window.HelloLeadsTourEditor) return;
  let closeEditor;
  window.HelloLeadsTourEditor = { open, close: () => closeEditor?.() };

  function open(steps, onSave, { initialIndex = 0 } = {}) {
    if (!Array.isArray(steps) || typeof onSave !== 'function') {
      throw new TypeError('Open the editor with an array of steps and a save callback.');
    }
    closeEditor?.();
    window.HelloLeadsTour?.close();
    let opener = document.activeElement;
    while (opener?.shadowRoot?.activeElement) opener = opener.shadowRoot.activeElement;
    const host = document.createElement('div');
    host.setAttribute('data-helloleads-tour-ui', '');
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host { all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483647; color: #162c24; font: 14px/1.45 system-ui,sans-serif; }
        * { box-sizing: border-box; }
        [hidden] { display: none !important; }
        form, .prompt { pointer-events: auto; background: white; border: 1px solid #8ba899; border-radius: 10px; box-shadow: 0 6px 24px #152d2426; }
        form { position: absolute; right: 12px; bottom: 12px; width: min(360px,calc(100% - 24px)); max-height: calc(100% - 24px); overflow: auto; padding: 16px; }
        header, footer, .field { display: flex; align-items: center; gap: 8px; }
        h2 { font-size: 18px; margin: 0 auto 0 0; }
        label { display: block; margin: 10px 0 3px; font-weight: 600; }
        input, select, textarea, button { font: inherit; color: inherit; }
        input, select, textarea { width: 100%; min-width: 0; border: 1px solid #9cafa5; border-radius: 5px; padding: 6px 8px; }
        textarea { resize: vertical; }
        button { cursor: pointer; padding: 6px 10px; border: 1px solid #9cafa5; background: white; border-radius: 5px; }
        :focus-visible { outline: 2px solid #16734e; outline-offset: 2px; }
        footer { justify-content: space-between; margin-top: 12px; }
        .save { background: #164e3a; color: white; margin-left: auto; }
        .picker { position: absolute; inset: 0; pointer-events: auto; cursor: crosshair; touch-action: manipulation; }
        .prompt { position: absolute; top: 8px; left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100% - 16px); padding: 8px 12px; }
        .outline { position: fixed; pointer-events: none; border: 2px dashed #16734e; border-radius: 4px; }
        .error { color: #9a302a; margin: 4px 0; }
        output, .hint { display: block; color: #506357; font-size: 12px; overflow-wrap: anywhere; }
      </style>
      <form aria-label="Tour editor">
        <header><h2>Edit tour</h2><button type="button" class="close" aria-label="Close editor">×</button></header>
        <label for="step">Step</label><select id="step"></select>
        <label for="screen">Screen</label><output id="screen"></output>
        <label for="target">Target selector</label>
        <div class="field"><input id="target" required spellcheck="false"><button class="pick" type="button">Pick</button></div>
        <span class="hint"></span>
        <label for="title">Title</label><input id="title" required>
        <label for="instruction">Instruction</label><textarea id="instruction" rows="3" required></textarea>
        <p class="error" role="alert"></p>
        <footer><button class="remove" type="button">Remove step</button><button class="save" type="submit">Save step</button></footer>
      </form>
      <div class="picker" hidden><div class="outline" hidden></div></div>
      <div class="prompt" hidden><span role="status"></span> <button type="button">Cancel pick</button></div>`;
    const find = selector => shadow.querySelector(selector);
    const form = find('form');
    const select = find('#step');
    const target = find('#target');
    const title = find('#title');
    const instruction = find('#instruction');
    const picker = find('.picker');
    const outline = find('.outline');
    const prompt = find('.prompt');
    const error = find('.error');
    let pickedRoute;
    let pickedText;
    for (const [index, step] of steps.entries()) select.add(new Option((index + 1) + '. ' + step.title, index));
    select.add(new Option('Add a step', steps.length));
    select.selectedIndex = Math.max(0, Math.min(initialIndex, steps.length));
    document.body.append(host);

    function load() {
      const step = steps[select.selectedIndex];
      title.value = step?.title || '';
      instruction.value = step?.text || '';
      target.value = step?.target || step?.targets?.[0] || '';
      pickedRoute = step?.route || window.HelloLeadsTour.screen();
      pickedText = step?.targetText;
      find('#screen').textContent = pickedRoute;
      find('.hint').textContent = '';
      find('.remove').hidden = !step;
      error.textContent = '';
    }

    function picking(active) {
      form.hidden = active;
      picker.hidden = prompt.hidden = !active;
      outline.hidden = true;
      if (active) {
        find('[role="status"]').textContent = 'Click a control or section on this screen.';
        find('.prompt button').focus();
      } else find('.pick').focus();
    }

    function selectorFor(element) {
      let suffix = '';
      for (let node = element; node; node = node.parentElement) {
        const tag = CSS.escape(node.localName);
        const choices = [];
        for (const key of ['data-tour', 'id', 'data-testid', 'name', 'aria-label']) {
          const value = node.getAttribute(key);
          if (!value) continue;
          const escaped = CSS.escape(value);
          choices.push(key === 'id' ? '#' + escaped : (key === 'data-tour' || key === 'data-testid' ? '' : tag) + '[' + key + '=' + escaped + ']');
        }
        if (node !== element) choices.push(tag);
        for (const part of choices) {
          const selector = part + suffix;
          const matches = document.querySelectorAll(selector);
          if (matches.length === 1 && matches[0] === element) return { selector };
        }
        if (node === element) {
          const label = window.HelloLeadsTour.targetLabel(element);
          const peers = [...document.querySelectorAll(tag)];
          if (label && label.length <= 120 && peers.filter(el => window.HelloLeadsTour.targetLabel(el) === label).length === 1) {
            return { selector: tag, text: label };
          }
          if (peers.length === 1) return { selector: tag };
        }
        if (!node.parentElement) break;
        const siblings = [...node.parentElement.children].filter(el => el.localName === node.localName);
        const part = siblings.length === 1 ? tag : tag + ':nth-of-type(' + (siblings.indexOf(node) + 1) + ')';
        suffix = ' > ' + part + suffix;
      }
    }

    function hit(event) {
      const under = document.elementsFromPoint(event.clientX, event.clientY)
        .find(el => !el.closest('[data-helloleads-tour-ui]'));
      if (!under || under === document.body || under === document.documentElement) return;
      const label = under.closest('label');
      const control = label?.control;
      const marked = control?.getBoundingClientRect().width ? control :
        under.closest('button,a,input,select,textarea,[role=button],[role=checkbox]') || label || under.closest('[data-tour]') || under;
      return { marked };
    }

    picker.addEventListener('pointermove', event => {
      const match = hit(event);
      outline.hidden = !match;
      if (!match) return;
      const r = match.marked.getBoundingClientRect();
      Object.assign(outline.style, { left: r.left - 3 + 'px', top: r.top - 3 + 'px', width: r.width + 6 + 'px', height: r.height + 6 + 'px' });
    });
    picker.addEventListener('click', event => {
      const match = hit(event);
      if (!match) {
        find('[role="status"]').textContent = 'Click a visible control or section inside the application.';
        return;
      }
      const picked = selectorFor(match.marked);
      target.value = picked.selector;
      pickedText = picked.text;
      find('.hint').textContent = pickedText ? 'Matched by label: ' + pickedText : target.value.includes(':nth-of-type(') ? 'This target uses its position among similar elements. A stable ID or data-tour marker will survive reordering.' : '';
      pickedRoute = window.HelloLeadsTour.screen();
      find('#screen').textContent = pickedRoute;
      picking(false);
      title.focus();
    });

    async function save(remove) {
      if (form.hasAttribute('aria-busy')) return;
      const updated = steps.slice();
      const index = select.selectedIndex;
      if (remove) updated.splice(index, 1);
      else {
        const selector = target.value.trim();
        try { document.createDocumentFragment().querySelector(selector); }
        catch { error.textContent = 'Enter a valid CSS selector or pick the control again.'; target.focus(); return; }
        if (!title.value.trim() || !instruction.value.trim()) {
          error.textContent = 'Enter a title and instruction for this step.';
          return;
        }
        const previous = steps[index];
        const selectors = previous?.targets && previous.targets[0] === selector ? { targets: previous.targets } : { target: selector };
        updated[index] = { ...selectors, title: title.value.trim(), text: instruction.value.trim() };
        if (pickedRoute) updated[index].route = pickedRoute;
        if (pickedText) updated[index].targetText = pickedText;
      }
      try {
        form.setAttribute('aria-busy', 'true');
        await onSave(updated);
        close();
      } catch (cause) {
        form.removeAttribute('aria-busy');
        error.textContent = 'Could not save the tour. ' + (cause?.message || 'Please try again.');
      }
    }

    function close() {
      window.removeEventListener('keydown', onKeyDown);
      host.remove();
      if (closeEditor === close) {
        closeEditor = undefined;
        opener?.focus?.({ preventScroll: true });
      }
    }
    function onKeyDown(event) {
      if (event.key !== 'Escape') return;
      if (picker.hidden) close();
      else picking(false);
    }
    select.addEventListener('change', load);
    target.addEventListener('input', () => { pickedText = undefined; find('.hint').textContent = ''; });
    find('.close').addEventListener('click', close);
    find('.pick').addEventListener('click', () => picking(true));
    find('.prompt button').addEventListener('click', () => picking(false));
    find('.remove').addEventListener('click', () => save(true));
    form.addEventListener('submit', event => { event.preventDefault(); save(false); });
    closeEditor = close;
    window.addEventListener('keydown', onKeyDown);
    load();
    select.focus();
  }
})();
