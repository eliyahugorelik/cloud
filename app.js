import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getDatabase, ref, onValue, push, update } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const $ = s => document.querySelector(s);
const cfg = window.CLOUD_CONFIG || {};
const fb = cfg.firebase || {}, gh_ = cfg.github || {};
const ROOT = 'cloud', TRASH_DAYS = 30, DEFAULT_GB = 5, GB = 1073741824;
const MAX = Math.min(Number(cfg.maxFileMB) || 50, 95) * 1048576;   // GitHub blocks files over 100 MB
const BRANCH = gh_.branch || 'main';
const API = `https://api.github.com/repos/${gh_.owner}/${gh_.repo}`;
const CDN = cfg.cdn ? cfg.cdn.replace(/\/?$/, '/') : `https://raw.githubusercontent.com/${gh_.owner}/${gh_.repo}/${BRANCH}/`;

/* ---------- icons ---------- */
const P = {
  menu: "M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z",
  close: "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
  cloud: "M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z",
  file: "M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z",
  photo: "M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z",
  video: "M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z",
  audio: "M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z",
  folder: "M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z",
  star: "M22 9.24l-7.19-.62L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.63-7.03L22 9.24zM12 15.4l-3.76 2.27 1-4.28-3.32-2.88 4.38-.38L12 6.1l1.71 4.04 4.38.38-3.32 2.88 1 4.28L12 15.4z",
  starOn: "M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z",
  trash: "M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z",
  down: "M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z",
  up: "M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z",
  plus: "M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z",
  check: "M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
  left: "M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z",
  right: "M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z",
  lock: "M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zM9 8V6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9z",
  restore: "M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18z",
  share: "M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z",
  edit: "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"
};
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;

/* ---------- utils ---------- */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fmt = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : b < GB ? (b / 1048576).toFixed(1) + ' MB' : (b / GB).toFixed(2) + ' GB';
const when = d => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const dayLabel = d => new Date(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const extOf = n => (n.match(/\.([a-z0-9]{1,5})$/i)?.[1] || '').toLowerCase();
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const lsDel = k => { try { localStorage.removeItem(k); } catch {} };
let toastT;
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 4500); };
const friendly = e => {
  const m = e?.message || '', c = e?.code || '';
  if (/PERMISSION_DENIED/i.test(m)) return "Not allowed. This account isn't the admin set in the database rules.";
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return 'Wrong email or password.';
  if (/too-many-requests/.test(c)) return 'Too many tries. Wait a few minutes and try again.';
  return m || 'Something went wrong';
};
const run = async fn => { try { await fn(); } catch (e) { console.error(e); toast(friendly(e)); } };

/* ---------- state ---------- */
let db, auth, items = [], folders = [], quotaGB = DEFAULT_GB, view = 'all', q = '', loaded = false, busy = false, purging = false;
let selected = new Set(), lbList = [], lbIdx = -1;
let token = lsGet('cloudGhToken') || '', fbUser = null, admin = false;
const localThumb = {};
const byId = id => items.find(f => f.id === id);
const isImg = f => (f.mime || '').startsWith('image/') && !!f.thumb;
const isVid = f => (f.mime || '').startsWith('video/');
const iconOf = f => isVid(f) ? 'video' : (f.mime || '').startsWith('audio/') ? 'audio' : (f.mime || '').startsWith('image/') ? 'photo' : 'file';
const fileUrl = p => CDN + p.split('/').map(encodeURIComponent).join('/');
const thumbSrc = f => localThumb[f.id] || (f.thumb ? fileUrl(f.thumb) : '');
const quota = () => quotaGB * GB;
const used = () => items.reduce((s, f) => s + Number(f.size || 0), 0);
const folderOf = () => view.startsWith('folder:') ? view.slice(7) : null;

/* ---------- admin ---------- */
async function verify(t) {
  try {
    const r = await fetch(API, { headers: { Authorization: `Bearer ${t}`, Accept: 'application/vnd.github+json' } });
    if (!r.ok) return false;
    const j = await r.json();
    return j.permissions ? j.permissions.push !== false : true;
  } catch { return false; }
}
function applyAdmin() {
  document.querySelectorAll('.admin-only').forEach(e => e.classList.toggle('hidden', !admin));
  $('#app').classList.toggle('isadmin', admin);
  $('#adminIco').innerHTML = ic('lock');
  $('#adminTxt').textContent = admin ? 'Lock' : 'Admin';
  if (!admin && view === 'bin') view = 'all';
  selected.clear();
}
async function refreshAdmin() {
  admin = !!(fbUser && token && await verify(token));
  applyAdmin(); render(); if (lbIdx >= 0) lbRefresh(true); if (admin) purgeOld();
}
function wireAdmin() {
  $('#adminBtn').onclick = () => {
    if (admin) { run(async () => { token = ''; lsDel('cloudGhToken'); await signOut(auth); toast('Locked'); }); return; }
    modal('Admin', `<p class="hint">Sign in to add and manage files.</p>
      ${fbUser ? '' : `<input name="e" type="email" placeholder="Admin email" autocomplete="username" required><input name="p" type="password" placeholder="Admin password" autocomplete="current-password" required>`}
      <input name="t" type="password" placeholder="GitHub token" autocomplete="off" required>`, 'Unlock', async f => {
      const t = String(f.get('t')).trim();
      if (!(await verify(t))) throw new Error("That GitHub token didn't work. It needs Contents: read and write on your files repo.");
      token = t; lsSet('cloudGhToken', t);
      try { if (!fbUser) await signInWithEmailAndPassword(auth, String(f.get('e')).trim(), String(f.get('p'))); await refreshAdmin(); }
      catch (e) { token = ''; lsDel('cloudGhToken'); throw e; }
      if (!admin) { token = ''; lsDel('cloudGhToken'); throw new Error("Couldn't unlock."); }
      toast('Admin unlocked');
    });
  };
}

/* ---------- data ---------- */
const dbWrite = u => update(ref(db, ROOT), u);
const ip = (id, k) => `items/${id}/${k}`;
function listen() {
  onValue(ref(db, ROOT), snap => {
    const v = snap.val() || {};
    items = Object.entries(v.items || {}).map(([id, p]) => ({ id, ...p })).sort((a, b) => b.takenAt - a.takenAt);
    folders = Object.entries(v.folders || {}).map(([id, a]) => ({ id, ...a })).sort((a, b) => b.createdAt - a.createdAt);
    quotaGB = Number(v.settings?.quotaGB) > 0 ? Number(v.settings.quotaGB) : DEFAULT_GB;
    loaded = true; render(); if (lbIdx >= 0) lbRefresh(); if (admin) purgeOld();
  }, e => { $('#main').innerHTML = `<div class="empty"><p>Couldn't load files. ${esc(friendly(e))}</p></div>`; });
}

/* ---------- file storage (GitHub) ---------- */
async function gh(path, opts = {}) {
  const r = await fetch(API + path, { ...opts, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' } });
  if (!r.ok) { const e = new Error(r.status === 404 ? 'Repo or branch not found. Check config.js and that the repo has a first commit.' : `GitHub request failed (${r.status})`); e.status = r.status; throw e; }
  return r.status === 204 ? null : r.json();
}
const toB64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
async function commitChanges(adds, dels, message) {
  const entries = []; let idx = 0;
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (idx < adds.length) {
      const a = adds[idx++];
      const r = await gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: await toB64(a.blob), encoding: 'base64' }) });
      entries.push({ path: a.path, mode: '100644', type: 'blob', sha: r.sha });
    }
  }));
  dels.forEach(p => entries.push({ path: p, mode: '100644', type: 'blob', sha: null }));
  let last;
  for (let i = 0; i < 5; i++) {
    try {
      const head = await gh(`/git/ref/heads/${BRANCH}`);
      const base = await gh(`/git/commits/${head.object.sha}`);
      const tree = await gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: base.tree.sha, tree: entries }) });
      const c = await gh('/git/commits', { method: 'POST', body: JSON.stringify({ message, tree: tree.sha, parents: [head.object.sha] }) });
      await gh(`/git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) });
      return;
    } catch (e) { last = e; if (e.status !== 422 && e.status !== 409) throw e; await sleep(800 * (i + 1)); }
  }
  throw last;
}
async function hardDelete(list) {
  const paths = list.flatMap(f => [f.orig, f.thumb]).filter(Boolean);
  try { await commitChanges([], paths, `Remove ${list.length} file${list.length === 1 ? '' : 's'}`); }
  catch (e) { if (e.status !== 422) throw e; }   // already gone: still clear the records
  const u = {}; list.forEach(f => u[`items/${f.id}`] = null); await dbWrite(u);
}
async function purgeOld() {
  if (purging || !admin) return;
  const cutoff = Date.now() - TRASH_DAYS * 864e5;
  const old = items.filter(f => f.trashedAt && f.trashedAt < cutoff);
  if (!old.length) return;
  purging = true; try { await hardDelete(old); } catch (e) { console.error(e); } purging = false;
}
window.imgRetry = img => {
  const n = +img.dataset.r || 0; if (n >= 12) return;
  const base = img.dataset.src; if (!base || base.startsWith('blob:')) return;
  setTimeout(() => { img.dataset.r = n + 1; img.src = base + (base.includes('?') ? '&' : '?') + 'r=' + (n + 1); }, 5000);
};

/* ---------- views ---------- */
function visible() {
  let l = items.filter(f => view === 'bin' ? f.trashedAt : !f.trashedAt);
  if (view === 'photos') l = l.filter(f => isImg(f) || isVid(f));
  if (view === 'starred') l = l.filter(f => f.fav);
  if (folderOf()) l = l.filter(f => f.folder === folderOf());
  if (q) l = l.filter(f => (f.name || '').toLowerCase().includes(q));
  return l;
}
function render() {
  document.querySelectorAll('.nav').forEach(b => b.classList.toggle('active', b.dataset.view === view || (b.dataset.view === 'folders' && !!folderOf())));
  if (!loaded) return;
  const u = used();
  $('#meterB').style.width = Math.min(100, u / quota() * 100) + '%';
  $('#meterT').textContent = `${fmt(u)} of ${fmt(quota())} used`;
  selected = new Set([...selected].filter(id => byId(id)));
  const list = view === 'folders' ? [] : visible();
  const selecting = selected.size > 0, fid = folderOf();
  let html = '';
  if (selecting) {
    html += `<div class="bar sel"><button class="ib" data-act="clear">${ic('close')}</button><b>${selected.size} selected</b><span class="sp"></span>`;
    if (view === 'bin') html += `<button class="ib" data-act="restore">${ic('restore')}Restore</button><button class="ib danger" data-act="purge">Delete forever</button>`;
    else {
      html += `<button class="ib" data-act="star">${ic('star')}Star</button><button class="ib" data-act="move">${ic('folder')}Move</button>`;
      if (selected.size === 1) html += `<button class="ib" data-act="rename">${ic('edit')}Rename</button>`;
      html += `<button class="ib" data-act="download">${ic('down')}Download</button>`;
      if (fid) html += `<button class="ib" data-act="unfile">Remove from folder</button>`;
      html += `<button class="ib" data-act="trash">${ic('trash')}Bin</button>`;
    }
    html += `</div>`;
  } else {
    const titles = { all: 'All files', photos: 'Photos & videos', folders: 'Folders', starred: 'Starred', bin: 'Bin' };
    const title = fid ? esc(folders.find(f => f.id === fid)?.name || 'Folder') : titles[view];
    html += `<div class="bar">${fid ? `<button class="ib" data-act="back">${ic('left')}</button>` : ''}<h2>${title}</h2><span class="sp"></span>`;
    if (admin) {
      if (view === 'bin' && list.length) html += `<button class="ib danger" data-act="empty">Empty bin</button>`;
      if (view === 'folders') html += `<button class="ib" data-act="newFolder">${ic('plus')}New folder</button>`;
      if (fid) html += `<button class="ib" data-act="renameFolder">Rename</button><button class="ib danger" data-act="deleteFolder">Delete folder</button>`;
    }
    html += `</div>`;
  }
  if (view === 'bin') html += `<p class="note">Items in the bin are deleted forever after ${TRASH_DAYS} days.</p>`;
  if (view === 'folders') {
    html += `<div class="cards">` + folders.map(f => {
      const n = items.filter(x => x.folder === f.id && !x.trashedAt).length;
      return `<div class="card folder" data-folder="${f.id}"><div class="cover">${ic('folder')}</div><div class="cap"><b>${esc(f.name)}</b><small>${n} item${n === 1 ? '' : 's'}</small></div></div>`;
    }).join('') + `</div>`;
    if (!folders.length) html += `<div class="empty">${ic('folder')}<p>No folders yet.</p></div>`;
    $('#main').innerHTML = html; return;
  }
  if (!list.length) {
    const msg = view === 'bin' ? 'The bin is empty.' : q ? 'No matches.' : view === 'starred' ? 'Nothing starred yet.' : admin ? 'Nothing here yet. Press Upload or drag files onto this page.' : 'Nothing here yet.';
    $('#main').innerHTML = html + `<div class="empty">${ic(view === 'bin' ? 'trash' : 'cloud')}<p>${msg}</p></div>`; return;
  }
  const tick = f => admin ? `<div class="chk" data-chk="${f.id}">${ic('check')}</div>` : '';
  const star = f => f.fav ? `<div class="star">${ic('starOn')}</div>` : '';
  const img = (f, cls) => { const s = thumbSrc(f); return s ? `<img loading="lazy" src="${esc(s)}" data-src="${esc(s)}" alt="${esc(f.name)}" onerror="imgRetry(this)">` : ''; };
  if (view === 'photos') {
    const groups = new Map();
    for (const f of list) { const k = dayLabel(f.takenAt); (groups.get(k) || groups.set(k, []).get(k)).push(f); }
    html += `<div class="${selecting ? 'selecting' : ''}">`;
    for (const [k, fs] of groups) html += `<div class="day">${k}</div><div class="row">` + fs.map(f =>
      `<div class="ph ${selected.has(f.id) ? 'on' : ''}" data-id="${f.id}" style="--ar:${((f.w / f.h) || 1.33).toFixed(3)}" title="${esc(f.name)}">${img(f) || `<div class="ico">${ic(iconOf(f))}</div>`}${tick(f)}${star(f)}</div>`).join('') + `</div>`;
    html += `</div>`;
  } else {
    html += `<div class="cards ${selecting ? 'selecting' : ''}">` + list.map(f =>
      `<div class="card ${selected.has(f.id) ? 'on' : ''}" data-id="${f.id}"><div class="cover">${img(f) || `<div>${ic(iconOf(f))}${extOf(f.name || '') ? `<small>${esc(extOf(f.name).toUpperCase())}</small>` : ''}</div>`}</div>
        <div class="cap"><b title="${esc(f.name)}">${esc(f.name)}</b><small>${fmt(f.size || 0)} · ${when(f.takenAt)}</small></div>${tick(f)}${star(f)}</div>`).join('') + `</div>`;
  }
  $('#main').innerHTML = html;
}
function setView(v) { view = v; selected.clear(); $('#side').classList.remove('open'); $('#main').scrollTop = 0; render(); }

/* ---------- dialogs ---------- */
const dlg = $('#dlg');
function modal(title, body, ok, onOk) {
  dlg.onclick = null;
  dlg.innerHTML = `<form><h3>${title}</h3>${body}<p class="err hidden"></p><div class="actions"><button type="button" class="btn" data-x>Cancel</button><button class="btn primary">${ok}</button></div></form>`;
  const f = dlg.querySelector('form'), err = f.querySelector('.err'), btn = f.querySelector('.primary');
  f.onsubmit = async e => {
    e.preventDefault(); btn.disabled = true; err.classList.add('hidden');
    try { await onOk(new FormData(f)); dlg.close(); } catch (x) { err.textContent = friendly(x); err.classList.remove('hidden'); }
    btn.disabled = false;
  };
  f.querySelector('[data-x]').onclick = () => dlg.close();
  dlg.showModal(); f.querySelector('input')?.focus();
}
const askName = (title, val, cb) => modal(title, `<input name="n" value="${esc(val)}" maxlength="120" required>`, 'Save', f => cb(String(f.get('n')).trim()));
function askQuota() {
  modal('Storage limit', `<p class="hint">Total space for this cloud, in GB. GitHub recommends repositories stay under 5 GB.</p><input name="g" type="number" min="0.1" step="0.1" value="${quotaGB}" required>`, 'Save', async f => {
    const g = Number(f.get('g')); if (!(g > 0)) throw new Error('Enter a number above 0.');
    await dbWrite({ 'settings/quotaGB': g }); toast(`Limit set to ${g} GB`);
  });
}
async function makeFolder(name) { const id = push(ref(db, `${ROOT}/folders`)).key; await dbWrite({ [`folders/${id}`]: { name, createdAt: Date.now() } }); return id; }
function pickFolder(ids) {
  dlg.innerHTML = `<h3>Move to folder</h3><button class="opt" data-none>${ic('cloud')}No folder</button><button class="opt" data-new>${ic('plus')}New folder</button>` +
    folders.map(f => `<button class="opt" data-f="${f.id}">${ic('folder')}${esc(f.name)}</button>`).join('') + `<div class="actions"><button class="btn" data-close>Cancel</button></div>`;
  dlg.onclick = e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.matches('[data-close]')) return dlg.close();
    if (t.matches('[data-new]')) { dlg.close(); return askName('New folder', '', async name => { await moveTo(ids, await makeFolder(name)); }); }
    dlg.close(); run(() => moveTo(ids, t.dataset.f || null));
  };
  dlg.showModal();
}
async function moveTo(ids, folder) { const u = {}; ids.forEach(id => u[ip(id, 'folder')] = folder); await dbWrite(u); selected.clear(); render(); toast('Moved'); }

/* ---------- actions ---------- */
const sel = () => [...selected].map(byId).filter(Boolean);
async function setSel(fn) { const u = {}; sel().forEach(f => fn(u, f)); await dbWrite(u); selected.clear(); render(); }
async function download(list) {
  for (const f of list) {
    const url = fileUrl(f.orig);
    try { const blob = await (await fetch(url)).blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
    catch { window.open(url, '_blank'); }
    await sleep(300);
  }
}
const rename = f => askName('Rename', f.name, async name => { await dbWrite({ [ip(f.id, 'name')]: name }); selected.clear(); });
const actions = {
  clear() { selected.clear(); render(); },
  back() { setView('folders'); },
  async star() { const all = sel().every(f => f.fav); await setSel((u, f) => u[ip(f.id, 'fav')] = all ? null : true); },
  move() { pickFolder([...selected]); },
  rename() { rename(sel()[0]); },
  async download() { await download(sel()); },
  async unfile() { await setSel((u, f) => u[ip(f.id, 'folder')] = null); },
  async trash() { const n = selected.size; await setSel((u, f) => { u[ip(f.id, 'trashedAt')] = Date.now(); }); toast(`${n} moved to bin`); },
  async restore() { await setSel((u, f) => u[ip(f.id, 'trashedAt')] = null); },
  async purge() { if (!confirm(`Delete ${selected.size} item(s) forever? This can't be undone.`)) return; const l = sel(); selected.clear(); await hardDelete(l); toast('Deleted'); },
  async empty() { const l = items.filter(f => f.trashedAt); if (!confirm(`Delete ${l.length} item(s) forever? This can't be undone.`)) return; await hardDelete(l); toast('Bin emptied'); },
  newFolder() { askName('New folder', '', async name => { await makeFolder(name); }); },
  renameFolder() { const id = folderOf(); askName('Rename folder', folders.find(f => f.id === id)?.name || '', name => dbWrite({ [`folders/${id}/name`]: name })); },
  async deleteFolder() {
    const id = folderOf(); if (!confirm('Delete this folder? The files inside stay in All files.')) return;
    const u = { [`folders/${id}`]: null }; items.filter(f => f.folder === id).forEach(f => u[ip(f.id, 'folder')] = null);
    await dbWrite(u); setView('folders');
  }
};

/* ---------- upload ---------- */
async function preview(file) {
  const src = URL.createObjectURL(file), vid = file.type.startsWith('video/');
  try {
    const m = await new Promise((ok, fail) => {
      const el = document.createElement(vid ? 'video' : 'img');
      const t = setTimeout(() => fail(new Error('timeout')), 15000); el.onerror = fail;
      if (vid) { el.muted = true; el.playsInline = true; el.preload = 'auto'; el.onloadeddata = () => { el.onseeked = () => { clearTimeout(t); ok(el); }; el.currentTime = Math.min(0.5, el.duration / 2 || 0); }; }
      else el.onload = () => { clearTimeout(t); ok(el); };
      el.src = src;
    });
    const w = m.videoWidth || m.naturalWidth, h = m.videoHeight || m.naturalHeight, s = Math.min(1, 480 / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(m, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
    return blob ? { blob, w, h } : null;
  } catch { return null; } finally { URL.revokeObjectURL(src); }
}
async function prepare(file, folder) {
  const mime = file.type || 'application/octet-stream';
  const pv = /^(image|video)\//.test(mime) ? await preview(file) : null;
  const id = push(ref(db, `${ROOT}/items`)).key;
  const base = `files/${id}/`, safe = (file.name.replace(/[^\w.\-]+/g, '_').slice(-80)) || 'file';
  const adds = [{ path: base + safe, blob: file }];
  const meta = { name: file.name, orig: base + safe, mime, size: file.size + (pv?.blob.size || 0), takenAt: file.lastModified || Date.now(), createdAt: Date.now() };
  if (folder) meta.folder = folder;
  if (pv) { adds.push({ path: base + 'thumb.jpg', blob: pv.blob }); meta.thumb = base + 'thumb.jpg'; meta.w = pv.w; meta.h = pv.h; localThumb[id] = URL.createObjectURL(pv.blob); }
  return { id, meta, adds };
}
async function uploadFiles(list) {
  if (!admin) return toast('Unlock admin to upload');
  if (busy) return toast('Please wait for the current upload to finish.');
  const all = [...list]; if (!all.length) return;
  const failed = [], files = [];
  for (const f of all) (f.size > MAX ? failed.push(`${f.name} (over ${Math.round(MAX / 1048576)} MB)`) : files.push(f));
  const room = quota() - used(), need = files.reduce((s, f) => s + f.size, 0);
  if (need > room) { toast(`Not enough space: ${fmt(Math.max(0, room))} left. Empty the bin or raise the limit.`); return; }
  if (!files.length) return alert('Not uploaded:\n' + failed.join('\n'));
  busy = true; let done = 0, stop = false, handled = 0; const folder = folderOf();
  const paint = () => { $('#progT').textContent = `Uploading ${handled} of ${all.length}`; $('#progB').style.width = (handled / all.length * 100) + '%'; };
  handled = failed.length; $('#prog').classList.remove('hidden'); paint();
  try {
    let i = 0;
    while (i < files.length && !stop) {
      const prepared = []; let bytes = 0;
      while (i < files.length && prepared.length < 6 && bytes < 30 * 1048576) {
        const f = files[i++];
        try { const p = await prepare(f, folder); prepared.push(p); bytes += f.size; } catch (e) { console.error(e); failed.push(f.name); handled++; }
      }
      if (!prepared.length) { paint(); continue; }
      try {
        await commitChanges(prepared.flatMap(p => p.adds), [], `Add ${prepared.length} file${prepared.length === 1 ? '' : 's'}`);
        const u = {}; prepared.forEach(p => u[`items/${p.id}`] = p.meta); await dbWrite(u);
        done += prepared.length;
      } catch (e) {
        console.error(e); failed.push(...prepared.map(p => `${p.meta.name} (${friendly(e)})`));
        if (e.status === 401 || e.status === 403) { toast('GitHub did not accept the token. Lock, then unlock with a fresh token.'); stop = true; }
        else if (/PERMISSION_DENIED/.test(e.message)) { toast(friendly(e)); stop = true; }
      }
      handled += prepared.length; paint();
    }
  } finally {
    busy = false; $('#prog').classList.add('hidden');
    if (!stop) toast(`${done} uploaded. New files can take a minute to appear.`);
    if (failed.length) alert('Not uploaded:\n' + failed.join('\n'));
  }
}

/* ---------- viewer ---------- */
function openLb(id) { lbList = visible().map(f => f.id); lbIdx = lbList.indexOf(id); $('#lb').classList.remove('hidden'); lbRefresh(); }
function closeLb() { lbIdx = -1; $('#lb').classList.add('hidden'); $('#stage').innerHTML = ''; $('#stage').dataset.id = ''; }
function lbRefresh(force) {
  lbList = lbList.filter(id => byId(id));
  if (!lbList.length) return closeLb();
  lbIdx = Math.max(0, Math.min(lbIdx, lbList.length - 1));
  const f = byId(lbList[lbIdx]), st = $('#stage');
  $('#lbStar').innerHTML = ic(f.fav ? 'starOn' : 'star'); $('#lbMove').innerHTML = ic('folder'); $('#lbRename').innerHTML = ic('edit');
  $('#lbShare').innerHTML = ic('share'); $('#lbDl').innerHTML = ic('down'); $('#lbTrash').innerHTML = ic(f.trashedAt ? 'restore' : 'trash');
  $('#lbTrash').title = f.trashedAt ? 'Restore' : 'Move to bin';
  document.querySelectorAll('#lbMove,#lbRename,#lbStar').forEach(b => b.classList.toggle('hidden', !admin || !!f.trashedAt));
  $('#lbTrash').classList.toggle('hidden', !admin);
  $('#lbMeta').textContent = `${f.name} · ${fmt(f.size || 0)} · ${new Date(f.takenAt).toLocaleString()}`;
  $('#lbPrev').style.visibility = lbIdx > 0 ? '' : 'hidden'; $('#lbNext').style.visibility = lbIdx < lbList.length - 1 ? '' : 'hidden';
  if (st.dataset.id === f.id && !force) return;
  st.dataset.id = f.id;
  const u = fileUrl(f.orig), m = f.mime || '';
  const kind = m.startsWith('video/') ? 'video' : m.startsWith('audio/') ? 'audio' : m.startsWith('image/') && !/hei[cf]$/.test(m) ? 'img' : 'none';
  if (kind === 'img') {
    st.innerHTML = `<img alt="${esc(f.name)}" src="${esc(thumbSrc(f) || u)}">`;
    const full = new Image(); full.onload = () => { if (st.dataset.id === f.id) { const el = st.querySelector('img'); if (el) el.src = u; } }; full.src = u;
  } else if (kind === 'video') st.innerHTML = `<video src="${esc(u)}" controls autoplay playsinline></video>`;
  else if (kind === 'audio') st.innerHTML = `<audio src="${esc(u)}" controls autoplay></audio>`;
  else st.innerHTML = `<div class="big">${ic(iconOf(f))}<p>${esc(f.name)}</p><p><a href="${esc(u)}" target="_blank" rel="noopener">Open</a></p></div>`;
}
const cur = () => byId(lbList[lbIdx]);
const lbMove = d => { const n = lbIdx + d; if (n >= 0 && n < lbList.length) { lbIdx = n; lbRefresh(); } };

/* ---------- events ---------- */
function wire() {
  $('#menuBtn').innerHTML = ic('menu'); $('#logoMark').innerHTML = ic('cloud');
  $('#uploadBtn').innerHTML = ic('up') + 'Upload'; $('#lbClose').innerHTML = ic('close'); $('#lbPrev').innerHTML = ic('left'); $('#lbNext').innerHTML = ic('right');
  const navs = { all: ['cloud', 'All files'], photos: ['photo', 'Photos'], folders: ['folder', 'Folders'], starred: ['star', 'Starred'], bin: ['trash', 'Bin'] };
  document.querySelectorAll('.nav').forEach(b => { const [i, t] = navs[b.dataset.view]; b.innerHTML = ic(i) + t; b.onclick = () => setView(b.dataset.view); });
  $('#menuBtn').onclick = () => $('#side').classList.toggle('open');
  $('#search').oninput = e => { q = e.target.value.trim().toLowerCase(); if (view === 'folders') view = 'all'; render(); };
  $('#uploadBtn').onclick = () => $('#file').click();
  $('#quotaBtn').onclick = () => admin && askQuota();
  $('#file').onchange = e => { const l = [...e.target.files]; e.target.value = ''; uploadFiles(l); };
  $('#main').onclick = e => {
    const act = e.target.closest('[data-act]')?.dataset.act; if (act) return admin && run(actions[act]);
    const fo = e.target.closest('[data-folder]'); if (fo) return setView('folder:' + fo.dataset.folder);
    const chk = e.target.closest('[data-chk]'); if (chk) return (selected.has(chk.dataset.chk) ? selected.delete(chk.dataset.chk) : selected.add(chk.dataset.chk), render());
    const t = e.target.closest('[data-id]'); if (!t) return;
    if (selected.size) { selected.has(t.dataset.id) ? selected.delete(t.dataset.id) : selected.add(t.dataset.id); render(); } else openLb(t.dataset.id);
  };
  $('#lbClose').onclick = closeLb; $('#lbPrev').onclick = () => lbMove(-1); $('#lbNext').onclick = () => lbMove(1);
  $('#lbStar').onclick = () => run(() => { const f = cur(); return dbWrite({ [ip(f.id, 'fav')]: f.fav ? null : true }); });
  $('#lbMove').onclick = () => pickFolder([cur().id]);
  $('#lbRename').onclick = () => rename(cur());
  $('#lbDl').onclick = () => run(() => download([cur()]));
  $('#lbShare').onclick = () => run(async () => { const u = fileUrl(cur().orig); try { await navigator.clipboard.writeText(u); toast('Link copied'); } catch { prompt('Copy this link:', u); } });
  $('#lbTrash').onclick = () => run(() => { const f = cur(); return dbWrite({ [ip(f.id, 'trashedAt')]: f.trashedAt ? null : Date.now() }); });
  addEventListener('keydown', e => {
    if ($('#lb').classList.contains('hidden') || dlg.open) return;
    if (e.key === 'Escape') closeLb(); else if (e.key === 'ArrowLeft') lbMove(-1); else if (e.key === 'ArrowRight') lbMove(1);
  });
  let tx; $('#stage').addEventListener('touchstart', e => tx = e.touches[0].clientX, { passive: true });
  $('#stage').addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 60) lbMove(dx < 0 ? 1 : -1); });
  addEventListener('dragover', e => { e.preventDefault(); if (admin && e.dataTransfer?.types.includes('Files')) $('#drop').classList.remove('hidden'); });
  addEventListener('dragleave', e => { if (!e.relatedTarget) $('#drop').classList.add('hidden'); });
  addEventListener('drop', e => { e.preventDefault(); $('#drop').classList.add('hidden'); if (admin && e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files); });
  addEventListener('beforeunload', e => { if (busy) e.preventDefault(); });
  wireAdmin();
}

/* ---------- start ---------- */
wire();
const missing = !fb.apiKey || !fb.databaseURL || !fb.projectId || !gh_.owner || !gh_.repo;
if (missing) { $('#setup').classList.remove('hidden'); $('#app').classList.add('hidden'); }
else {
  const app = initializeApp(fb);
  db = getDatabase(app); auth = getAuth(app);
  applyAdmin(); listen();
  onAuthStateChanged(auth, u => { fbUser = u; refreshAdmin(); });
}
