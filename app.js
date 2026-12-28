(() => {
const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const COLORS = ['marigold', 'tint', 'white', 'grey'];
const LAYOUTS = {
  'Custom sections': ['Ideas', 'Questions', 'Next steps'],
  'Retro': ['Went well', 'To improve', 'Actions'],
  'SWOT': ['Strengths', 'Weaknesses', 'Opportunities', 'Threats'],
  'Start, Stop, Continue': ['Start', 'Stop', 'Continue'],
  '4Ls Retrospective': ['Liked', 'Learned', 'Lacked', 'Longed for'],
  'Mad, Sad, Glad': ['Mad', 'Sad', 'Glad'],
  'Sailboat Retrospective': ['Island: our destination', 'Wind: what propels us', 'Anchors: what holds us back', 'Rocks: risks'],
  'What? So What? Now What?': ['What? What happened', 'So what? What it means', "Now what? What we'll do differently"],
  'After Action Review (AAR)': ['What did we expect to happen?', 'What actually happened?', 'Why was there a difference?', 'What can we learn?'],
  'SOAR Analysis': ['Strengths', 'Opportunities', 'Aspirations', 'Results'],
  'Impact–Effort Matrix': ['Quick wins: high impact, low effort', 'Major projects: high impact, high effort', 'Fill-ins: low impact, low effort', 'Time sinks: low impact, high effort'],
  'Circles of Control, Influence and Concern': ['Control: what we can control', 'Influence: what we can influence', 'Concern: outside our influence']
};
// shown under the layout list when a board is being set up
const ABOUT = {
  '4Ls Retrospective': 'What did we like, learn, lack, and long for?',
  'Mad, Sad, Glad': 'What frustrated us, disappointed us, and made us happy?',
  'Sailboat Retrospective': 'The island is our destination, wind is what propels us, anchors hold us back, and rocks represent risks.',
  'What? So What? Now What?': 'What happened? What does it mean? What will we do differently?',
  'After Action Review (AAR)': 'What did we expect to happen? What actually happened? Why was there a difference? What can we learn?',
  'SOAR Analysis': 'Explore strengths, opportunities, aspirations, and desired results. A strengths-based alternative to SWOT.',
  'Impact–Effort Matrix': 'Prioritize ideas according to their potential impact and the effort required to implement them.',
  'Circles of Control, Influence and Concern': "Distinguish between what we can control, what we can influence, and what lies outside our influence. Adapted from Stephen Covey's work."
};
const memory = new Map(); // used when the browser blocks storage, such as in some file previews
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) ?? memory.get(k)) ?? d; } catch { try { return JSON.parse(memory.get(k)) ?? d; } catch { return d; } } };
const write = (k, v) => { const s = JSON.stringify(v); try { localStorage.setItem(k, s); memory.delete(k); } catch { memory.set(k, s); } return true; };
const uid = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`; };
const token = read('vs:token', null) || uid();
write('vs:token', token);

/* ---------- storage: Supabase when configured, otherwise this browser ---------- */
const cfg = window.VS_CONFIG || {};
const live = !!(cfg.supabaseUrl && cfg.supabaseKey);
async function rpc(fn, args) {
  const headers = { apikey: cfg.supabaseKey, 'Content-Type': 'application/json' };
  if (cfg.supabaseKey.startsWith('eyJ')) headers.Authorization = `Bearer ${cfg.supabaseKey}`;
  const r = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(args) });
  const t = await r.text();
  if (!r.ok) throw new Error(JSON.parse(t || '{}').message || r.statusText);
  return t ? JSON.parse(t) : null;
}
const change = (id, fn) => { const b = read('vs:board:' + id); if (!b) return; fn(b); if (!write('vs:board:' + id, b)) throw new Error('This browser is not saving data'); };
const local = {
  create(title, titles) { const id = uid(); if (!write('vs:board:' + id, { id, title, mine: true, sections: titles.map(t => ({ id: uid(), title: t })), notes: [] })) throw new Error('This browser is not saving data'); return id; },
  get(id) { const b = read('vs:board:' + id); if (b) b.notes.sort((a, c) => a.pos - c.pos).forEach(n => { n.mine = true; n.voted = !!n.votes; }); return b; },
  add(id, section, body, color) { change(id, b => b.notes.push({ id: uid(), section, group: null, body, color, pos: Math.max(0, ...b.notes.map(n => n.pos)) + 1, votes: 0 })); },
  edit(id, note, body, color) { change(id, b => Object.assign(b.notes.find(n => n.id === note) || {}, { body, color })); },
  move(id, note, section, pos, withId) { change(id, b => {
    const n = b.notes.find(x => x.id === note), t = b.notes.find(x => x.id === withId);
    if (!n) return;
    if (t && t !== n) { t.group ||= uid(); Object.assign(n, { group: t.group, section: t.section, pos: t.pos + .001 }); }
    else if (!withId) Object.assign(n, { group: null, section, pos });
  }); },
  vote(id, note) { change(id, b => { const n = b.notes.find(x => x.id === note); if (n) n.votes = n.votes ? 0 : 1; }); },
  remove(id, note) { change(id, b => b.notes = b.notes.filter(n => n.id !== note)); },
  removeBoard(id) { memory.delete('vs:board:' + id); try { localStorage.removeItem('vs:board:' + id); } catch { /* storage is blocked */ } return true; }
};
const remote = {
  create: (title, titles) => rpc('vs_create_board', { p_title: title, p_sections: titles, p_token: token }),
  get: id => rpc('vs_get_board', { p_board: id, p_token: token }),
  add: (id, section, body, color) => rpc('vs_add_note', { p_board: id, p_section: section, p_body: body, p_color: color, p_token: token }),
  edit: (id, note, body, color) => rpc('vs_edit_note', { p_board: id, p_note: note, p_body: body, p_color: color, p_token: token }),
  move: (id, note, section, pos, withId) => rpc('vs_move_note', { p_board: id, p_note: note, p_section: section, p_pos: pos, p_with: withId }),
  vote: (id, note) => rpc('vs_vote', { p_board: id, p_note: note, p_token: token }),
  remove: (id, note) => rpc('vs_delete_note', { p_board: id, p_note: note, p_token: token }),
  removeBoard: id => rpc('vs_delete_board', { p_board: id, p_token: token })
};
const store = live ? remote : local;

let board = null, boardId = null, channel = null, realtime = null, drag = null, seen = '', current = 0, loadSeq = 0;
let toastTimer;
function toast(msg) { $('#toast').textContent = msg; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').textContent = '', 3500); }

const forget = id => write('vs:recent', read('vs:recent', []).filter(r => r.id !== id));
async function act(fn) {
  try { await fn(); channel?.send({ type: 'broadcast', event: 'changed', payload: {} }); }
  catch (e) { toast('That did not save: ' + e.message); }
  await refresh();
}
async function refresh() {
  if (!boardId) return;
  const id = boardId, seq = ++loadSeq;
  let b;
  try { b = await store.get(id); } catch { toast('Cannot reach the board. Trying again.'); return; }
  if (id !== boardId || seq !== loadSeq || drag?.ghost) return;
  if (!b) { forget(id); toast(live ? 'That board was not found. It may have been deleted.' : 'That board is not saved in this browser'); location.hash = ''; return; }
  board = b;
  const s = JSON.stringify(b);
  if (s !== seen) { seen = s; render(); }
}

/* ---------- rendering ---------- */
function noteEl(n) {
  const vote = el('button', { type: 'button', textContent: `Vote ${n.votes}`, onclick: () => act(() => store.vote(boardId, n.id)) });
  vote.setAttribute('aria-pressed', n.voted);
  const edit = el('button', { type: 'button', textContent: n.mine ? 'Edit' : 'Options', onclick: () => openEditor(n) });
  edit.dataset.act = 'edit';
  const e = el('article', { className: 'note ' + (COLORS.includes(n.color) ? n.color : 'white') },
    el('div', { className: 'grip', title: 'Drag to move or group' }), el('p', { textContent: n.body }), el('footer', {}, vote, edit));
  e.dataset.id = n.id;
  e.onpointerdown = ev => {
    if (ev.target.closest('button') || ev.button || (ev.pointerType !== 'mouse' && !ev.target.closest('.grip'))) return;
    startDrag(ev, e, { note: n });
  };
  return e;
}
function render() {
  $('#boardTitle').textContent = $('#printHead h2').textContent = board.title;
  document.title = board.title + ' · Virtual Stickies';
  $('#delBoard').hidden = !board.mine;
  $('#expires').textContent = board.expires ? 'This board will be deleted on ' + new Date(board.expires).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + '.' : '';
  const cols = $('#columns'), x = cols.scrollLeft, tops = [...cols.children].map(c => c.scrollTop);
  current = Math.min(current, board.sections.length - 1);
  cols.replaceChildren(...board.sections.map(s => {
    const notes = board.notes.filter(n => n.section === s.id);
    const list = el('div', { className: 'notes' }), groups = {};
    for (const n of notes) {
      if (n.group && notes.filter(m => m.group === n.group).length > 1) {
        if (!groups[n.group]) list.append(groups[n.group] = el('div', { className: 'group' }));
        groups[n.group].append(noteEl(n));
      } else list.append(noteEl(n));
    }
    const add = el('button', { type: 'button', textContent: '+', onclick: () => openEditor(null, s.id) });
    add.setAttribute('aria-label', 'Add a note to ' + s.title);
    const col = el('section', { className: 'column' }, el('h2', {}, `${s.title} (${notes.length})`, add), list);
    col.dataset.id = s.id;
    return col;
  }));
  cols.scrollLeft = x;
  [...cols.children].forEach((c, i) => c.scrollTop = tops[i] || 0);
  $('#tabs').replaceChildren(...board.sections.map((s, i) => el('button', { type: 'button', textContent: s.title,
    onclick: () => cols.children[i].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }) })));
  markTab();
}
function markTab() { [...$('#tabs').children].forEach((t, i) => t.setAttribute('aria-current', i === current)); }
$('#columns').addEventListener('scroll', () => {
  const box = $('#columns').getBoundingClientRect(), mid = box.left + box.width / 2;
  const d = [...$('#columns').children].map(c => { const r = c.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - mid); });
  current = d.indexOf(Math.min(...d)); markTab();
});

/* ---------- drag notes and pads (mouse and touch) ---------- */
function startDrag(ev, source, what) {
  drag = { ...what, source, x: ev.clientX, y: ev.clientY, pointer: ev.pointerId };
}
addEventListener('pointermove', ev => {
  if (!drag || ev.pointerId !== drag.pointer) return;
  if (!drag.ghost) {
    if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 8) return;
    const r = drag.source.getBoundingClientRect();
    drag.ghost = drag.source.cloneNode(true); drag.ghost.classList.add('ghost');
    Object.assign(drag.ghost.style, { width: r.width + 'px', height: r.height + 'px' });
    drag.dx = drag.x - r.left; drag.dy = drag.y - r.top;
    document.body.append(drag.ghost);
  }
  ev.preventDefault();
  Object.assign(drag.ghost.style, { left: ev.clientX - drag.dx + 'px', top: ev.clientY - drag.dy + 'px' });
  const cols = $('#columns');
  if (ev.clientX < 36) cols.scrollBy(-24, 0);
  if (ev.clientX > innerWidth - 36) cols.scrollBy(24, 0);
  mark(ev);
}, { passive: false });
function target(ev) {
  const hit = document.elementFromPoint(ev.clientX, ev.clientY);
  const column = hit?.closest('.column');
  let note = drag.note && hit?.closest('.note');
  if (note && note.dataset.id === drag.note.id) note = null;
  return { column, note };
}
function mark(ev) {
  document.querySelectorAll('.drop').forEach(e => e.classList.remove('drop'));
  const t = target(ev); (t.note || t.column)?.classList.add('drop');
}
function endDrag(ev) {
  if (!drag || ev.pointerId !== drag.pointer) return;
  const d = drag;
  const t = d.ghost && ev.type === 'pointerup' ? target(ev) : {};
  d.ghost?.remove(); drag = null;
  document.querySelectorAll('.drop').forEach(e => e.classList.remove('drop'));
  if (!d.ghost) return;
  d.source.dataset.dragged = '1'; setTimeout(() => delete d.source.dataset.dragged);
  if (!t.column) return refresh();
  if (d.color) return openEditor(null, t.column.dataset.id, d.color);
  if (t.note) return act(() => store.move(boardId, d.note.id, t.column.dataset.id, 0, t.note.dataset.id));
  const others = board.notes.filter(n => n.section === t.column.dataset.id && n.id !== d.note.id);
  const next = others.find(n => { const r = t.column.querySelector(`[data-id="${n.id}"]`).getBoundingClientRect();
    return ev.clientY < r.top || (ev.clientY < r.bottom && ev.clientX < r.left + r.width / 2); });
  const i = next ? others.indexOf(next) : others.length;
  const before = others[i - 1]?.pos, after = next?.pos;
  const pos = before === undefined ? (after ?? 1) - 1 : after === undefined ? before + 1 : (before + after) / 2;
  act(() => store.move(boardId, d.note.id, t.column.dataset.id, pos, null));
}
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);

/* ---------- note editor ---------- */
const dlg = $('#editor'), f = dlg.querySelector('form');
let editing = null;
$('.swatches').append(...COLORS.map(c => el('input', { type: 'radio', name: 'color', value: c, className: c, ariaLabel: c })));
function openEditor(n, section, color = 'marigold') {
  if (!board) return;
  editing = n;
  const mine = !n || n.mine;
  f.body.value = n?.body || ''; f.body.readOnly = !mine;
  f.color.value = n?.color || color;
  f.section.replaceChildren(...board.sections.map(s => el('option', { value: s.id, textContent: s.title })));
  f.section.value = n?.section || section || board.sections[current].id;
  f.del.hidden = !n || !mine;
  f.ungroup.hidden = !n?.group;
  f.save.textContent = n ? 'Save' : 'Stick it';
  dlg.showModal(); if (mine) f.body.focus();
}
f.onsubmit = ev => {
  const body = f.body.value.trim(), color = f.color.value, section = f.section.value, n = editing;
  if (!body) { ev.preventDefault(); toast('Write your idea first'); return; }
  act(async () => {
    if (!n) return store.add(boardId, section, body, color);
    await store.edit(boardId, n.id, body, color);
    if (section !== n.section) await store.move(boardId, n.id, section, Math.max(0, ...board.notes.map(m => m.pos)) + 1, null);
  });
};
f.cancel.onclick = () => dlg.close();
f.del.onclick = () => { if (confirm('Delete this note?')) { const id = editing.id; dlg.close(); act(() => store.remove(boardId, id)); } };
f.ungroup.onclick = () => { const n = editing; dlg.close(); act(() => store.move(boardId, n.id, n.section, n.pos, null)); };

$('#pads').append(...COLORS.map(c => {
  const p = el('button', { type: 'button', className: 'pad ' + c, textContent: '+', ariaLabel: `New ${c} note` });
  p.onpointerdown = ev => { if (!ev.button) startDrag(ev, p, { color: c }); };
  p.onclick = () => { if (!p.dataset.dragged) openEditor(null, null, c); };
  return p;
}));

/* ---------- export ---------- */
function xlsx(rows) {
  const esc = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sheet = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="2" width="18" customWidth="1"/><col min="3" max="3" width="70" customWidth="1"/></cols><sheetData>' +
    rows.map(r => '<row>' + r.map(v => typeof v === 'number' ? `<c><v>${v}</v></c>` : `<c t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`).join('') + '</row>').join('') + '</sheetData></worksheet>';
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006/';
  const T = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  return zip({
    '[Content_Types].xml': `<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}worksheet+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets><sheet name="Ideas" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': sheet
  });
}
function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = []; let offset = 0;
  const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ 0xEDB88320 & -(c & 1); } return ~c >>> 0; };
  const bytes = list => { const out = []; for (const [n, v] of list) for (let i = 0; i < n; i++) out.push(v >>> 8 * i & 255); return new Uint8Array(out); };
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name), d = enc.encode(text), common = [[2, 20], [2, 0], [2, 0], [2, 0], [2, 33], [4, crc(d)], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
    parts.push(bytes([[4, 0x04034b50], ...common]), n, d);
    dir.push(bytes([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), n);
    offset += 30 + n.length + d.length;
  }
  const size = dir.reduce((a, b) => a + b.length, 0), count = dir.length / 2;
  return new Blob([...parts, ...dir, bytes([[4, 0x06054b50], [2, 0], [2, 0], [2, count], [2, count], [4, size], [4, offset], [2, 0]])],
    { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
$('#xlsx').onclick = () => {
  const rows = [['Section', 'Group', 'Idea', 'Votes']];
  for (const s of board.sections) {
    const groups = [];
    const notes = board.notes.filter(n => n.section === s.id);
    for (const n of notes) {
      const grouped = n.group && notes.filter(m => m.group === n.group).length > 1;
      if (grouped && !groups.includes(n.group)) groups.push(n.group);
      rows.push([s.title, grouped ? `Group ${groups.indexOf(n.group) + 1}` : '', n.body, n.votes]);
    }
  }
  const a = el('a', { href: URL.createObjectURL(xlsx(rows)), download: (board.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'board') + '.xlsx' });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
$('#pdf').onclick = () => print();
$('#share').onclick = async () => {
  try { await navigator.clipboard.writeText(location.href); toast(live ? 'Link copied' : 'Link copied. In demo mode it only opens in this browser.'); }
  catch { prompt('Copy this link', location.href); }
};

$('#delBoard').onclick = async () => {
  const b = board;
  if (!b || !confirm(`Delete “${b.title}” and all its notes for everyone? This can’t be undone.`)) return;
  try { if (!await store.removeBoard(b.id)) throw new Error('only the person who created it can delete it'); }
  catch (e) { toast('The board was not deleted: ' + e.message); return; }
  channel?.send({ type: 'broadcast', event: 'changed', payload: {} });
  forget(b.id);
  if (boardId === b.id) location.hash = '';
  toast('Board deleted');
};

/* ---------- home and routing ---------- */
const create = $('#create');
function sectionInput(value = '') {
  const input = el('input', { value, maxLength: 40, required: true, ariaLabel: 'Section name' });
  const remove = el('button', { type: 'button', textContent: 'Remove' });
  const row = el('div', {}, input, remove);
  remove.onclick = () => { if ($('#sectionInputs').children.length > 1) { row.remove(); $('#addSection').hidden = false; } };
  $('#sectionInputs').append(row);
  $('#addSection').hidden = $('#sectionInputs').children.length >= 10;
}
create.layout.append(...Object.keys(LAYOUTS).map(k => el('option', { textContent: k })));
const fill = () => {
  const about = ABOUT[create.layout.value];
  $('#about').textContent = about || ''; $('#about').hidden = !about;
  $('#sectionInputs').replaceChildren(); LAYOUTS[create.layout.value].forEach(sectionInput);
};
create.layout.onchange = fill; fill();
$('#addSection').onclick = () => sectionInput();
create.onsubmit = async ev => {
  ev.preventDefault();
  const title = create.elements.title.value.trim(), names = [...$('#sectionInputs').querySelectorAll('input')].map(i => i.value.trim());
  if (!title || names.some(n => !n)) return toast('Fill in the board name and every section');
  try { const id = await store.create(title, names); create.reset(); fill(); location.hash = 'b/' + id; }
  catch (e) { toast('Could not create the board: ' + e.message); }
};

async function subscribe(id) {
  if (!live) return;
  try {
    realtime ||= (await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm')).createClient(cfg.supabaseUrl, cfg.supabaseKey);
    if (id !== boardId) return;
    channel = realtime.channel('vs:' + id).on('broadcast', { event: 'changed' }, refresh).subscribe();
  } catch { /* the timer below still keeps the board up to date */ }
}
async function route() {
  if (channel) { realtime.removeChannel(channel); channel = null; }
  if (dlg.open) dlg.close();
  boardId = location.hash.match(/^#b\/([0-9a-f-]{36})$/)?.[1] || null;
  board = null; seen = ''; current = 0;
  $('#home').hidden = !!boardId; $('#board').hidden = $('#tools').hidden = !boardId;
  $('#columns').replaceChildren(); $('#tabs').replaceChildren(); $('#boardTitle').textContent = $('#expires').textContent = ''; $('#delBoard').hidden = true;
  document.title = 'Virtual Stickies';
  const recent = read('vs:recent', []);
  if (!boardId) {
    $('#recent').hidden = !recent.length;
    $('#recent ul').replaceChildren(...recent.map(r => el('li', {}, el('a', { href: '#b/' + r.id, textContent: r.title }))));
    return;
  }
  subscribe(boardId);
  await refresh();
  if (board) write('vs:recent', [{ id: board.id, title: board.title }, ...recent.filter(r => r.id !== board.id)].slice(0, 8));
}
if (!live) { $('#banner').hidden = false; $('#banner').textContent = 'Demo mode: boards are saved in this browser only. Sharing by link is not switched on yet.'; }
/* ---------- install and offline ---------- */
let installPrompt = null;
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (ios && !installed) $('#install').hidden = false;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; $('#install').hidden = false; });
addEventListener('appinstalled', () => { $('#install').hidden = true; });
$('#install').onclick = async () => {
  if (!installPrompt) return alert('To install: tap Share, then "Add to Home Screen".');
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null; $('#install').hidden = true;
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

addEventListener('hashchange', route);
addEventListener('storage', refresh);
setInterval(() => { if (!document.hidden) refresh(); }, live ? 5000 : 30000);
route();
})();
