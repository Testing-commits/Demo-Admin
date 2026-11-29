(() => {
  if (window.HelloLeadsTourTools) return;
  const player = window.HelloLeadsTour;
  let unmount;
  window.HelloLeadsTourTools = { mount, mountLocal };

  function mountLocal(defaultSteps, storageKey = 'helloleads-tour.authored.v1') {
    let snapshot;
    function read() {
      try {
        snapshot = localStorage.getItem(storageKey);
        const saved = JSON.parse(snapshot);
        if (Array.isArray(saved)) return saved;
      } catch {}
      return defaultSteps;
    }
    return mount({
      steps: read,
      onSave(updated) {
        if (localStorage.getItem(storageKey) !== snapshot) throw new Error('The tour changed in another tab. Reopen it to edit the latest version.');
        const json = JSON.stringify(updated);
        localStorage.setItem(storageKey, json);
        snapshot = json;
      },
    });
  }

  function mount({ steps = [], onSave } = {}) {
    unmount?.();
    const host = document.createElement('div');
    host.setAttribute('data-helloleads-tour-ui', '');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        :host { all: initial; position: fixed; right: 12px; bottom: 12px; z-index: 2147483646; color: #17382a; font: 14px/1.4 system-ui,sans-serif; }
        [hidden] { display: none !important; }
        button { font: inherit; cursor: pointer; color: inherit; background: white; border: 1px solid #9aafa3; border-radius: 6px; padding: 8px 12px; }
        button:focus-visible { outline: 2px solid #16734e; outline-offset: 2px; }
        button:disabled { cursor: default; opacity: .55; }
        .toggle { display: block; margin-left: auto; background: #164e3a; color: white; }
        section { display: grid; gap: 5px; width: 220px; max-width: calc(100vw - 32px); max-height: calc(100vh - 76px); overflow: auto; margin-bottom: 6px; padding: 10px; border: 1px solid #a5b9a9; border-radius: 8px; background: white; box-shadow: 0 4px 15px #20382b25; }
        section button { text-align: left; }
        small { padding: 2px 3px; }
      </style>
      <section id="actions" aria-label="Tour options" hidden>
        <small class="count"></small>
        <button class="screen">Tour this screen</button><button class="full">Play full tour</button>
        <button class="add">Add a step here</button><button class="edit">Edit tour</button>
        <button class="export">Download steps</button><button class="import">Import steps</button>
        <input type="file" accept="application/json,.json" hidden><small role="status"></small>
      </section>
      <button class="toggle" aria-expanded="false" aria-controls="actions">Tour</button>`;
    const find = selector => root.querySelector(selector);
    const menu = find('section');
    const toggle = find('.toggle');
    const status = find('[role=status]');
    const localSteps = () => steps.filter(player.onScreen);
    const canEdit = typeof onSave === 'function' && !!window.HelloLeadsTourEditor;
    const read = typeof steps === 'function' ? steps : null;
    if (read) steps = read();
    for (const selector of ['.add', '.edit', '.export', '.import']) find(selector).hidden = !canEdit;
    function refresh() {
      const count = localSteps().length;
      find('.screen').disabled = !count;
      find('.full').disabled = find('.edit').disabled = find('.export').disabled = !steps.length;
      find('.count').textContent = count === 1 ? '1 step on this screen' : count + ' steps on this screen';
    }
    function show(open) {
      menu.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      if (open) {
        if (read) steps = read();
        refresh();
      }
      else toggle.focus({ preventScroll: true });
    }
    toggle.onclick = () => show(menu.hidden);
    root.addEventListener('keydown', event => { if (event.key === 'Escape') show(false); });
    find('.screen').onclick = () => { show(false); player.start(localSteps()); };
    find('.full').onclick = () => { show(false); player.start(steps); };
    async function save(updated) {
      await onSave(updated);
      steps = updated;
      refresh();
    }
    function edit(initialIndex) {
      show(false);
      window.HelloLeadsTourEditor.open(steps, save, { initialIndex });
    }
    find('.add').onclick = () => edit(steps.length);
    find('.edit').onclick = () => edit(Math.max(0, steps.findIndex(player.onScreen)));
    find('.export').onclick = () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(steps, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'tour-steps.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const input = find('input');
    find('.import').onclick = () => input.click();
    input.onchange = async () => {
      try {
        const imported = JSON.parse(await input.files[0].text());
        player.validate(imported);
        await save(imported);
        status.textContent = 'Imported ' + imported.length + ' steps.';
      } catch (error) { status.textContent = 'Could not import. ' + error.message; }
      input.value = '';
    };
    // Also refresh an open menu after routers use pushState or replaceState.
    let lastScreen = player.screen();
    const checkScreen = () => {
      const current = player.screen();
      if (current !== lastScreen && !menu.hidden) refresh();
      lastScreen = current;
    };
    const watcher = new MutationObserver(checkScreen);
    watcher.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
    window.addEventListener('hashchange', checkScreen);
    window.addEventListener('popstate', checkScreen);
    document.body.append(host);
    unmount = () => {
      watcher.disconnect();
      window.removeEventListener('hashchange', checkScreen);
      window.removeEventListener('popstate', checkScreen);
      host.remove();
    };
    return unmount;
  }
})();
