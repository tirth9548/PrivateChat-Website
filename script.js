// PrivateChat UI (plain JavaScript). Firebase logic lives in firebase.js.
const appEl = document.getElementById('app');
let fb;
try {
  fb = await import('./firebase.js');
} catch (e) {
  console.error(e);
  appEl.innerHTML = `<div class="auth-page"><div class="auth-card"><h1>Setup problem</h1>
    <p class="auth-sub">Firebase could not start. Open the site with <b>python app.py</b> (http://localhost:5000) and check config.json.</p>
    <div class="form-error">${String(e.message || e).replace(/</g, '&lt;')}</div></div></div>`;
  throw e;
}

/* ---------- helpers ---------- */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  'message-circle': '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  'check-check': '<path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  'panel-right': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>',
  'user-plus': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
};
const icon = (n, s = 20, cls = '') =>
  `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

const COLORS = ['#3b9bb5', '#6c74e0', '#d88455', '#4fae7b', '#c9628f', '#b0922a', '#8a7be0'];
function avatar(name = '?', size = 40, online = false, dot = false) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const d = Math.max(10, size * 0.26);
  return `<div class="avatar" style="width:${size}px;height:${size}px;font-size:${size * 0.42}px;background:${COLORS[h % COLORS.length]}">${esc(name[0]?.toUpperCase() || '?')}${dot ? `<span class="dot ${online ? 'on' : ''}" style="width:${d}px;height:${d}px"></span>` : ''}</div>`;
}

const fmtTime = (ts) => (ts ? new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
const fmtDate = (ts) => (ts ? new Date(ts).toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' }) : '');
function dayLabel(ts) {
  const d = new Date(ts), t = new Date(), y = new Date();
  y.setDate(t.getDate() - 1);
  return d.toDateString() === t.toDateString() ? 'Today' : d.toDateString() === y.toDateString() ? 'Yesterday' : fmtDate(ts);
}
const listTime = (ts) => (!ts ? '' : new Date(ts).toDateString() === new Date().toDateString() ? fmtTime(ts) : new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' }));
const statusText = (p) => (p?.online ? 'Online' : p?.lastSeen ? `Last seen ${listTime(p.lastSeen)}` : 'Offline');

function toast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}
async function run(fn, ok) {
  try { await fn(); if (ok) toast(ok); } catch (e) { toast(e.message || 'Something went wrong.', 'error'); }
}

function modal(title, body, actions) {
  $('#modalRoot').innerHTML = `<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${esc(title)}</h3>${body}<div class="modal-actions">${actions}</div></div></div>`;
}
const closeModal = () => { $('#modalRoot').innerHTML = ''; };

/* ---------- AUTH SCREENS ---------- */
let registering = false;

function showAuth(mode = 'login') {
  const reg = mode === 'register';
  appEl.innerHTML = `<div class="auth-page"><form class="auth-card" id="authForm" novalidate>
    <div class="auth-logo">${icon('message-circle', 26)}</div>
    <h1>${reg ? 'Create your account' : 'Welcome back'}</h1>
    <p class="auth-sub">${reg ? 'Pick a unique username to start chatting.' : 'Log in to continue to PrivateChat.'}</p>
    <div class="form-error" id="authError" role="alert" hidden></div>
    <label>Username<input id="fUser" autocomplete="username" maxlength="20" autofocus /></label>
    <label>Password<input id="fPass" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" /></label>
    ${reg ? '<label>Confirm password<input id="fConf" type="password" autocomplete="new-password" /></label>' : ''}
    <button class="btn-primary" id="authBtn">${reg ? 'Create account' : 'Log in'}</button>
    <p class="auth-switch">${reg ? 'Already registered?' : 'New here?'} <button type="button" id="switchMode">${reg ? 'Log in' : 'Create an account'}</button></p>
  </form></div>`;
  $('#switchMode').onclick = () => showAuth(reg ? 'login' : 'register');

  const showErr = (m) => { const e = $('#authError'); e.textContent = m; e.hidden = !m; };
  $('#authForm').onsubmit = async (ev) => {
    ev.preventDefault();
    showErr('');
    const u = $('#fUser').value, p = $('#fPass').value;
    if (reg) {
      const nameErr = fb.validateUsername(u);
      if (nameErr) return showErr(nameErr);
      if (p.length < 6) return showErr('Password must be at least 6 characters.');
      if (p !== $('#fConf').value) return showErr('Passwords do not match.');
    } else if (!u.trim() || !p) return showErr('Enter your username and password.');

    const btn = $('#authBtn');
    btn.disabled = true;
    btn.textContent = reg ? 'Creating account…' : 'Logging in…';
    try {
      if (reg) {
        registering = true; // wait until the profile exists before opening the dashboard
        const user = await fb.registerUser(u, p);
        registering = false;
        startDash(user);
      } else {
        await fb.loginUser(u, p); // watchAuth opens the dashboard
      }
    } catch (e) {
      registering = false;
      showErr(fb.authErrorMessage(e));
      btn.disabled = false;
      btn.textContent = reg ? 'Create account' : 'Log in';
    }
  };
}

/* ---------- DASHBOARD STATE ---------- */
let S = null;
let unsubs = [], profSubs = {}, presSubs = {}, msgUnsub = null, typUnsub = null;
let typingOn = false, typingTimer = null, searchTimer = null;

function startDash(user) {
  if (S?.uid === user.uid) return;
  stopDash();
  S = {
    uid: user.uid, me: null, view: 'chats', friends: {}, incoming: {}, outgoing: {}, convs: {}, loaded: false,
    profiles: {}, presence: {}, active: null, details: innerWidth > 1100, query: '', results: [], searching: false,
    msgs: [], limit: 30, loadingMsgs: true, loadingOlder: false, typing: false, lastMsgId: null, delivered: {},
  };
  appEl.innerHTML = `<div class="dashboard" id="dash">
    <nav class="rail" id="rail" aria-label="Main navigation"></nav>
    <section class="conv-panel" id="convPanel"></section>
    <main class="chat-panel" id="chatPanel"></main>
    <aside class="details" id="details" hidden></aside></div>`;
  renderRail();
  renderConvShell();
  renderEmptyChat();

  unsubs = [
    fb.subscribeUser(S.uid, (p) => { S.me = p; renderConvHead(); renderRail(); updateLists(); }),
    fb.startPresence(S.uid),
    fb.subscribeFriends(S.uid, (f) => { S.friends = f; syncSubs(); updateLists(); checkDelivered(); }),
    fb.subscribeIncoming(S.uid, (r) => { S.incoming = r; syncSubs(); updateLists(); }),
    fb.subscribeOutgoing(S.uid, (r) => { S.outgoing = r; syncSubs(); updateLists(); }),
    fb.subscribeConversations(S.uid, (c) => {
      S.convs = c; S.loaded = true;
      updateLists(); renderDetails(); checkDelivered(); maybeMarkRead();
    }),
  ];
}

function stopDash() {
  unsubs.forEach((u) => u && u());
  Object.values(profSubs).forEach((u) => u());
  Object.values(presSubs).forEach((u) => u());
  unsubs = []; profSubs = {}; presSubs = {};
  closeChatSubs();
  clearTimeout(searchTimer);
  S = null;
  closeModal();
}

function syncSubs() {
  const ids = new Set([...Object.keys(S.friends), ...Object.keys(S.incoming), ...Object.keys(S.outgoing)]);
  ids.forEach((id) => {
    if (!profSubs[id]) profSubs[id] = fb.subscribeUser(id, (p) => { if (!S) return; S.profiles[id] = p; afterPeople(id); });
  });
  Object.keys(S.friends).forEach((id) => {
    if (!presSubs[id]) presSubs[id] = fb.subscribePresence(id, (p) => { if (!S) return; S.presence[id] = p || {}; afterPeople(id); });
  });
}
function afterPeople(id) {
  updateLists();
  if (S.active === id) { renderChatHead(); renderDetails(); }
}

// Messages that arrived while a chat is closed become "delivered" for the sender.
function checkDelivered() {
  if (!S) return;
  Object.entries(S.convs).forEach(([o, v]) => {
    if (!(v.unread > 0) || !S.friends[o] || o === S.active) return;
    const k = `${v.lastTimestamp}-${v.unread}`;
    if (S.delivered[o] === k) return;
    S.delivered[o] = k;
    fb.markDelivered(S.uid, o, v.unread).catch(() => {});
  });
}

function items() {
  return Object.keys(S.friends)
    .filter((id) => S.profiles[id])
    .map((id) => ({ uid: id, profile: S.profiles[id], conv: S.convs[id] || {}, presence: S.presence[id] }))
    .sort((a, b) => (b.conv.lastTimestamp || 0) - (a.conv.lastTimestamp || 0));
}

/* ---------- RENDER: rail ---------- */
function renderRail() {
  if (!S) return;
  const n = Object.keys(S.incoming).length;
  const nav = (view, ic, label, badge = 0) =>
    `<button class="rail-btn ${S.view === view ? 'active' : ''}" data-act="nav" data-view="${view}" aria-label="${label}" title="${label}">${icon(ic, 22)}${badge > 0 ? `<span class="badge">${badge}</span>` : ''}</button>`;
  $('#rail').innerHTML = `<div class="logo" title="PrivateChat">${icon('lock')}</div>
    ${nav('chats', 'message-circle', 'Chats')}${nav('contacts', 'users', 'Contacts', n)}
    <button class="rail-btn" data-act="settings" aria-label="Settings" title="Settings">${icon('settings', 22)}</button>
    <div class="rail-spacer"></div>
    <div class="rail-avatar">${avatar(S.me?.username || '?', 38)}</div>
    <button class="rail-btn" data-act="logout" aria-label="Log out" title="Log out">${icon('log-out', 22)}</button>`;
}

/* ---------- RENDER: conversation column ---------- */
function renderConvShell() {
  const p = $('#convPanel');
  if (S.view === 'chats') {
    p.innerHTML = `<header class="panel-head" id="convHead"></header>
      <div class="search">${icon('search', 17)}<input id="searchInput" placeholder="Search or start new chat..." aria-label="Search" autocomplete="off" /></div>
      <div class="conv-scroll" id="convList"></div>`;
    const input = $('#searchInput');
    input.value = S.query;
    input.oninput = onSearchInput;
    renderConvHead();
    renderConvList();
  } else {
    renderContacts();
  }
}

function onSearchInput(e) {
  S.query = e.target.value;
  const term = S.query.trim().toLowerCase();
  clearTimeout(searchTimer);
  if (term.length < 2) { S.results = []; S.searching = false; renderConvList(); return; }
  S.searching = true;
  renderConvList();
  searchTimer = setTimeout(async () => {
    let r = [];
    try { r = await fb.searchUsers(term); } catch { /* ignore */ }
    if (!S || S.query.trim().toLowerCase() !== term) return;
    S.results = r.filter((x) => x.uid !== S.uid);
    S.searching = false;
    renderConvList();
  }, 300);
}

function renderConvHead() {
  const el = $('#convHead');
  if (!el || !S) return;
  el.innerHTML = `${avatar(S.me?.username || '?', 44, true, true)}
    <div class="panel-head-text"><strong>${esc(S.me?.username || '…')}</strong><span>My account</span></div>
    <button class="icon-btn" data-act="settings" aria-label="Settings">${icon('settings', 19)}</button>`;
}

function personAction(u) {
  if (S.friends[u.uid]) return `<button class="chip" data-act="open" data-uid="${u.uid}">${icon('message-circle', 14)} Message</button>`;
  if (S.outgoing[u.uid]) return `<span class="chip muted">${icon('check', 14)} Sent</span>`;
  if (S.incoming[u.uid]) return '<span class="chip muted">Requested you</span>';
  return `<button class="chip primary" data-act="add" data-uid="${u.uid}">${icon('user-plus', 14)} Add</button>`;
}

function renderConvList() {
  const el = $('#convList');
  if (!el || !S) return;
  const top = el.scrollTop;
  const its = items();
  const term = S.query.trim().toLowerCase();
  let h = '';
  if (term.length >= 2) {
    h += '<h4 class="section-title">People</h4>';
    if (S.searching) h += '<p class="empty-small">Searching…</p>';
    else if (!S.results.length) h += `<p class="empty-small">No users found for “${esc(S.query.trim())}”.</p>`;
    else h += S.results.map((u) => `<div class="person-row">${avatar(u.username, 40)}<span class="person-name">${esc(u.username)}</span>${personAction(u)}</div>`).join('');
  } else {
    const on = its.filter((i) => i.presence?.online);
    h += `<section class="online"><h4>Online now</h4>${on.length
      ? `<div class="online-row">${on.map((i) => `<button class="online-item" data-act="open" data-uid="${i.uid}" title="${esc(i.profile.username)}">${avatar(i.profile.username, 46, true, true)}<span>${esc(i.profile.username)}</span></button>`).join('')}</div>`
      : '<p class="empty-small">No friends are online right now.</p>'}</section>`;
  }
  h += '<h4 class="section-title">Messages</h4>';
  if (!S.loaded || !S.me) {
    h += '<div class="center-pad"><div class="spinner small"></div></div>';
  } else {
    const f = its.filter((i) => i.profile.username.toLowerCase().includes(term));
    if (!f.length) {
      h += `<div class="empty-state">${icon('message-circle', 34)}<p>${its.length ? 'No conversations match your search.' : 'No conversations yet. Search for a username above to add your first friend.'}</p></div>`;
    } else {
      h += f.map((i) => `<button class="conv-item ${i.uid === S.active ? 'active' : ''}" data-act="open" data-uid="${i.uid}">
        ${avatar(i.profile.username, 48, !!i.presence?.online, true)}
        <div class="conv-body">
          <div class="conv-top"><span class="conv-name">${esc(i.profile.username)}</span><span class="conv-time">${listTime(i.conv.lastTimestamp)}</span></div>
          <div class="conv-bottom"><span class="conv-last">${esc(i.conv.lastText || 'No messages yet')}</span>${i.conv.unread > 0 ? `<span class="unread">${i.conv.unread}</span>` : ''}</div>
        </div></button>`).join('');
    }
  }
  el.innerHTML = h;
  el.scrollTop = top;
}

function renderContacts() {
  const inIds = Object.keys(S.incoming), outIds = Object.keys(S.outgoing), its = items();
  const name = (id) => S.profiles[id]?.username || '…';
  let h = `<header class="panel-head"><div class="panel-head-text"><strong>Contacts</strong><span>Requests and friends</span></div></header><div class="conv-scroll">`;
  h += `<h4 class="section-title">${icon('user-plus', 14)} Friend requests (${inIds.length})</h4>`;
  h += inIds.length ? inIds.map((id) => `<div class="person-row">${avatar(name(id), 40)}<span class="person-name">${esc(name(id))}</span>
      <button class="icon-btn accept" data-act="accept" data-uid="${id}" aria-label="Accept ${esc(name(id))}">${icon('check', 18)}</button>
      <button class="icon-btn reject" data-act="reject" data-uid="${id}" aria-label="Reject ${esc(name(id))}">${icon('x', 18)}</button></div>`).join('')
    : '<p class="empty-small">No pending requests.</p>';
  h += `<h4 class="section-title">${icon('clock', 14)} Sent requests (${outIds.length})</h4>`;
  h += outIds.length ? outIds.map((id) => `<div class="person-row">${avatar(name(id), 40)}<span class="person-name">${esc(name(id))}</span>
      <button class="chip" data-act="cancel" data-uid="${id}">Cancel</button></div>`).join('')
    : '<p class="empty-small">You have no pending sent requests.</p>';
  h += `<h4 class="section-title">${icon('users', 14)} Friends (${its.length})</h4>`;
  h += its.length ? its.map((i) => `<button class="person-row clickable" data-act="open" data-uid="${i.uid}">${avatar(i.profile.username, 40, !!i.presence?.online, true)}<span class="person-name">${esc(i.profile.username)}</span></button>`).join('')
    : '<p class="empty-small">No friends yet. Use the search in Chats to find people.</p>';
  $('#convPanel').innerHTML = h + '</div>';
}

function updateLists() {
  if (!S) return;
  if (S.view === 'chats') renderConvList(); else renderContacts();
  renderRail();
}

/* ---------- RENDER: chat ---------- */
function renderEmptyChat() {
  $('#chatPanel').innerHTML = `<div class="empty-chat">${icon('message-circle', 52)}<h2>Your messages</h2><p>Select a conversation, or find a friend to start chatting.</p></div>`;
}

function openChat(id) {
  if (!S.profiles[id]) return;
  const viewChanged = S.view !== 'chats';
  S.view = 'chats';
  if (S.active === id) { if (viewChanged) { renderConvShell(); renderRail(); } return; }
  closeChatSubs();
  Object.assign(S, { active: id, msgs: [], limit: 30, loadingMsgs: true, typing: false, lastMsgId: null, loadingOlder: false });
  $('#dash').classList.add('chat-open');
  buildChatShell();
  renderChatHead();
  renderMsgs();
  renderDetails();
  subscribeMsgs();
  typUnsub = fb.subscribeTyping(S.uid, id, (t) => { if (S?.active !== id) return; S.typing = t; renderChatHead(); renderMsgs(); });
  if (viewChanged) renderConvShell(); else renderConvList();
  renderRail();
}

function closeChat() {
  closeChatSubs();
  S.active = null;
  $('#dash').classList.remove('chat-open');
  renderEmptyChat();
  renderDetails();
  updateLists();
}

function closeChatSubs() {
  stopTyping();
  if (msgUnsub) { msgUnsub(); msgUnsub = null; }
  if (typUnsub) { typUnsub(); typUnsub = null; }
}

function subscribeMsgs() {
  if (msgUnsub) msgUnsub();
  const id = S.active;
  msgUnsub = fb.subscribeMessages(S.uid, id, S.limit, (list) => {
    if (S?.active !== id) return;
    S.msgs = list; S.loadingMsgs = false;
    renderMsgs();
    maybeMarkRead();
  });
}

function buildChatShell() {
  $('#chatPanel').innerHTML = `<div class="chat-head" id="chatHead"></div><div class="messages" id="msgs" aria-live="polite"></div>
    <div class="composer"><textarea id="msgInput" rows="1" placeholder="Message..." maxlength="2000" aria-label="Message"></textarea>
    <button class="send-btn" id="sendBtn" disabled aria-label="Send message">${icon('send', 19)}</button></div>`;
  const ta = $('#msgInput');
  ta.oninput = () => {
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 140) + 'px';
    $('#sendBtn').disabled = !ta.value.trim();
    if (!typingOn) { typingOn = true; fb.setTyping(S.uid, S.active, true); }
    clearTimeout(typingTimer);
    typingTimer = setTimeout(stopTyping, 2000);
  };
  ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendNow(); } };
  $('#sendBtn').onclick = sendNow;
  if (innerWidth > 768) ta.focus();
}

function stopTyping() {
  clearTimeout(typingTimer);
  if (typingOn && S?.active) fb.setTyping(S.uid, S.active, false);
  typingOn = false;
}

async function sendNow() {
  const ta = $('#msgInput');
  const text = ta.value.trim();
  if (!text || !S?.active) return;
  const { uid, active } = S;
  ta.value = ''; ta.style.height = 'auto';
  $('#sendBtn').disabled = true;
  stopTyping();
  try { await fb.sendMessage(uid, active, text); } catch (e) { toast(e.message || 'Message failed to send.', 'error'); }
  ta.focus();
}

function renderChatHead() {
  const el = $('#chatHead');
  const p = S?.active && S.profiles[S.active];
  if (!el || !p) return;
  const pr = S.presence[S.active];
  el.innerHTML = `<button class="icon-btn back-btn" data-act="back" aria-label="Back to conversations">${icon('arrow-left')}</button>
    ${avatar(p.username, 44, !!pr?.online, true)}
    <div class="chat-head-text"><strong>${esc(p.username)}</strong>${S.typing ? '<span class="typing-text">typing…</span>' : `<span class="status ${pr?.online ? 'on' : ''}">${statusText(pr)}</span>`}</div>
    <button class="icon-btn" data-act="toggleDetails" aria-label="Toggle contact details">${icon('panel-right')}</button>`;
}

const tick = (m) => (m.read ? icon('check-check', 15, 'tick read') : m.delivered ? icon('check-check', 15, 'tick') : icon('check', 15, 'tick'));

function renderMsgs() {
  const box = $('#msgs');
  if (!box || !S?.active) return;
  const prevTop = box.scrollTop, prevH = box.scrollHeight;
  const near = prevH - prevTop - box.clientHeight < 120;
  let h = '';
  if (S.loadingMsgs) {
    h = '<div class="center-pad"><div class="spinner"></div></div>';
  } else {
    if (S.msgs.length >= S.limit) h += '<button class="load-more" data-act="loadMore">Load older messages</button>';
    if (!S.msgs.length) h += `<div class="empty-state"><p>No messages yet. Say hi to ${esc(S.profiles[S.active]?.username)}!</p></div>`;
    let prev = '';
    for (const m of S.msgs) {
      const day = new Date(m.timestamp).toDateString();
      if (day !== prev) { h += `<div class="date-sep"><span>${dayLabel(m.timestamp)}</span></div>`; prev = day; }
      const mine = m.senderUid === S.uid;
      h += `<div class="msg ${mine ? 'out' : 'in'}"><div class="bubble"><p>${esc(m.text)}</p><span class="meta">${fmtTime(m.timestamp)}${mine ? tick(m) : ''}</span></div></div>`;
    }
    if (S.typing) h += '<div class="msg in"><div class="bubble typing-bubble"><i></i><i></i><i></i></div></div>';
  }
  box.innerHTML = h;
  const last = S.msgs[S.msgs.length - 1]?.id;
  if (last !== S.lastMsgId) {
    box.scrollTo({ top: box.scrollHeight, behavior: S.lastMsgId ? 'smooth' : 'auto' });
    S.lastMsgId = last;
  } else if (S.loadingOlder) {
    box.scrollTop = prevTop + (box.scrollHeight - prevH);
    S.loadingOlder = false;
  } else {
    box.scrollTop = near ? box.scrollHeight : prevTop;
  }
}

// Messages count as read while the chat is open and the tab is visible.
function maybeMarkRead() {
  if (!S?.active || document.hidden) return;
  const need = S.convs[S.active]?.unread > 0 || S.msgs.some((m) => m.senderUid !== S.uid && !m.read);
  if (need) fb.markRead(S.uid, S.active, S.msgs).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (S) maybeMarkRead(); });

function renderDetails() {
  const el = $('#details');
  if (!el) return;
  const p = S?.active && S.profiles[S.active];
  if (!p || !S.details) { el.hidden = true; el.innerHTML = ''; return; }
  const pr = S.presence[S.active];
  el.hidden = false;
  el.innerHTML = `<header class="details-head"><h3>Contact detail</h3><button class="icon-btn" data-act="closeDetails" aria-label="Close contact details">${icon('x')}</button></header>
    <div class="details-hero">${avatar(p.username, 104, !!pr?.online, true)}<strong>${esc(p.username)}</strong><span class="status ${pr?.online ? 'on' : ''}">${statusText(pr)}</span></div>
    <dl class="details-list">
      <div><dt>Username</dt><dd>@${esc(p.username)}</dd></div>
      <div><dt>Joined</dt><dd>${fmtDate(p.createdAt)}</dd></div>
      <div><dt>Bio</dt><dd>${esc(p.bio || 'No bio yet.')}</dd></div>
      <div><dt>Messages exchanged</dt><dd>${S.convs[S.active]?.total || 0}</dd></div>
    </dl>`;
}

/* ---------- ACTIONS (event delegation) ---------- */
const actions = {
  nav: (d) => { S.view = d.view; renderRail(); renderConvShell(); },
  open: (d) => openChat(d.uid),
  back: () => closeChat(),
  toggleDetails: () => { S.details = !S.details; renderDetails(); },
  closeDetails: () => { S.details = false; renderDetails(); },
  loadMore: () => { S.limit += 30; S.loadingOlder = true; subscribeMsgs(); },
  add: (d) => run(() => fb.sendRequest(S.uid, d.uid), 'Friend request sent'),
  accept: (d) => run(() => fb.acceptRequest(S.uid, d.uid), 'Friend added'),
  reject: (d) => run(() => fb.rejectRequest(S.uid, d.uid), 'Request rejected'),
  cancel: (d) => run(() => fb.cancelRequest(S.uid, d.uid), 'Request cancelled'),
  modalClose: closeModal,
  logout: () => modal('Log out?', '<p class="modal-text">You will need your username and password to log back in. Your messages stay saved.</p>',
    '<button class="btn-ghost" data-act="modalClose">Cancel</button><button class="btn-primary" data-act="confirmLogout" autofocus>Log out</button>'),
  confirmLogout: async () => { const uid = S.uid; closeModal(); await fb.goOffline(uid); await fb.logoutUser(); },
  settings: () => {
    modal('Settings', `<label class="modal-label">Your bio<textarea id="bioInput" maxlength="160" rows="3">${esc(S.me?.bio || '')}</textarea></label>`,
      '<button class="btn-ghost" data-act="modalClose">Cancel</button><button class="btn-primary" data-act="saveBio">Save changes</button>');
    $('#bioInput').focus();
  },
  saveBio: async () => { const v = $('#bioInput').value; closeModal(); await run(() => fb.updateBio(S.uid, v), 'Bio updated'); },
};

document.addEventListener('click', (e) => {
  if (e.target.classList?.contains('modal-backdrop')) return closeModal();
  const b = e.target.closest('[data-act]');
  if (b && S && actions[b.dataset.act]) actions[b.dataset.act](b.dataset);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

/* ---------- START ---------- */
fb.watchAuth((user) => {
  if (registering) return; // registration finishes the profile first, then opens the dashboard itself
  if (user) startDash(user);
  else { stopDash(); showAuth('login'); }
});
