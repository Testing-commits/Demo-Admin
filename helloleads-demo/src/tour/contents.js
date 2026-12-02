export const contentsCss = `
.tour-contents { box-sizing:border-box; width:min(420px,calc(100% - 24px)); max-height:min(560px,calc(100dvh - 24px)); padding:0; margin:auto; border:1px solid #bdcfc7; border-radius:12px; background:white; color:#243343; font:15px/1.4 system-ui,sans-serif; box-shadow:0 12px 48px #122e2330 }
.tour-contents[open] { display:flex; flex-direction:column }
.tour-contents::backdrop { background:#142c2580 }
.tour-contents header { display:flex; align-items:center; justify-content:space-between; padding:10px 12px 6px 16px }
.tour-contents h2 { margin:0; font-size:18px }
.tour-contents button { font:inherit; border:0; color:inherit; background:transparent; cursor:pointer }
.tour-contents header button { width:44px; height:44px; padding:0; font-size:24px }
.tour-contents input { box-sizing:border-box; margin:0 12px 8px; padding:9px; border:1px solid #adbbb5; border-radius:5px; font:inherit }
.tour-contents ol { margin:0; padding:0 8px 8px; list-style:none; overflow:auto; overscroll-behavior:contain }
.tour-contents li button { display:flex; align-items:baseline; gap:12px; text-align:left; width:100%; min-height:44px; padding:10px; border-radius:5px; overflow-wrap:anywhere }
.tour-contents li button span:first-child { min-width:2ch; color:#50645b; font-variant-numeric:tabular-nums }
.tour-contents li button:hover { background:#f0f4f2 }
.tour-contents li button[aria-current] { background:#e4eee9; color:#124e41; font-weight:600 }
.tour-contents :focus-visible { outline:2px solid #067763; outline-offset:-2px }
.tour-contents p { margin:0; padding:6px 16px 16px }
`;

// Kept self-contained so both offline players can embed the same picker.
export function openTourContents(titles, current, choose, heading = 'Tour steps') {
  const dialog = document.createElement('dialog');
  dialog.className = 'tour-contents';
  dialog.setAttribute('aria-label', heading);
  dialog.innerHTML = '<header><h2></h2><button type="button" aria-label="Close list">×</button></header><ol></ol>';
  dialog.querySelector('h2').textContent = heading;
  const list = dialog.querySelector('ol');
  const rows = titles.map((title, i) => {
    const row = document.createElement('li'), button = document.createElement('button');
    const number = document.createElement('span'), name = document.createElement('span');
    number.textContent = String(i + 1); name.textContent = title;
    if (i === current) button.setAttribute('aria-current', 'step');
    button.type = 'button';
    button.append(number, name); row.append(button); list.append(row);
    button.onclick = () => { dialog.close(); choose(i); };
    return row;
  });
  if (titles.length > 8) {
    const search = document.createElement('input'), empty = document.createElement('p');
    search.type = 'search'; search.placeholder = 'Filter by title'; search.setAttribute('aria-label', 'Filter by title');
    empty.textContent = 'No matching titles'; empty.hidden = true; empty.setAttribute('role', 'status');
    search.oninput = () => {
      const query = search.value.trim().toLocaleLowerCase();
      rows.forEach((row, i) => { row.hidden = !titles[i].toLocaleLowerCase().includes(query); });
      empty.hidden = rows.some(row => !row.hidden);
    };
    list.before(search); list.after(empty); search.autofocus = true;
  } else if (rows[current]) rows[current].firstChild.autofocus = true;
  dialog.querySelector('header button').onclick = () => dialog.close();
  dialog.addEventListener('keydown', event => event.stopPropagation());
  const dismiss = () => { if (dialog.open) dialog.close(); };
  window.addEventListener('hashchange', dismiss);
  window.addEventListener('popstate', dismiss);
  dialog.addEventListener('close', () => {
    window.removeEventListener('hashchange', dismiss);
    window.removeEventListener('popstate', dismiss);
    dialog.remove();
  }, { once: true });
  (document.fullscreenElement || document.body).append(dialog);
  dialog.showModal();
  return dialog;
}
