import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getDatabase, ref, onValue, push, update, get, set } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

const $ = s => document.querySelector(s);
const cfg = window.CLOUD_CONFIG || {};
const fb = cfg.firebase || {}, gh_ = cfg.github || {};
const ROOT = 'cloud', TRASH_DAYS = 30, DEFAULT_GB = 5, GB = 1073741824;
const MAX = Math.min(Number(cfg.maxFileMB) || 50, 95) * 1048576;       // GitHub blocks files over 100 MB
const BRANCH = gh_.branch || 'main';
const API = `https://api.github.com/repos/${gh_.owner}/${gh_.repo}`;
const CDN = cfg.cdn ? cfg.cdn.replace(/\/?$/, '/') : `https://raw.githubusercontent.com/${gh_.owner}/${gh_.repo}/${BRANCH}/`;

/* Usernames become hidden email addresses and passwords get a hidden prefix, because Firebase wants an email and 6+ characters. */
const PW_PREFIX = 'mycloud-';
const NAME_RE = /^[a-z0-9_-]{3,30}$/, NAME_MSG = 'Usernames are 3 to 30 letters, numbers, dashes or underscores.';
const hex = a => [...new Uint8Array(a)].map(b => b.toString(16).padStart(2, '0')).join('');
const hashPw = async (salt, p) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + PW_PREFIX + p)));
const newSalt = () => hex(crypto.getRandomValues(new Uint8Array(12)));
const makeProfile = async (username, password, role) => { const salt = newSalt(); return { username, role, salt, hash: await hashPw(salt, password), createdAt: Date.now() }; };
const SEED = { user: 'eliyahug', pass: '1874' };                         // the admin account that is created on first sign-in

const PAGE = ['photos', 'admin'].includes(document.body.dataset.page) ? document.body.dataset.page : 'files';
const PHOTOS = PAGE === 'photos', ADMINPG = PAGE === 'admin';
const CONT = PHOTOS ? 'albums' : 'folders';
const L = PHOTOS
  ? { all: 'Photos', folders: 'Albums', starred: 'Favourites', bin: 'Bin', one: 'album', star: 'Favourite', hint: 'No photos yet. Press Upload or drag photos onto this page.', search: 'Search your photos' }
  : { all: 'My Files', folders: 'Folders', starred: 'Starred', bin: 'Bin', one: 'folder', star: 'Star', hint: 'Nothing here yet. Press New or drag files onto this page.', search: 'Search in My Files' };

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
  play: "M8 5v14l11-7z",
  pause: "M6 19h4V5H6v14zm8-14v14h4V5h-4z",
  lock: "M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zM9 8V6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9z",
  restore: "M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18z",
  share: "M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z",
  edit: "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z",
  search: "M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z",
  apps: "M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z",
  grid: "M3 3v8h8V3H3zm6 6H5V5h4v4zm-6 4v8h8v-8H3zm6 6H5v-4h4v4zm4-16v8h8V3h-8zm6 6h-4V5h4v4zm-6 4v8h8v-8h-8zm6 6h-4v-4h4v4z",
  list: "M3 14h4v-4H3v4zm0 5h4v-4H3v4zM3 9h4V5H3v4zm5 5h13v-4H8v4zm0 5h13v-4H8v4zM8 5v4h13V5H8z",
  info: "M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z",
  newfolder: "M20 6h-8l-2-2H4c-1.11 0-1.99.89-1.99 2L2 18c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-1 8h-3v3h-2v-3h-3v-2h3V9h2v3h3v2z",
  uploadfile: "M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm4 18H6V4h7v5h5v11zM8 15.01l1.41 1.41L11 14.84V19h2v-4.16l1.59 1.59L16 15.01 12.01 11 8 15.01z",
  people: "M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z",
  chart: "M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z",
  settings: "M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z",
  personadd: "M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z",
  home: "M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z",
  logout: "M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z",
  key: "M12.65 10C11.83 7.67 9.61 6 7 6c-3.31 0-6 2.69-6 6s2.69 6 6 6c2.61 0 4.83-1.67 5.65-4H17v4h4v-4h2v-4H12.65zM7 14c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z",
  open: "M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"
};
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;

/* ---------- utils ---------- */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fmt = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : b < GB ? (b / 1048576).toFixed(1) + ' MB' : (b / GB).toFixed(2) + ' GB';
const when = d => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const dayLabel = d => {
  const t = new Date(d), n = new Date(), y = new Date(); y.setDate(n.getDate() - 1);
  if (t.toDateString() === n.toDateString()) return 'Today';
  if (t.toDateString() === y.toDateString()) return 'Yesterday';
  return t.toLocaleDateString(undefined, t.getFullYear() === n.getFullYear() ? { weekday: 'short', day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};
const extOf = n => (n.match(/\.([a-z0-9]{1,5})$/i)?.[1] || '').toLowerCase();
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const hue = s => ['#1a73e8', '#d93025', '#188038', '#e37400', '#9334e6', '#12b5cb', '#c5221f'][[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % 7];
let toastT;
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 4500); };
const friendly = e => {
  const m = e?.message || '', c = e?.code || '';
  if (/PERMISSION_DENIED/i.test(m)) return "The Firebase database refused this (its rules don't allow reads and writes). See the README.";
  if (/network/.test(c)) return "Can't reach the internet.";
  return m || 'Something went wrong';
};
const run = async fn => { try { await fn(); } catch (e) { console.error(e); toast(friendly(e)); } };
const kindOf = f => {
  const m = f.mime || '', e = extOf(f.name || '');
  if (m.startsWith('video/')) return { i: 'video', c: '#d93025' };
  if (m.startsWith('audio/')) return { i: 'audio', c: '#e37400' };
  if (m.startsWith('image/')) return { i: 'photo', c: '#d93025' };
  if (m === 'application/pdf' || e === 'pdf') return { i: 'file', c: '#ea4335' };
  if (/zip|rar|7z|tar|gz/.test(e)) return { i: 'file', c: '#5f6368' };
  return { i: 'file', c: '#4285f4' };
};

/* ---------- state ---------- */
let db, fbUser = null, me = null, admin = false;
let myAll = [], items = [], folders = [], quotaGB = DEFAULT_GB, usageMap = {}, token = '';
let view = ADMINPG ? 'overview' : 'all', q = '', loaded = false, busy = false, purging = false, subs = [], usageSent = null;
let selected = new Set(), lbList = [], lbIdx = -1, layout = lsGet('cloudLayout') === 'list' ? 'list' : 'grid';
let shares = {}, sharedItems = {}, shareSubs = {};
let profiles = {}, allU = {}, afilter = { owner: '', kind: '' }, ashown = 150;
const localThumb = {};
const sharedList = () => Object.values(sharedItems).filter(f => !f.trashedAt && (f.page || 'files') === PAGE).sort((a, b) => b.takenAt - a.takenAt);
const byId = id => items.find(f => f.id === id) || Object.values(sharedItems).find(f => f.id === id);
const isImg = f => (f.mime || '').startsWith('image/') && !!f.thumb;
const isVid = f => (f.mime || '').startsWith('video/');
const fileUrl = p => CDN + p.split('/').map(encodeURIComponent).join('/');
const thumbSrc = f => localThumb[f.id] || (f.thumb ? fileUrl(f.thumb) : '');
const quota = () => quotaGB * GB;
const ownBytes = () => myAll.reduce((s, f) => s + Number(f.size || 0), 0);
const used = () => Object.entries({ ...usageMap, ...(fbUser && !ADMINPG ? { [fbUser.uid]: ownBytes() } : {}) }).reduce((s, [, v]) => s + Number(v || 0), 0);
const folderOf = () => view.startsWith('folder:') ? view.slice(7) : null;
const ip = (id, k) => `u/${fbUser.uid}/items/${id}/${k}`;
const dbWrite = u => update(ref(db, ROOT), u);
const people = () => Object.entries(profiles).map(([uid, p]) => ({ uid, ...p })).sort((a, b) => (a.role === 'admin' ? 0 : 1) - (b.role === 'admin' ? 0 : 1) || a.username.localeCompare(b.username));
const nameOf = uid => profiles[uid]?.username || '(removed user)';
const dispName = uid => profiles[uid]?.displayName || profiles[uid]?.username || '(removed user)';
const colorOf = p => p?.color || hue(p?.username || '');

/* ---------- shell ---------- */
const NAV = {
  files: [['all', 'home', 'My Files'], ['starred', 'star', 'Starred'], ['shared', 'people', 'Shared with me'], ['bin', 'trash', 'Bin']],
  photos: [['all', 'photo', 'Photos'], ['folders', 'folder', 'Albums'], ['starred', 'star', 'Favourites'], ['shared', 'people', 'Shared with me'], ['bin', 'trash', 'Bin']],
  admin: [['overview', 'chart', 'Overview'], ['users', 'people', 'Users'], ['files', 'file', 'All files'], ['settings', 'settings', 'Settings']]
}[PAGE];
const BRAND = { files: ['Drive', 'cloud'], photos: ['Photos', 'photo'], admin: ['Admin', 'settings'] }[PAGE];
function buildShell() {
  document.title = `My Cloud: ${BRAND[0]}`;
  $('#root').innerHTML = `
<div id="setup" class="center hidden"><div class="box"><h1>Almost there</h1><p>Fill in <code>config.js</code> with your Firebase details. Steps are in <code>README.md</code>.</p></div></div>
<div id="login" class="center hidden"><form id="loginForm" class="box" autocomplete="on">
  <h1><span id="loginLogo"></span>My Cloud</h1><p class="mute" style="margin:0 0 4px">Sign in to open your photos and files.</p>
  <input id="lu" placeholder="Username" autocomplete="username" autocapitalize="none" spellcheck="false" required>
  <input id="lp" type="password" placeholder="Password" autocomplete="current-password" required>
  <button class="btn primary" id="loginBtn">Sign in</button><p id="loginMsg" class="err" role="alert"></p>
</form></div>
<div id="app" class="hidden">
 <header>
  <button class="icon" id="menuBtn" aria-label="Menu"></button>
  <a class="brand" href="${PAGE === 'photos' ? 'index.html' : PAGE === 'admin' ? 'admin.html' : 'files.html'}"><span class="mark" id="logoMark"></span><span>My Cloud</span><span class="pg">${BRAND[0]}</span></a>
  <div class="searchbox"><span id="searchIc"></span><input id="search" type="search" placeholder="${ADMINPG ? 'Search users and files' : L.search}" autocomplete="off" aria-label="Search"></div>
  <div class="sp"></div>
  ${PHOTOS ? `<button class="pill" id="uploadBtn"></button>` : ''}
  <button class="icon" id="appsBtn" title="My Cloud apps" aria-label="Apps"></button>
  <button class="avatar" id="avatarBtn" aria-label="Account"></button>
 </header>
 <aside id="side">
  ${PAGE === 'files' ? `<button class="newbtn" id="newBtn"></button>` : ''}
  ${NAV.map(([v, i, t]) => `<button class="nav" data-view="${v}">${ic(i)}<span>${t}</span></button>`).join('')}
  <div class="hr"></div>
  ${ADMINPG ? '' : `<button class="nav" id="importNav">${ic('open')}<span>Import from GitHub</span></button>`}
  <button class="nav" id="settingsNav">${ic('settings')}<span>Profile settings</span></button>
  ${ADMINPG ? '' : `<div class="meter"><div class="mrow">${ic('cloud')}<b>Storage</b></div><i><b id="meterB"></b></i><span id="meterT"></span></div>`}
 </aside>
 <main id="main"></main>
</div>
<input type="file" id="file" multiple hidden>
<div id="drop" class="hidden">Drop to upload</div>
<div id="prog" class="hidden"><span id="progT"></span><div class="t"><i id="progB"></i></div></div>
<div id="toast" class="hidden" role="status"></div>
<div id="lb" class="hidden">
 <div class="top">
  <button class="icon" id="lbClose" title="Close (Esc)"></button><span class="lbname" id="lbName"></span><div class="sp"></div>
  <button class="icon" id="lbPlay" title="Slideshow"></button>
  <button class="icon" id="lbStar" title="Star"></button>
  <button class="icon" id="lbMove" title="Move"></button>
  <button class="icon" id="lbSend" title="Share with a person"></button>
  <button class="icon" id="lbShare" title="Copy link"></button>
  <button class="icon" id="lbDl" title="Download"></button>
  <button class="icon" id="lbTrash" title="Move to bin"></button>
  <button class="icon" id="lbInfoBtn" title="Info"></button>
 </div>
 <div class="lbbody"><div class="stage" id="stage"></div><div class="info hidden" id="lbInfo"></div>
  <button class="nv prev" id="lbPrev" aria-label="Previous"></button><button class="nv next" id="lbNext" aria-label="Next"></button></div>
</div>
<dialog id="dlg"></dialog>`;
}
buildShell();
const dlg = $('#dlg');

/* ---------- popovers ---------- */
let popEl = null, popAnchor = null;
function closePop() { popEl?.remove(); popEl = null; popAnchor = null; }
function popover(anchor, html, onPick, left) {
  if (popEl && popAnchor === anchor) return closePop();
  closePop(); popAnchor = anchor;
  popEl = document.createElement('div'); popEl.className = 'pop'; popEl.innerHTML = html; document.body.appendChild(popEl);
  const r = anchor.getBoundingClientRect(), w = popEl.offsetWidth;
  popEl.style.top = (r.bottom + 6) + 'px';
  popEl.style.left = Math.max(8, Math.min(innerWidth - w - 8, left ? r.left : r.right - w)) + 'px';
  popEl.onclick = e => { const t = e.target.closest('[data-p]'); if (t) { closePop(); onPick(t.dataset.p); } };
}
addEventListener('click', e => { if (popEl && !popEl.contains(e.target) && !popAnchor?.contains(e.target)) closePop(); });

/* ---------- dialogs ---------- */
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
  modal('Storage limit', `<p class="hint">Total space for everyone, in GB. GitHub recommends repositories stay under 5 GB.</p><input name="g" type="number" min="0.1" step="0.1" value="${quotaGB}" required>`, 'Save', async f => {
    const g = Number(f.get('g')); if (!(g > 0)) throw new Error('Enter a number above 0.');
    await dbWrite({ 'settings/quotaGB': g }); toast(`Limit set to ${g} GB`);
  });
}
function askPassword() {
  modal('Change password', `<input name="o" type="password" placeholder="Current password" autocomplete="current-password" required><input name="n" type="password" placeholder="New password (4+ characters)" autocomplete="new-password" minlength="4" required>`, 'Change', async f => {
    const n = String(f.get('n')); if (n.length < 4) throw new Error('Use at least 4 characters.');
    const p = (await get(ref(db, `${ROOT}/profiles/${fbUser.uid}`))).val();
    if (!p || p.hash !== await hashPw(p.salt, String(f.get('o')))) throw new Error('Current password is wrong.');
    const np = await makeProfile(p.username, n, p.role); np.createdAt = p.createdAt;
    await set(ref(db, `${ROOT}/profiles/${fbUser.uid}`), np); lsSet('cloudSession', JSON.stringify({ u: np.username, h: np.hash })); toast('Password changed');
  });
}

/* ---------- sign in (accounts live in the database, no Firebase Auth) ---------- */
let pending = '';
const loginMsg = m => { $('#loginMsg').textContent = m || ''; };
function showLogin(msg) {
  $('#app').classList.add('hidden'); $('#login').classList.remove('hidden'); loginMsg(msg);
  $('#loginBtn').disabled = false; $('#lp').value = '';
}
function logout() { lsSet('cloudSession', ''); leave(); showLogin(''); }
function leave() {
  subs.forEach(u => u()); subs = []; fbUser = null; me = null; admin = false; myAll = []; items = []; folders = []; profiles = {}; allU = {};
  usageMap = {}; token = ''; loaded = false; usageSent = null; selected.clear(); closeLb(); closePop();
  Object.values(shareSubs).forEach(u => u()); shareSubs = {}; sharedItems = {}; shares = {};
}
function enter(username, p) {
  fbUser = { uid: username }; me = p; admin = p.role === 'admin';
  if (ADMINPG && !admin) { location.replace('files.html'); return; }
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden');
  paintUser(); ADMINPG ? listenAdmin() : listen(); render();
}
function paintUser() {
  const a = $('#avatarBtn'), n = me.displayName || me.username; a.textContent = n[0].toUpperCase(); a.style.background = colorOf(me); a.title = n;
}
const COLORS = ['#1a73e8', '#d93025', '#188038', '#e37400', '#9334e6', '#12b5cb', '#c5221f', '#5f6368'];
function askProfile() {
  const cur = colorOf(me), mine = Math.max(ownBytes(), Number(usageMap[fbUser.uid] || 0));
  modal('Profile settings', `<p class="hint">Signed in as <b>${esc(me.username)}</b> (${admin ? 'administrator' : 'member'}). Your username can't be changed.</p>
    <input name="d" value="${esc(me.displayName || '')}" placeholder="Display name (shown when you share)" maxlength="40">
    <p class="hint">Avatar colour</p><div class="swatches">${COLORS.map(c => `<label><input type="radio" name="c" value="${c}" ${c === cur ? 'checked' : ''}><span style="background:${c}"></span></label>`).join('')}</div>
    <p class="hint">You are using ${fmt(mine)}.</p><button type="button" class="btn" data-pw>Change password</button>`, 'Save', async f => {
    const d = String(f.get('d')).trim(), c = String(f.get('c') || cur);
    await dbWrite({ [`profiles/${fbUser.uid}/displayName`]: d || null, [`profiles/${fbUser.uid}/color`]: c });
    me = { ...me, color: c }; if (d) me.displayName = d; else delete me.displayName; paintUser(); toast('Profile saved');
  });
  dlg.querySelector('[data-pw]').onclick = () => { dlg.close(); askPassword(); };
}
$('#loginForm').onsubmit = async e => {
  e.preventDefault(); loginMsg(''); $('#loginBtn').disabled = true;
  const u = $('#lu').value.trim().toLowerCase(), pw = $('#lp').value;
  try {
    if (!NAME_RE.test(u)) throw new Error(NAME_MSG);
    let p = (await get(ref(db, `${ROOT}/profiles/${u}`))).val();
    if (!p && u === SEED.user && pw === SEED.pass) { p = await makeProfile(u, pw, 'admin'); await set(ref(db, `${ROOT}/profiles/${u}`), p); }   // first sign-in creates the admin
    if (!p || p.hash !== await hashPw(p.salt, pw)) throw new Error('Wrong username or password.');
    lsSet('cloudSession', JSON.stringify({ u, h: p.hash })); enter(u, p);
  } catch (err) { loginMsg(friendly(err)); $('#loginBtn').disabled = false; }
};
async function resume() {
  let s = null; try { s = JSON.parse(lsGet('cloudSession') || 'null'); } catch {}
  if (!s?.u) return showLogin('');
  try {
    const p = (await get(ref(db, `${ROOT}/profiles/${s.u}`))).val();
    if (p && p.hash === s.h) enter(s.u, p); else showLogin(p ? 'Your password was changed. Please sign in again.' : '');
  } catch (e) { showLogin(friendly(e)); }
}
function wireHeader() {
  $('#menuBtn').innerHTML = ic('menu'); $('#logoMark').innerHTML = '<img src="logo.svg" alt="">'; $('#loginLogo').innerHTML = '<img src="logo.svg" alt="">';
  $('#searchIc').innerHTML = ic('search'); $('#appsBtn').innerHTML = ic('apps');
  $('#menuBtn').onclick = () => $('#side').classList.toggle('open');
  $('#appsBtn').onclick = () => popover($('#appsBtn'), `<div class="apps">
    <a href="index.html" class="app">${ic('photo')}<span>Photos</span></a><a href="files.html" class="app">${ic('cloud')}<span>Drive</span></a>
    ${admin ? `<a href="admin.html" class="app">${ic('settings')}<span>Admin</span></a>` : ''}</div>`, () => {});
  $('#avatarBtn').onclick = () => popover($('#avatarBtn'), `<div class="acct"><div class="big" style="background:${colorOf(me)}">${esc((me.displayName || me.username)[0].toUpperCase())}</div>
    <b>${esc(me.displayName || me.username)}</b><small>${esc(me.username)} · ${admin ? 'Administrator' : 'Member'}</small><small>My Cloud v3</small></div>
    <button class="mi" data-p="profile">${ic('edit')}Profile settings</button>
    ${admin && !ADMINPG ? `<button class="mi" data-p="admin">${ic('settings')}Admin dashboard</button>` : ''}
    <button class="mi" data-p="pw">${ic('key')}Change password</button><button class="mi" data-p="out">${ic('logout')}Sign out</button>`, p => {
    if (p === 'admin') location.href = 'admin.html'; else if (p === 'profile') askProfile(); else if (p === 'pw') askPassword(); else logout();
  });
  document.querySelectorAll('.nav[data-view]').forEach(b => b.onclick = () => setView(b.dataset.view));
  $('#settingsNav').onclick = () => { $('#side').classList.remove('open'); askProfile(); };
  if (!ADMINPG) $('#importNav').onclick = () => { $('#side').classList.remove('open'); askImport(); };
  $('#search').oninput = e => { q = e.target.value.trim().toLowerCase(); if (view === 'folders') view = 'all'; ashown = 150; render(); };
}
function setView(v) { view = v; selected.clear(); ashown = 150; $('#side').classList.remove('open'); $('#main').scrollTop = 0; render(); }

/* ---------- data (library pages) ---------- */
function listen() {
  const uid = fbUser.uid;
  subs.push(onValue(ref(db, `${ROOT}/u/${uid}`), snap => {
    const v = snap.val() || {};
    myAll = Object.entries(v.items || {}).map(([id, p]) => ({ id, uid, ...p })).sort((a, b) => b.takenAt - a.takenAt);
    items = myAll.filter(f => (f.page || 'files') === PAGE);
    folders = Object.entries(v[CONT] || {}).map(([id, a]) => ({ id, ...a })).sort((a, b) => b.createdAt - a.createdAt);
    loaded = true; render(); if (lbIdx >= 0) lbRefresh(); syncUsage(); purgeOld(); repairHeic();
  }, e => { $('#main').innerHTML = `<div class="empty"><p>Couldn't load your files. ${esc(friendly(e))}</p></div>`; }));
  subs.push(onValue(ref(db, `${ROOT}/settings`), s => { quotaGB = Number(s.val()?.quotaGB) > 0 ? Number(s.val().quotaGB) : DEFAULT_GB; render(); }));
  subs.push(onValue(ref(db, `${ROOT}/usage`), s => { usageMap = s.val() || {}; render(); }));
  subs.push(onValue(ref(db, `${ROOT}/secret/ghToken`), s => { token = s.val() || ''; }));
  subs.push(onValue(ref(db, `${ROOT}/profiles`), s => { profiles = s.val() || {}; if (profiles[uid]) { me = profiles[uid]; paintUser(); } render(); }));
  subs.push(onValue(ref(db, `${ROOT}/shares`), s => { shares = s.val() || {}; syncShares(); render(); }));
}
function syncShares() {                                                   // follows each item that was shared with me, live
  const mine = shares[fbUser.uid] || {};
  for (const [key, sh] of Object.entries(mine)) if (!shareSubs[key]) {
    shareSubs[key] = onValue(ref(db, `${ROOT}/u/${sh.from}/items/${sh.id}`), s => {
      const v = s.val();
      if (v) sharedItems[key] = { id: sh.id, uid: sh.from, shared: true, shareKey: key, ...v }; else delete sharedItems[key];
      render(); if (lbIdx >= 0) lbRefresh();
    });
  }
  for (const key of Object.keys(shareSubs)) if (!mine[key]) { shareSubs[key](); delete shareSubs[key]; delete sharedItems[key]; }
}
function syncUsage() {                                                    // keeps the shared storage meter honest
  const b = ownBytes(); if (usageSent === b || Number(usageMap[fbUser.uid] || 0) === b) { usageSent = b; return; }
  usageSent = b; dbWrite({ [`usage/${fbUser.uid}`]: b }).catch(e => console.error(e));
}

/* ---------- file storage (GitHub) ---------- */
async function gh(path, opts = {}, tk = token) {
  const r = await fetch(API + path, { ...opts, headers: { ...(tk ? { Authorization: `Bearer ${tk}` } : {}), Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' } });
  if (!r.ok) { const e = new Error(r.status === 404 ? 'Storage repo or branch not found. Check config.js.' : r.status === 401 ? 'The storage token was not accepted. The admin needs to replace it in Settings.' : `Storage request failed (${r.status})`); e.status = r.status; throw e; }
  return r.status === 204 ? null : r.json();
}
const needToken = () => { if (!token) throw new Error('File storage is not set up yet. The admin needs to add the storage token in Admin > Settings.'); };
const toB64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
async function commitChanges(adds, dels, message) {
  needToken();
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
      let tree; try { tree = await gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: base.tree.sha, tree: entries }) }); } catch (e) { e.where = 'tree'; throw e; }
      const c = await gh('/git/commits', { method: 'POST', body: JSON.stringify({ message, tree: tree.sha, parents: [head.object.sha] }) });
      await gh(`/git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) });
      return;
    } catch (e) { last = e; if (e.where === 'tree' || (e.status !== 422 && e.status !== 409)) throw e; await sleep(800 * (i + 1)); }
  }
  throw last;
}
async function hardDelete(list) {                                          // list items carry .uid (their owner)
  if (!list.length) return;
  needToken();
  for (let i = 0; i < list.length; i += 40) {
    const part = list.slice(i, i + 40), paths = [...new Set(part.flatMap(f => [f.orig, f.thumb, f.view]).filter(Boolean))];
    try { await commitChanges([], paths, `Remove ${part.length} file${part.length === 1 ? '' : 's'}`); }
    catch (e) { if (!(e.where === 'tree' && e.status === 422)) throw e; }   // already gone: still clear the records
    const u = {}; part.forEach(f => { u[`u/${f.uid}/items/${f.id}`] = null; for (const [to, m] of Object.entries(shares)) if (m[`${f.uid}_${f.id}`]) u[`shares/${to}/${f.uid}_${f.id}`] = null; }); await dbWrite(u);
  }
}
let repairing = false; const heicTried = new Set();
// HEIC photos added earlier have no usable preview (the browser can't draw them). Make JPEG previews for them once, in the background.
async function repairHeic() {
  if (repairing || busy || !token || ADMINPG) return;
  const bad = myAll.filter(f => !f.trashedAt && isHeic(f) && !f.view && (!f.thumb || f.thumb === f.orig) && !heicTried.has(f.id));
  if (!bad.length) return;
  repairing = true; let fixed = 0;
  try {
    toast(`Making previews for ${bad.length} HEIC photo${bad.length === 1 ? '' : 's'}…`);
    for (let i = 0; i < bad.length; i += 4) {
      const adds = [], u = {}, tmp = [];
      await Promise.all(bad.slice(i, i + 4).map(async f => {
        heicTried.add(f.id);
        try {
          const r = await fetch(fileUrl(f.orig)); if (!r.ok) throw new Error('fetch ' + r.status);
          const pv = await preview(new File([await r.blob()], f.name || 'photo.heic', { type: 'image/heic' }));
          if (!pv) return;
          const base = `files/${f.id}/`;
          adds.push({ path: base + 'thumb.jpg', blob: pv.blob }); if (pv.view) adds.push({ path: base + 'view.jpg', blob: pv.view });
          tmp.push([f.id, pv]);
          u[`u/${f.uid}/items/${f.id}/thumb`] = base + 'thumb.jpg'; if (pv.view) u[`u/${f.uid}/items/${f.id}/view`] = base + 'view.jpg';
          u[`u/${f.uid}/items/${f.id}/w`] = pv.w; u[`u/${f.uid}/items/${f.id}/h`] = pv.h;
          if (!/hei[cf]$/i.test(f.mime || '')) u[`u/${f.uid}/items/${f.id}/mime`] = 'image/heic';
        } catch (e) { console.error(e); }
      }));
      if (!adds.length) continue;
      await commitChanges(adds, [], `Add ${tmp.length} HEIC previews`);
      tmp.forEach(([id, pv]) => { localThumb[id] = URL.createObjectURL(pv.blob); });
      await dbWrite(u); fixed += tmp.length;
    }
    if (fixed) toast(`${fixed} HEIC photo${fixed === 1 ? '' : 's'} fixed.`);
  } catch (e) { console.error(e); } finally { repairing = false; }
}
async function purgeOld() {
  if (purging || !token || ADMINPG) return;
  const cutoff = Date.now() - TRASH_DAYS * 864e5, old = myAll.filter(f => f.trashedAt && f.trashedAt < cutoff);
  if (!old.length) return;
  purging = true; try { await hardDelete(old); } catch (e) { console.error(e); } purging = false;
}
window.imgRetry = img => {
  const n = +img.dataset.r || 0; if (n >= 12) return;
  const base = img.dataset.src; if (!base || base.startsWith('blob:')) return;
  setTimeout(() => { img.dataset.r = n + 1; img.src = base + (base.includes('?') ? '&' : '?') + 'r=' + (n + 1); }, 5000);
};

/* ---------- library views ---------- */
function visible() {
  if (view === 'shared') { const l = sharedList(); return q ? l.filter(f => (f.name || '').toLowerCase().includes(q)) : l; }
  let l = items.filter(f => view === 'bin' ? f.trashedAt : !f.trashedAt);
  if (view === 'starred') l = l.filter(f => f.fav);
  if (folderOf()) l = l.filter(f => f.folder === folderOf());
  else if (!PHOTOS && view === 'all' && !q) l = l.filter(f => !f.folder || !folders.some(x => x.id === f.folder));
  if (q) l = items.filter(f => !f.trashedAt && (f.name || '').toLowerCase().includes(q));
  return l;
}
function renderMeter() {
  const u = used();
  $('#meterB').style.width = Math.min(100, u / quota() * 100) + '%'; $('#meterB').classList.toggle('full', u / quota() > .9);
  $('#meterT').textContent = `${fmt(u)} of ${fmt(quota())} used`;
}
function render() {
  document.querySelectorAll('.nav').forEach(b => b.classList.toggle('active', b.dataset.view === view || (b.dataset.view === 'folders' && !!folderOf()) || (b.dataset.view === 'all' && !!folderOf() && !PHOTOS)));
  if (!loaded && !ADMINPG) return;
  if (ADMINPG) return renderAdmin();
  renderMeter();
  selected = new Set([...selected].filter(id => byId(id)));
  const list = view === 'folders' ? [] : visible();
  const selecting = selected.size > 0, fid = folderOf(), fname = fid ? esc(folders.find(f => f.id === fid)?.name || L.one) : '';
  let html = '';
  if (selecting) {
    html += `<div class="bar sel"><button class="icon" data-act="clear">${ic('close')}</button><b>${selected.size} selected</b><span class="sp"></span>`;
    if (view === 'bin') html += `<button class="ib" data-act="restore">${ic('restore')}Restore</button><button class="ib danger" data-act="purge">Delete forever</button>`;
    else if (view === 'shared') html += `<button class="ib" data-act="download">${ic('down')}Download</button><button class="ib danger" data-act="unshare">Remove from my list</button>`;
    else {
      html += `<button class="ib" data-act="star">${ic('star')}${L.star}</button><button class="ib" data-act="share">${ic('share')}Share</button><button class="ib" data-act="move">${ic('folder')}Move</button>`;
      if (selected.size === 1) html += `<button class="ib" data-act="rename">${ic('edit')}Rename</button>`;
      html += `<button class="ib" data-act="download">${ic('down')}Download</button>`;
      if (fid) html += `<button class="ib" data-act="unfile">Remove from ${L.one}</button>`;
      html += `<button class="ib" data-act="trash">${ic('trash')}Bin</button>`;
    }
    html += `</div>`;
  } else {
    const titles = { all: L.all, folders: L.folders, starred: L.starred, bin: L.bin, shared: 'Shared with me' };
    html += `<div class="bar">`;
    if (fid && !PHOTOS) html += `<nav class="crumbs"><button data-act="home">${L.all}</button>${ic('right')}<h2>${fname}</h2></nav>`;
    else if (fid) html += `<button class="icon" data-act="back">${ic('left')}</button><h2>${fname}</h2>`;
    else html += `<h2>${q ? `Results for “${esc(q)}”` : titles[view]}</h2>`;
    html += `<span class="sp"></span>`;
    if (view === 'bin' && list.length) html += `<button class="ib danger" data-act="empty">Empty bin</button>`;
    if (view === 'folders') html += `<button class="ib" data-act="newFolder">${ic('plus')}New ${L.one}</button>`;
    if (fid) html += `<button class="ib" data-act="renameFolder">Rename</button><button class="ib danger" data-act="deleteFolder">Delete ${L.one}</button>`;
    if (!PHOTOS && view !== 'folders') html += `<div class="seg"><button class="${layout === 'list' ? 'on' : ''}" data-act="lay-list" title="List view">${ic('list')}</button><button class="${layout === 'grid' ? 'on' : ''}" data-act="lay-grid" title="Grid view">${ic('grid')}</button></div>`;
    html += `</div>`;
  }
  if (view === 'shared') html += `<p class="note">Shared with you by other people. You can view and download these.</p>`;
  if (view === 'bin') html += `<p class="note">Items in the bin are deleted forever after ${TRASH_DAYS} days.</p>`;

  const tick = f => `<div class="chk" data-chk="${f.id}">${ic('check')}</div>`;
  const star = f => f.fav && !f.shared ? `<div class="star">${ic('starOn')}</div>` : '';
  const img = f => { const s = thumbSrc(f); return s ? `<img loading="lazy" src="${esc(s)}" data-src="${esc(s)}" alt="${esc(f.name)}" onerror="imgRetry(this)">` : ''; };

  if (view === 'folders') {                                               // Albums (photos page)
    html += `<div class="albums">` + folders.map(f => {
      const inside = items.filter(x => x.folder === f.id && !x.trashedAt), cover = inside.find(x => thumbSrc(x)), n = inside.length;
      return `<div class="album" data-folder="${f.id}"><div class="cover">${cover ? `<img loading="lazy" src="${esc(thumbSrc(cover))}" alt="">` : ic('photo')}</div><b>${esc(f.name)}</b><small>${n} item${n === 1 ? '' : 's'}</small></div>`;
    }).join('') + `</div>`;
    if (!folders.length) html += `<div class="empty">${ic('folder')}<p>No albums yet. Create one, or add photos to an album with Move.</p></div>`;
    $('#main').innerHTML = html; return;
  }
  const showFolders = !PHOTOS && view === 'all' && !q && !fid && folders.length;
  if (showFolders) html += `<h3 class="sec">Folders</h3><div class="chips">` + folders.map(f => `<div class="fchip" data-folder="${f.id}">${ic('folder')}<span>${esc(f.name)}</span></div>`).join('') + `</div>`;
  if (!list.length) {
    const msg = view === 'bin' ? 'The bin is empty.' : q ? 'No matches.' : view === 'shared' ? 'Nothing has been shared with you yet.' : view === 'starred' ? `Nothing ${PHOTOS ? 'in favourites' : 'starred'} yet.` : fid ? `This ${L.one} is empty.` : L.hint;
    $('#main').innerHTML = html + (showFolders && !q ? '' : '') + `<div class="empty">${ic(view === 'bin' ? 'trash' : PHOTOS ? 'photo' : 'cloud')}<p>${msg}</p></div>`; return;
  }
  if (PHOTOS) {
    const groups = new Map();
    for (const f of list) { const k = dayLabel(f.takenAt); (groups.get(k) || groups.set(k, []).get(k)).push(f); }
    html += `<div class="${selecting ? 'selecting' : ''}">`;
    for (const [k, fs] of groups) html += `<div class="day">${k}</div><div class="row">` + fs.map(f =>
      `<div class="ph ${selected.has(f.id) ? 'on' : ''}" data-id="${f.id}" style="--ar:${((f.w / f.h) || 1.33).toFixed(3)}" title="${esc(f.name)}">${img(f) || `<div class="ico">${ic(kindOf(f).i)}</div>`}${isVid(f) ? `<div class="vb">${ic('play')}</div>` : ''}${tick(f)}${star(f)}</div>`).join('') + `</div>`;
    html += `</div>`;
  } else {
    if (showFolders) html += `<h3 class="sec">Files</h3>`;
    if (layout === 'list') {
      html += `<div class="list ${selecting ? 'selecting' : ''}"><div class="lrow lhead"><span></span><span>Name</span><span class="lmod">Modified</span><span class="lsize">Size</span></div>` + list.map(f => {
        const k = kindOf(f);
        return `<div class="lrow ${selected.has(f.id) ? 'on' : ''}" data-id="${f.id}"><span class="lc" data-chk="${f.id}"><span class="box">${ic('check')}</span></span><span class="lname"><span class="kind" style="color:${k.c}">${ic(k.i)}</span><span class="t">${esc(f.name)}</span>${f.fav && !f.shared ? `<span class="sm">${ic('starOn')}</span>` : ''}</span><span class="lmod">${when(f.takenAt)}</span><span class="lsize">${fmt(f.size || 0)}</span></div>`;
      }).join('') + `</div>`;
    } else {
      html += `<div class="dgrid ${selecting ? 'selecting' : ''}">` + list.map(f => {
        const k = kindOf(f);
        return `<div class="dcard ${selected.has(f.id) ? 'on' : ''}" data-id="${f.id}" title="${esc(f.name)}"><div class="dtop"><span class="kind" style="color:${k.c}">${ic(k.i)}</span><b>${esc(f.name)}</b></div>
          <div class="dprev">${img(f) || `<span class="bigicon" style="color:${k.c}">${ic(k.i)}</span>`}</div>${tick(f)}${star(f)}</div>`;
      }).join('') + `</div>`;
    }
  }
  $('#main').innerHTML = html;
}

/* ---------- actions ---------- */
async function makeFolder(name) { const id = push(ref(db, `${ROOT}/u/${fbUser.uid}/${CONT}`)).key; await dbWrite({ [`u/${fbUser.uid}/${CONT}/${id}`]: { name, createdAt: Date.now() } }); return id; }
function pickFolder(ids) {
  dlg.innerHTML = `<h3>Move to ${L.one}</h3><button class="opt" data-none>${ic('home')}${PHOTOS ? 'No album' : 'My Files'}</button><button class="opt" data-new>${ic('plus')}New ${L.one}</button>` +
    folders.map(f => `<button class="opt" data-f="${f.id}">${ic('folder')}${esc(f.name)}</button>`).join('') + `<div class="actions"><button class="btn" data-close>Cancel</button></div>`;
  dlg.onclick = e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.matches('[data-close]')) return dlg.close();
    if (t.matches('[data-new]')) { dlg.close(); return askName(`New ${L.one}`, '', async name => { await moveTo(ids, await makeFolder(name)); }); }
    dlg.close(); run(() => moveTo(ids, t.dataset.f || null));
  };
  dlg.showModal();
}
async function moveTo(ids, folder) { const u = {}; ids.forEach(id => u[ip(id, 'folder')] = folder); await dbWrite(u); selected.clear(); render(); toast('Moved'); }
const sel = () => [...selected].map(byId).filter(Boolean);
async function setSel(fn) { const u = {}; sel().forEach(f => fn(u, f)); await dbWrite(u); selected.clear(); render(); }
async function download(list) {
  for (const f of list) {
    const url = fileUrl(f.orig);
    try { const r = await fetch(url); if (!r.ok) throw 0; const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
    catch { window.open(url, '_blank'); }
    await sleep(300);
  }
}
function askShare(list) {
  const others = people().filter(p => p.uid !== fbUser.uid);
  if (!list.length) return;
  if (!others.length) return toast('There is nobody else to share with yet. The admin can add people.');
  const has = uid => list.every(f => shares[uid]?.[`${fbUser.uid}_${f.id}`]);
  modal(`Share ${list.length === 1 ? esc(list[0].name) : list.length + ' items'}`, `<p class="hint">Choose who can see ${list.length === 1 ? 'this' : 'these'}. They can view and download, not change or delete. Untick someone to stop sharing.</p><div class="who">` +
    others.map(p => `<label class="chkrow"><input type="checkbox" name="to" value="${p.uid}" ${has(p.uid) ? 'checked' : ''}><span class="av" style="background:${colorOf(p)}">${esc((p.displayName || p.username)[0].toUpperCase())}</span><span>${esc(p.displayName || p.username)} <small class="mute">${esc(p.username)}</small></span></label>`).join('') + `</div>`, 'Done', async f => {
    const want = new Set(f.getAll('to')), u = {};
    for (const p of others) for (const it of list) {
      const k = `${fbUser.uid}_${it.id}`;
      if (want.has(p.uid)) { if (!shares[p.uid]?.[k]) u[`shares/${p.uid}/${k}`] = { from: fbUser.uid, id: it.id, at: Date.now() }; }
      else if (shares[p.uid]?.[k]) u[`shares/${p.uid}/${k}`] = null;
    }
    if (Object.keys(u).length) await dbWrite(u);
    selected.clear(); render(); toast('Sharing updated');
  });
}
const rename = f => askName('Rename', f.name, async name => { await dbWrite({ [ip(f.id, 'name')]: name }); selected.clear(); });
const actions = {
  clear() { selected.clear(); render(); },
  back() { setView('folders'); }, home() { setView('all'); },
  'lay-list'() { layout = 'list'; lsSet('cloudLayout', 'list'); render(); }, 'lay-grid'() { layout = 'grid'; lsSet('cloudLayout', 'grid'); render(); },
  async star() { const all = sel().every(f => f.fav); await setSel((u, f) => u[ip(f.id, 'fav')] = all ? null : true); },
  move() { pickFolder([...selected]); },
  share() { askShare(sel()); },
  async unshare() { const u = {}; sel().forEach(f => u[`shares/${fbUser.uid}/${f.shareKey}`] = null); await dbWrite(u); selected.clear(); render(); toast('Removed'); },
  rename() { rename(sel()[0]); },
  async download() { await download(sel()); },
  async unfile() { await setSel((u, f) => u[ip(f.id, 'folder')] = null); },
  async trash() { const n = selected.size; await setSel((u, f) => { u[ip(f.id, 'trashedAt')] = Date.now(); }); toast(`${n} moved to bin`); },
  async restore() { await setSel((u, f) => u[ip(f.id, 'trashedAt')] = null); },
  async purge() { if (!confirm(`Delete ${selected.size} item(s) forever? This can't be undone.`)) return; const l = sel(); selected.clear(); await hardDelete(l); toast('Deleted'); },
  async empty() { const l = items.filter(f => f.trashedAt); if (!confirm(`Delete ${l.length} item(s) forever? This can't be undone.`)) return; await hardDelete(l); toast('Bin emptied'); },
  newFolder() { askName(`New ${L.one}`, '', async name => { await makeFolder(name); }); },
  renameFolder() { const id = folderOf(); askName(`Rename ${L.one}`, folders.find(f => f.id === id)?.name || '', name => dbWrite({ [`u/${fbUser.uid}/${CONT}/${id}/name`]: name })); },
  async deleteFolder() {
    const id = folderOf(); if (!confirm(`Delete this ${L.one}? What's inside stays in ${L.all}.`)) return;
    const u = { [`u/${fbUser.uid}/${CONT}/${id}`]: null }; items.filter(f => f.folder === id).forEach(f => u[ip(f.id, 'folder')] = null);
    await dbWrite(u); setView(PHOTOS ? 'folders' : 'all');
  }
};

/* ---------- upload ---------- */
const isHeicName = n => /\.hei[cf]$/i.test(n || ''), isHeic = f => /hei[cf]$/i.test(f.type || f.mime || '') || isHeicName(f.name);
let heicP;
const loadHeic = () => window.heic2any ? Promise.resolve(window.heic2any) : (heicP ||= new Promise((ok, fail) => {
  const el = document.createElement('script'); el.src = 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';
  el.onload = () => ok(window.heic2any); el.onerror = () => { heicP = null; fail(new Error("Couldn't load the HEIC converter. Check your internet connection.")); };
  document.head.appendChild(el);
}));
// Chrome, Firefox and Edge can't show HEIC (iPhone) photos, so they are converted to JPEG for the small and large previews. The original is kept untouched.
async function heicToJpeg(file) {
  const conv = await loadHeic();
  const out = await conv({ blob: file, toType: 'image/jpeg', quality: 0.88 });
  return Array.isArray(out) ? out[0] : out;
}
async function preview(file) {
  const heic = isHeic(file);
  let srcBlob = file;
  if (heic) { try { srcBlob = await heicToJpeg(file); } catch (e) { console.error(e); srcBlob = file; } }   // Safari can still show it natively
  const src = URL.createObjectURL(srcBlob), vid = file.type.startsWith('video/');
  try {
    const m = await new Promise((ok, fail) => {
      const el = document.createElement(vid ? 'video' : 'img');
      const t = setTimeout(() => fail(new Error('timeout')), 15000); el.onerror = fail;
      if (vid) { el.muted = true; el.playsInline = true; el.preload = 'auto'; el.onloadeddata = () => { el.onseeked = () => { clearTimeout(t); ok(el); }; el.currentTime = Math.min(0.5, el.duration / 2 || 0); }; }
      else el.onload = () => { clearTimeout(t); ok(el); };
      el.src = src;
    });
    const w = m.videoWidth || m.naturalWidth, h = m.videoHeight || m.naturalHeight;
    const draw = async (max, q) => {
      const s = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(m, 0, 0, c.width, c.height);
      return new Promise(r => c.toBlob(r, 'image/jpeg', q));
    };
    const blob = await draw(480, 0.82);
    return blob ? { blob, w, h, view: heic ? await draw(2000, 0.86) : null } : null;
  } catch { return null; } finally { URL.revokeObjectURL(src); }
}
// Web-page style files would run as pages on the storage site, so they are stored with a plain extension (the real name is kept).
const storedName = n => { const e = extOf(n), safe = (n.replace(/[^\w.\-]+/g, '_').slice(-80)) || 'file'; return /^(html?|xhtml|svg|xml|js|mjs|php)$/.test(e) ? safe + '.bin' : safe; };
async function prepare(file, folder) {
  const mime = file.type || EXT_MIME[extOf(file.name)] || 'application/octet-stream';
  const pv = /^(image|video)\//.test(mime) ? await preview(file) : null;
  const id = push(ref(db, `${ROOT}/u/${fbUser.uid}/items`)).key;
  const base = `files/${id}/`, nm = storedName(file.name);
  const adds = [{ path: base + nm, blob: file }];
  const meta = { page: PAGE, name: file.name, orig: base + nm, mime, size: file.size + (pv?.blob.size || 0) + (pv?.view?.size || 0), takenAt: file.lastModified || Date.now(), createdAt: Date.now() };
  if (folder) meta.folder = folder;
  if (pv) { adds.push({ path: base + 'thumb.jpg', blob: pv.blob }); meta.thumb = base + 'thumb.jpg'; meta.w = pv.w; meta.h = pv.h; localThumb[id] = URL.createObjectURL(pv.blob); if (pv.view) { adds.push({ path: base + 'view.jpg', blob: pv.view }); meta.view = base + 'view.jpg'; } }
  return { id, meta, adds };
}
async function uploadFiles(list) {
  if (busy) return toast('Please wait for the current upload to finish.');
  const all = [...list]; if (!all.length) return;
  if (!token) return toast('File storage is not set up yet. Ask the admin to add the storage token.');
  const failed = [], files = [];
  for (const f of all) (PHOTOS && !/^(image|video)\//.test(f.type) ? failed.push(`${f.name} (not a photo or video. Use Drive for other files)`) : f.size > MAX ? failed.push(`${f.name} (over ${Math.round(MAX / 1048576)} MB)`) : files.push(f));
  const room = quota() - used(), need = files.reduce((s, f) => s + f.size, 0);
  if (need > room) { toast(`Not enough space: ${fmt(Math.max(0, room))} left. Empty the bin or ask the admin to raise the limit.`); return; }
  if (!files.length) return alert('Not uploaded:\n' + failed.join('\n'));
  busy = true; let done = 0, stop = false, handled = failed.length; const folder = folderOf();
  const paint = () => { $('#progT').textContent = `Uploading ${handled} of ${all.length}`; $('#progB').style.width = (handled / all.length * 100) + '%'; };
  $('#prog').classList.remove('hidden'); paint();
  try {
    let i = 0;
    while (i < files.length && !stop) {
      const prepared = []; let bytes = 0;
      while (i < files.length && prepared.length < 6 && bytes < 30 * 1048576) {
        const f = files[i++];
        try { prepared.push(await prepare(f, folder)); bytes += f.size; } catch (e) { console.error(e); failed.push(f.name); handled++; }
      }
      if (!prepared.length) { paint(); continue; }
      try {
        await commitChanges(prepared.flatMap(p => p.adds), [], `Add ${prepared.length} file${prepared.length === 1 ? '' : 's'}`);
        const u = {}; prepared.forEach(p => u[`u/${fbUser.uid}/items/${p.id}`] = p.meta); await dbWrite(u);
        done += prepared.length;
      } catch (e) {
        console.error(e); failed.push(...prepared.map(p => `${p.meta.name} (${friendly(e)})`));
        if (e.status === 401 || e.status === 403 || /PERMISSION_DENIED/.test(e.message)) { toast(friendly(e)); stop = true; }
      }
      handled += prepared.length; paint();
    }
  } finally {
    busy = false; $('#prog').classList.add('hidden');
    if (!stop) toast(`${done} uploaded. New files can take a minute to appear for others.`);
    if (failed.length) alert('Not uploaded:\n' + failed.join('\n'));
  }
}

/* ---------- import files that are already in the GitHub repo ---------- */
const EXT_MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', heic: 'image/heic', heif: 'image/heif', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', pdf: 'application/pdf' };
function parseRepoPath(input) {
  const s = input.trim(), m = s.match(/github\.com\/([^/]+)\/([^/]+)\/(?:tree|blob)\/([^/]+)\/(.+?)\/*$/i);
  if (m) {
    if (m[1].toLowerCase() !== String(gh_.owner).toLowerCase() || m[2].replace(/\.git$/, '').toLowerCase() !== String(gh_.repo).toLowerCase()) throw new Error(`That link is for a different repo. This app uses ${gh_.owner}/${gh_.repo}.`);
    if (m[3] !== BRANCH) throw new Error(`That link is for the "${m[3]}" branch. This app uses "${BRANCH}".`);
    return decodeURIComponent(m[4]);
  }
  if (/^https?:\/\//i.test(s)) throw new Error('Paste the link of a folder inside your repo, or just type the folder name.');
  return s.replace(/^\/+|\/+$/g, '');
}
async function planImport(input, intoNew) {
  if (busy) throw new Error('Please wait for the current upload to finish.');
  const path = parseRepoPath(input); if (!path) throw new Error('Type the folder name or paste its link.');
  const tree = await gh(`/git/trees/${encodeURIComponent(BRANCH)}?recursive=1`, {}, token);
  const found = tree.tree.filter(t => t.type === 'blob' && (t.path === path || t.path.startsWith(path + '/')) && !t.path.startsWith('files/') && !t.path.split('/').some(x => x.startsWith('.')));
  if (!found.length) throw new Error(`Nothing found at "${path}" in ${gh_.owner}/${gh_.repo}. Check the name (capitals matter).${tree.truncated ? ' The repo is very large, so GitHub only listed part of it.' : ''}`);
  const known = new Set(myAll.map(f => f.orig)); let dupes = 0, other = 0; const todo = [];
  for (const t of found) {
    const mime = EXT_MIME[extOf(t.path)] || 'application/octet-stream';
    if (known.has(t.path)) dupes++; else if (PHOTOS && !/^(image|video)\//.test(mime)) other++; else todo.push({ path: t.path, size: t.size || 0, mime });
  }
  if (!todo.length) throw new Error(dupes ? 'Everything in there is already added.' : 'There are no photos or videos in there. Use Drive for other files.');
  const need = todo.reduce((a, t) => a + t.size, 0), room = quota() - used();
  if (need > room) throw new Error(`Not enough space: those files are ${fmt(need)} and ${fmt(Math.max(0, room))} is left.`);
  const name = path.split('/').pop();
  if (!confirm(`Add ${todo.length} file${todo.length === 1 ? '' : 's'} (${fmt(need)}) from "${path}"?${dupes ? `\n${dupes} already added will be skipped.` : ''}${other ? `\n${other} that are not photos or videos will be skipped.` : ''}`)) return null;
  return { todo, folderName: intoNew ? name : null };
}
async function runImport(plan) {
  busy = true; let n = 0, thumbs = 0; const total = plan.todo.length;
  const paint = () => { $('#progT').textContent = `Adding ${n} of ${total}`; $('#progB').style.width = (n / total * 100) + '%'; };
  $('#prog').classList.remove('hidden'); paint();
  try {
    const folder = plan.folderName ? await makeFolder(plan.folderName) : folderOf();
    for (let i = 0; i < total; i += 6) {
      const batch = plan.todo.slice(i, i + 6), adds = [], rows = [];
      await Promise.all(batch.map(async t => {
        const id = push(ref(db, `${ROOT}/u/${fbUser.uid}/items`)).key, now = Date.now();
        const meta = { page: PAGE, name: t.path.split('/').pop(), orig: t.path, mime: t.mime, size: t.size, takenAt: now, createdAt: now, imported: true };
        if (folder) meta.folder = folder;
        const media = /^(image|video)\//.test(t.mime);
        if (media && token && t.size < (t.mime.startsWith('video/') ? 40 : 25) * 1048576) {
          try {
            const r = await fetch(fileUrl(t.path)); if (!r.ok) throw 0;
            const pv = await preview(new File([await r.blob()], meta.name, { type: t.mime }));
            if (pv) { adds.push({ path: `files/${id}/thumb.jpg`, blob: pv.blob }); meta.thumb = `files/${id}/thumb.jpg`; meta.w = pv.w; meta.h = pv.h; localThumb[id] = URL.createObjectURL(pv.blob); if (pv.view) { adds.push({ path: `files/${id}/view.jpg`, blob: pv.view }); meta.view = `files/${id}/view.jpg`; } }
          } catch (e) { console.error(e); }
        }
        if (!meta.thumb && t.mime.startsWith('image/')) meta.thumb = t.path;   // no small copy: use the original
        rows.push([id, meta]);
      }));
      if (adds.length) {
        try { await commitChanges(adds, [], `Add ${adds.length} previews`); thumbs += adds.length; }
        catch (e) { console.error(e); rows.forEach(([id, m]) => { if (m.thumb === `files/${id}/thumb.jpg`) { if (m.mime.startsWith('image/')) m.thumb = m.orig; else delete m.thumb; delete m.view; delete localThumb[id]; } }); }
      }
      const u = {}; rows.forEach(([id, m]) => u[`u/${fbUser.uid}/items/${id}`] = m); await dbWrite(u);
      n += batch.length; paint();
    }
    toast(`${n} file${n === 1 ? '' : 's'} added from GitHub.`);
  } finally { busy = false; $('#prog').classList.add('hidden'); }
}
function askImport() {
  const hasFolder = !!folderOf();
  modal('Import from GitHub', `<p class="hint">For files that are already in <b>${esc(gh_.owner)}/${esc(gh_.repo)}</b>. Type the folder name (like <code>holiday</code> or <code>trips/2026</code>) or paste its GitHub link. Nothing is uploaded again.</p>
    <input name="p" placeholder="Folder name or GitHub link" autocapitalize="none" spellcheck="false" required>
    ${hasFolder ? '' : `<label class="chkrow"><input type="checkbox" name="n" checked> Put them in a new ${L.one} with the folder's name</label>`}
    <p class="hint">Deleting an imported file for good also deletes it from GitHub.</p>`, 'Import', async f => {
    const plan = await planImport(String(f.get('p')), !hasFolder && !!f.get('n'));
    if (plan) setTimeout(() => run(() => runImport(plan)), 0);
  });
}

/* ---------- viewer ---------- */
function openLb(id) { lbList = visible().map(f => f.id); lbIdx = lbList.indexOf(id); $('#lb').classList.remove('hidden'); lbRefresh(true); }
let showT = null;
function stopShow() { clearInterval(showT); showT = null; $('#lbPlay').innerHTML = ic('play'); }
function toggleShow() { if (showT) return stopShow(); $('#lbPlay').innerHTML = ic('pause'); showT = setInterval(() => { if (lbIdx >= lbList.length - 1) lbIdx = -1; lbMove(1); }, 4000); }
function closeLb() { if (!$('#lb')) return; stopShow(); lbIdx = -1; $('#lb').classList.add('hidden'); $('#stage').innerHTML = ''; $('#stage').dataset.id = ''; }
function lbRefresh(force) {
  lbList = lbList.filter(id => byId(id));
  if (!lbList.length) return closeLb();
  lbIdx = Math.max(0, Math.min(lbIdx, lbList.length - 1));
  const f = byId(lbList[lbIdx]), st = $('#stage');
  $('#lbStar').innerHTML = ic(f.fav ? 'starOn' : 'star'); $('#lbMove').innerHTML = ic('folder');
  $('#lbShare').innerHTML = ic('share'); $('#lbDl').innerHTML = ic('down'); $('#lbTrash').innerHTML = ic(f.trashedAt ? 'restore' : 'trash'); $('#lbInfoBtn').innerHTML = ic('info');
  $('#lbTrash').title = f.trashedAt ? 'Restore' : 'Move to bin';
  const sh = !!f.shared; $('#lbSend').innerHTML = ic('personadd');
  document.querySelectorAll('#lbMove,#lbStar,#lbSend').forEach(b => b.classList.toggle('hidden', !!f.trashedAt || sh));
  $('#lbShare').classList.toggle('hidden', !!f.trashedAt); $('#lbTrash').classList.toggle('hidden', sh);
  const rec = f.shared ? [] : Object.entries(shares).filter(([, m]) => m[`${fbUser.uid}_${f.id}`]).map(([uid]) => dispName(uid));
  $('#lbName').textContent = f.name;
  $('#lbInfo').innerHTML = `<h4>Details</h4><dl><dt>Name</dt><dd>${esc(f.name)}</dd><dt>Date</dt><dd>${new Date(f.takenAt).toLocaleString()}</dd><dt>Size</dt><dd>${fmt(f.size || 0)}</dd>${f.w ? `<dt>Dimensions</dt><dd>${f.w} × ${f.h}</dd>` : ''}<dt>Type</dt><dd>${esc(f.mime || 'unknown')}</dd><dt>Uploaded</dt><dd>${new Date(f.createdAt).toLocaleString()}</dd>${f.shared ? `<dt>Shared by</dt><dd>${esc(dispName(f.uid))}</dd>` : ''}${rec.length ? `<dt>Shared with</dt><dd>${rec.map(esc).join(', ')}</dd>` : ''}${f.folder ? `<dt>${PHOTOS ? 'Album' : 'Folder'}</dt><dd>${esc(folders.find(x => x.id === f.folder)?.name || '')}</dd>` : ''}</dl>`;
  $('#lbPrev').style.visibility = lbIdx > 0 ? '' : 'hidden'; $('#lbNext').style.visibility = lbIdx < lbList.length - 1 ? '' : 'hidden';
  if (st.dataset.id === f.id && !force) return;
  st.dataset.id = f.id;
  const u = fileUrl(f.orig), m = f.mime || '';
  const heic = isHeic(f), big = heic ? (f.view ? fileUrl(f.view) : '') : u;   // browsers can't show HEIC, so its JPEG copy is shown
  const kind = m.startsWith('video/') ? 'video' : m.startsWith('audio/') ? 'audio' : (m.startsWith('image/') || heic) && (!heic || big || (f.thumb && f.thumb !== f.orig) || localThumb[f.id]) ? 'img' : 'none';
  if (kind === 'img') {
    st.innerHTML = `<img alt="${esc(f.name)}" src="${esc(thumbSrc(f) || big)}">`;
    if (big) { const full = new Image(); full.onload = () => { if (st.dataset.id === f.id) { const el = st.querySelector('img'); if (el) el.src = big; } }; full.src = big; }
  } else if (kind === 'video') st.innerHTML = `<video src="${esc(u)}" controls autoplay playsinline></video>`;
  else if (kind === 'audio') st.innerHTML = `<audio src="${esc(u)}" controls autoplay></audio>`;
  else st.innerHTML = `<div class="big">${ic(kindOf(f).i)}<p>${esc(f.name)}</p><p><a href="${esc(u)}" target="_blank" rel="noopener">Open</a></p></div>`;
}
const cur = () => byId(lbList[lbIdx]);
const lbMove = d => { const n = lbIdx + d; if (n >= 0 && n < lbList.length) { lbIdx = n; lbRefresh(); } };

/* ---------- admin dashboard ---------- */
function listenAdmin() {
  subs.push(onValue(ref(db, `${ROOT}/profiles`), s => { profiles = s.val() || {}; loaded = true; render(); }, e => toast(friendly(e))));
  subs.push(onValue(ref(db, `${ROOT}/u`), s => { allU = s.val() || {}; render(); syncAllUsage(); }, e => toast(friendly(e))));
  subs.push(onValue(ref(db, `${ROOT}/settings`), s => { quotaGB = Number(s.val()?.quotaGB) > 0 ? Number(s.val().quotaGB) : DEFAULT_GB; render(); }));
  subs.push(onValue(ref(db, `${ROOT}/usage`), s => { usageMap = s.val() || {}; render(); }));
  subs.push(onValue(ref(db, `${ROOT}/secret/ghToken`), s => { token = s.val() || ''; render(); }));
  subs.push(onValue(ref(db, `${ROOT}/shares`), s => { shares = s.val() || {}; }));
}
const everyFile = () => Object.entries(allU).flatMap(([uid, v]) => Object.entries(v.items || {}).map(([id, p]) => ({ id, uid, ...p })));
const bytesOf = list => list.reduce((s, f) => s + Number(f.size || 0), 0);
function syncAllUsage(force) {
  const u = {}; let diff = false;
  for (const uid of new Set([...Object.keys(allU), ...Object.keys(usageMap)])) {
    const b = bytesOf(Object.entries(allU[uid]?.items || {}).map(([id, p]) => p));
    if (force || Number(usageMap[uid] || 0) !== b) { u[`usage/${uid}`] = b || null; diff = true; }
  }
  if (diff) dbWrite(u).catch(e => console.error(e));
}
function renderAdmin() {
  const main = $('#main'), files = everyFile(), total = bytesOf(files), ppl = people();
  const lim = quota(), pct = Math.min(100, total / lim * 100);
  let html = '';
  if (view === 'overview') {
    const media = bytesOf(files.filter(f => /^(image|video)\//.test(f.mime || ''))), other = total - media, bin = bytesOf(files.filter(f => f.trashedAt));
    const rows = ppl.map(p => ({ ...p, files: files.filter(f => f.uid === p.uid), })).map(p => ({ ...p, bytes: bytesOf(p.files) })).sort((a, b) => b.bytes - a.bytes);
    html += `<div class="bar"><h2>Overview</h2></div><div class="stats">
      <div class="stat wide"><small>Storage used</small><strong>${fmt(total)}</strong><span class="mute">of ${fmt(lim)}</span><div class="meterbar"><i style="width:${pct}%" class="${pct > 90 ? 'full' : ''}"></i></div><button class="ib" data-act="quota">${ic('edit')}Change limit</button></div>
      <div class="stat"><small>Users</small><strong>${ppl.length}</strong></div><div class="stat"><small>Files</small><strong>${files.length}</strong></div>
      <div class="stat"><small>In bins</small><strong>${fmt(bin)}</strong></div></div>
      <h3 class="sec">By type</h3><div class="typebar"><i style="flex:${media || .0001};background:var(--primary)"></i><i style="flex:${other || .0001};background:#9aa0a6"></i></div>
      <p class="legend"><span><b style="background:var(--primary)"></b>Photos and videos ${fmt(media)}</span><span><b style="background:#9aa0a6"></b>Other files ${fmt(other)}</span></p>
      <h3 class="sec">By person</h3><div class="ulist">` + (rows.map(p => `<div class="urow"><span class="av" style="background:${hue(p.username)}">${esc(p.username[0].toUpperCase())}</span><div class="un"><b>${esc(p.username)}</b><small>${p.files.length} file${p.files.length === 1 ? '' : 's'}</small></div>
        <div class="ub"><i style="width:${total ? p.bytes / Math.max(total, 1) * 100 : 0}%"></i></div><span class="us">${fmt(p.bytes)}</span></div>`).join('') || `<p class="mute">No users yet.</p>`) + `</div>`;
  } else if (view === 'users') {
    const ql = q ? ppl.filter(p => p.username.includes(q)) : ppl;
    html += `<div class="bar"><h2>Users</h2><span class="sp"></span><button class="pill" data-act="addUser">${ic('personadd')}Add user</button></div>
      <div class="table"><div class="trow thead"><span>User</span><span>Role</span><span>Files</span><span>Storage</span><span>Added</span><span></span></div>` +
      ql.map(p => { const fl = files.filter(f => f.uid === p.uid), you = p.uid === fbUser.uid;
        return `<div class="trow"><span class="tu"><span class="av" style="background:${hue(p.username)}">${esc(p.username[0].toUpperCase())}</span><b>${esc(p.username)}</b>${you ? '<em>you</em>' : ''}</span>
        <span><span class="role ${p.role}">${p.role === 'admin' ? 'Admin' : 'Member'}</span></span><span>${fl.length}</span><span>${fmt(bytesOf(fl))}</span><span>${p.createdAt ? when(p.createdAt) : ''}</span>
        <span class="tact">${you ? '' : `<button class="ib" data-act="role" data-uid="${p.uid}">${p.role === 'admin' ? 'Make member' : 'Make admin'}</button><button class="ib danger" data-act="rmUser" data-uid="${p.uid}">Remove</button>`}</span></div>`; }).join('') + `</div>
      <p class="note">People sign in with their username and password. Passwords can't be viewed or reset from here. A forgotten password means removing the user and adding them again with a new username.</p>`;
  } else if (view === 'files') {
    let l = files.filter(f => (!afilter.owner || f.uid === afilter.owner) && (!afilter.kind || (afilter.kind === 'media' ? /^(image|video)\//.test(f.mime || '') : afilter.kind === 'bin' ? f.trashedAt : !/^(image|video)\//.test(f.mime || ''))) && (!q || (f.name || '').toLowerCase().includes(q)));
    l.sort((a, b) => b.createdAt - a.createdAt);
    const selA = new Set([...selected]);
    html += `<div class="bar ${selA.size ? 'sel' : ''}">` + (selA.size
      ? `<button class="icon" data-act="clear">${ic('close')}</button><b>${selA.size} selected</b><span class="sp"></span><button class="ib danger" data-act="delSel">${ic('trash')}Delete forever</button>`
      : `<h2>All files</h2><span class="sp"></span><select id="fOwner" class="sel"><option value="">Everyone</option>${ppl.map(p => `<option value="${p.uid}" ${afilter.owner === p.uid ? 'selected' : ''}>${esc(p.username)}</option>`).join('')}</select>
         <select id="fKind" class="sel"><option value="">All types</option><option value="media" ${afilter.kind === 'media' ? 'selected' : ''}>Photos and videos</option><option value="other" ${afilter.kind === 'other' ? 'selected' : ''}>Other files</option><option value="bin" ${afilter.kind === 'bin' ? 'selected' : ''}>In bin</option></select>`) + `</div>
      <p class="note">${l.length} file${l.length === 1 ? '' : 's'} · ${fmt(bytesOf(l))}</p><div class="table"><div class="trow thead files"><span></span><span>Name</span><span>Owner</span><span>Size</span><span>Uploaded</span><span></span></div>` +
      l.slice(0, ashown).map(f => { const k = kindOf(f), s = f.thumb ? fileUrl(f.thumb) : '';
        return `<div class="trow files ${selA.has(f.uid + '/' + f.id) ? 'on' : ''}"><span class="lc" data-achk="${f.uid}/${f.id}"><span class="box">${ic('check')}</span></span>
        <span class="tname">${s ? `<img src="${esc(s)}" alt="" loading="lazy">` : `<span class="kind" style="color:${k.c}">${ic(k.i)}</span>`}<span class="t">${esc(f.name)}</span>${f.trashedAt ? '<em>in bin</em>' : ''}</span>
        <span>${esc(nameOf(f.uid))}</span><span>${fmt(f.size || 0)}</span><span>${when(f.createdAt)}</span>
        <span class="tact"><a class="ib" href="${esc(fileUrl(f.orig))}" target="_blank" rel="noopener">${ic('open')}Open</a><button class="ib danger" data-act="delOne" data-key="${f.uid}/${f.id}">${ic('trash')}</button></span></div>`; }).join('') + `</div>` +
      (l.length > ashown ? `<p style="text-align:center"><button class="btn" data-act="more">Show more</button></p>` : '') + (!l.length ? `<div class="empty">${ic('file')}<p>No files match.</p></div>` : '');
  } else {
    html += `<div class="bar"><h2>Settings</h2></div><div class="panel"><h3>File storage token</h3>
      <p class="mute">${token ? `${ic('check')} A token is saved. Everyone who signs in uses it to upload.` : 'No token saved yet. Nobody can upload until you add one.'}</p>
      <p class="hint">On GitHub create a fine-grained token for only your files repo (<b>${esc(gh_.owner || '')}/${esc(gh_.repo || '')}</b>) with <b>Contents: Read and write</b>, then paste it here. Every signed-in user can use it through the app, so only add people you trust.</p>
      <div class="inline"><input id="tk" type="password" placeholder="github_pat_…" autocomplete="off"><button class="btn primary" data-act="saveToken">Save token</button>
      ${token ? `<button class="btn" data-act="testToken">Test</button><button class="btn" data-act="clearToken">Remove</button>` : ''}</div></div>
      <div class="panel"><h3>Storage limit</h3><p class="mute">${quotaGB} GB for everyone together. Now using ${fmt(total)}.</p><button class="btn" data-act="quota">Change limit</button></div>
      <div class="panel"><h3>Fix storage numbers</h3><p class="mute">Recount every person's files if the meter looks wrong.</p><button class="btn" data-act="recount">Recount</button></div>`;
  }
  main.innerHTML = html;
}
async function createUser(username, password, role) {
  const name = username.trim().toLowerCase();
  if (!NAME_RE.test(name)) throw new Error(NAME_MSG);
  if (password.length < 4) throw new Error('Use at least 4 characters for the password.');
  if (profiles[name]) throw new Error('That username is already taken.');
  await set(ref(db, `${ROOT}/profiles/${name}`), await makeProfile(name, password, role));
}
const adminActions = {
  clear() { selected.clear(); render(); },
  quota() { askQuota(); },
  more() { ashown += 150; render(); },
  addUser() {
    modal('Add user', `<input name="u" placeholder="Username" autocapitalize="none" spellcheck="false" required><input name="p" type="text" placeholder="Password (4+ characters)" autocomplete="off" required>
      <select name="r" class="sel full"><option value="user">Member</option><option value="admin">Admin</option></select>`, 'Add', async f => { await createUser(String(f.get('u')), String(f.get('p')), String(f.get('r'))); toast('User added'); });
  },
  role(el) {
    const uid = el.dataset.uid, p = profiles[uid]; if (!p) return;
    return dbWrite({ [`profiles/${uid}/role`]: p.role === 'admin' ? 'user' : 'admin' });
  },
  rmUser(el) {
    const uid = el.dataset.uid, p = profiles[uid]; if (!p) return;
    const fl = everyFile().filter(f => f.uid === uid);
    modal(`Remove ${esc(p.username)}?`, `<p class="hint">Their login will stop opening anything.</p>${fl.length ? `<label class="chkrow"><input type="checkbox" name="del"> Also delete their ${fl.length} file${fl.length === 1 ? '' : 's'} (${fmt(bytesOf(fl))}) for good</label>` : ''}`, 'Remove', async f => {
      if (f.get('del')) { await hardDelete(fl); await dbWrite({ [`u/${uid}`]: null, [`usage/${uid}`]: null }); }
      await dbWrite({ [`profiles/${uid}`]: null, [`shares/${uid}`]: null }); toast('User removed');
    });
  },
  async delOne(el) {
    const [uid, id] = el.dataset.key.split('/'), f = everyFile().find(x => x.uid === uid && x.id === id); if (!f) return;
    if (!confirm(`Delete "${f.name}" for good? This can't be undone.`)) return;
    await hardDelete([f]); toast('Deleted');
  },
  async delSel() {
    const keys = new Set(selected), l = everyFile().filter(f => keys.has(f.uid + '/' + f.id));
    if (!l.length || !confirm(`Delete ${l.length} file${l.length === 1 ? '' : 's'} (${fmt(bytesOf(l))}) for good? This can't be undone.`)) return;
    selected.clear(); await hardDelete(l); toast('Deleted'); render();
  },
  async saveToken() {
    const t = $('#tk').value.trim(); if (!t) return toast('Paste the token first.');
    try { await gh('', {}, t); } catch (e) { return toast(e.status === 404 || e.status === 401 ? "That token can't reach the repo. Check it has Contents: Read and write on it." : friendly(e)); }
    await dbWrite({ 'secret/ghToken': t }); toast('Token saved');
  },
  async testToken() { await gh('', {}, token); toast('The token works.'); },
  async clearToken() { if (confirm('Remove the token? Nobody can upload until a new one is added.')) { await dbWrite({ 'secret/ghToken': null }); toast('Token removed'); } },
  async recount() { syncAllUsage(true); toast('Recounted'); }
};

/* ---------- events ---------- */
function wire() {
  wireHeader();
  if (PHOTOS) { $('#uploadBtn').innerHTML = ic('up') + 'Upload'; $('#uploadBtn').onclick = () => popover($('#uploadBtn'), `<button class="mi" data-p="up">${ic('uploadfile')}Upload from this device</button><button class="mi" data-p="gh">${ic('open')}Import from GitHub</button>`, p => p === 'gh' ? askImport() : $('#file').click()); }
  if (PAGE === 'files') {
    $('#newBtn').innerHTML = ic('plus') + 'New';
    $('#newBtn').onclick = () => popover($('#newBtn'), `<button class="mi" data-p="folder">${ic('newfolder')}New folder</button><div class="hr"></div><button class="mi" data-p="file">${ic('uploadfile')}File upload</button><button class="mi" data-p="gh">${ic('open')}Import from GitHub</button>`, p => p === 'folder' ? askName('New folder', '', async name => { await makeFolder(name); }) : p === 'gh' ? askImport() : $('#file').click(), true);
  }
  $('#file').accept = PHOTOS ? 'image/*,video/*' : '';
  $('#file').onchange = e => { const l = [...e.target.files]; e.target.value = ''; uploadFiles(l); };
  $('#lbClose').innerHTML = ic('close'); $('#lbPrev').innerHTML = ic('left'); $('#lbNext').innerHTML = ic('right');
  $('#lbPlay').innerHTML = ic('play'); $('#lbPlay').onclick = toggleShow; if (!PHOTOS) $('#lbPlay').classList.add('hidden');
  $('#main').onclick = e => {
    if (ADMINPG) {
      const a = e.target.closest('[data-act]'); if (a) return run(() => adminActions[a.dataset.act]?.(a));
      const c = e.target.closest('[data-achk]'); if (c) { selected.has(c.dataset.achk) ? selected.delete(c.dataset.achk) : selected.add(c.dataset.achk); render(); } return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act; if (act) return run(actions[act]);
    const fo = e.target.closest('[data-folder]'); if (fo) return setView('folder:' + fo.dataset.folder);
    const chk = e.target.closest('[data-chk]'); if (chk) return (selected.has(chk.dataset.chk) ? selected.delete(chk.dataset.chk) : selected.add(chk.dataset.chk), render());
    const t = e.target.closest('[data-id]'); if (!t) return;
    if (selected.size) { selected.has(t.dataset.id) ? selected.delete(t.dataset.id) : selected.add(t.dataset.id); render(); } else openLb(t.dataset.id);
  };
  $('#main').onchange = e => { if (e.target.id === 'fOwner') { afilter.owner = e.target.value; ashown = 150; render(); } if (e.target.id === 'fKind') { afilter.kind = e.target.value; ashown = 150; render(); } };
  $('#lbClose').onclick = closeLb; $('#lbPrev').onclick = () => lbMove(-1); $('#lbNext').onclick = () => lbMove(1);
  $('#lbInfoBtn').onclick = () => $('#lbInfo').classList.toggle('hidden');
  $('#lbStar').onclick = () => run(() => { const f = cur(); return dbWrite({ [ip(f.id, 'fav')]: f.fav ? null : true }); });
  $('#lbMove').onclick = () => pickFolder([cur().id]);
  $('#lbSend').onclick = () => askShare([cur()]);
  $('#lbDl').onclick = () => run(() => download([cur()]));
  $('#lbShare').onclick = () => run(async () => { const u = fileUrl(cur().orig); try { await navigator.clipboard.writeText(u); toast('Link copied'); } catch { prompt('Copy this link:', u); } });
  $('#lbTrash').onclick = () => run(() => { const f = cur(); return dbWrite({ [ip(f.id, 'trashedAt')]: f.trashedAt ? null : Date.now() }); });
  addEventListener('keydown', e => {
    if ($('#lb').classList.contains('hidden') || dlg.open) return;
    if (e.key === 'Escape') closeLb(); else if (e.key === 'ArrowLeft') lbMove(-1); else if (e.key === 'ArrowRight') lbMove(1);
  });
  let tx; $('#stage').addEventListener('touchstart', e => tx = e.touches[0].clientX, { passive: true });
  $('#stage').addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 60) lbMove(dx < 0 ? 1 : -1); });
  if (!ADMINPG) {
    addEventListener('dragover', e => { e.preventDefault(); if (fbUser && e.dataTransfer?.types.includes('Files')) $('#drop').classList.remove('hidden'); });
    addEventListener('dragleave', e => { if (!e.relatedTarget) $('#drop').classList.add('hidden'); });
    addEventListener('drop', e => { e.preventDefault(); $('#drop').classList.add('hidden'); if (fbUser && e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files); });
  }
  addEventListener('beforeunload', e => { if (busy) e.preventDefault(); });
}

/* ---------- start ---------- */
wire();
if (!fb.databaseURL || !gh_.owner || !gh_.repo) $('#setup').classList.remove('hidden');
else { db = getDatabase(initializeApp(fb)); resume(); }
