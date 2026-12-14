// All Firebase logic: auth, users, friends, chat, presence.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, deleteUser, onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getDatabase, ref, get, set, push, update, remove, onValue, onDisconnect,
  query, orderByChild, startAt, endAt, limitToFirst, limitToLast,
  serverTimestamp, increment,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';

const res = await fetch('config.json', { cache: 'no-store' });
if (!res.ok) throw new Error('config.json was not found next to index.html.');
const CONFIG = await res.json();

const app = initializeApp(CONFIG.firebase);
export const auth = getAuth(app);
export const db = getDatabase(app);

export const chatIdFor = (a, b) => [a, b].sort().join('_');

/* ---------------- AUTH ---------------- */
const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const toEmail = (u) => `${u.trim().toLowerCase()}@privatechat.app`; // internal mapping, never shown

export function validateUsername(u) {
  return USERNAME_RE.test(u.trim()) ? '' : 'Username must be 3-20 characters: letters, numbers or underscore.';
}

export function authErrorMessage(e) {
  const map = {
    'auth/email-already-in-use': 'That username is already taken.',
    'auth/invalid-credential': 'Incorrect username or password.',
    'auth/user-not-found': 'Incorrect username or password.',
    'auth/wrong-password': 'Incorrect username or password.',
    'auth/too-many-requests': 'Too many attempts. Please try again later.',
    'auth/network-request-failed': 'Network error. Check your connection.',
    'auth/weak-password': 'Password must be at least 6 characters.',
    'auth/operation-not-allowed': 'Email/Password sign-in is not enabled in the Firebase console.',
  };
  return map[e?.code] || e?.message || 'Something went wrong. Please try again.';
}

export async function registerUser(username, password) {
  const name = username.trim();
  const lower = name.toLowerCase();
  // 1) Firebase Auth refuses a second account with the same mapped email (atomic uniqueness)
  const cred = await createUserWithEmailAndPassword(auth, toEmail(name), password);
  const uid = cred.user.uid;
  // 2) claim the username (rules only allow it while the key is free)
  try {
    await set(ref(db, `usernames/${lower}`), uid);
  } catch {
    await deleteUser(cred.user);
    throw new Error('That username is already taken.');
  }
  // 3) public profile
  try {
    await set(ref(db, `users/${uid}`), {
      username: name, usernameLowercase: lower,
      bio: 'Hey there! I am using PrivateChat.', photoURL: '', createdAt: serverTimestamp(),
    });
  } catch {
    await remove(ref(db, `usernames/${lower}`)).catch(() => {});
    await deleteUser(cred.user);
    throw new Error('Could not create your profile. Please try again.');
  }
  return cred.user;
}

export const loginUser = (u, p) => signInWithEmailAndPassword(auth, toEmail(u), p);
export const logoutUser = () => signOut(auth);
export const watchAuth = (cb) => onAuthStateChanged(auth, cb);

/* ---------------- USERS ---------------- */
export const subscribeUser = (uid, cb) =>
  onValue(ref(db, `users/${uid}`), (s) => cb(s.exists() ? { uid, ...s.val() } : null));

export async function searchUsers(term) {
  const q = query(ref(db, 'users'), orderByChild('usernameLowercase'),
    startAt(term), endAt(term + '\uf8ff'), limitToFirst(10));
  const snap = await get(q);
  const out = [];
  snap.forEach((c) => { out.push({ uid: c.key, ...c.val() }); });
  return out;
}

export const updateBio = (uid, bio) => update(ref(db, `users/${uid}`), { bio: bio.trim().slice(0, 160) });

/* ---------------- PRESENCE ---------------- */
let stopConn = null;
function stopConnListener() { if (stopConn) { stopConn(); stopConn = null; } }

export function startPresence(uid) {
  stopConnListener();
  const mine = ref(db, `presence/${uid}`);
  stopConn = onValue(ref(db, '.info/connected'), (snap) => {
    if (snap.val() === false) return;
    onDisconnect(mine).set({ online: false, lastSeen: serverTimestamp() })
      .then(() => set(mine, { online: true, lastSeen: serverTimestamp() }));
  });
  return stopConnListener;
}

export async function goOffline(uid) { // call BEFORE signing out
  stopConnListener();
  const mine = ref(db, `presence/${uid}`);
  await onDisconnect(mine).cancel().catch(() => {});
  await set(mine, { online: false, lastSeen: serverTimestamp() }).catch(() => {});
}

export const subscribePresence = (uid, cb) => onValue(ref(db, `presence/${uid}`), (s) => cb(s.val()));

/* ---------------- FRIENDS ---------------- */
export async function sendRequest(me, target) {
  if (me === target) throw new Error("You can't add yourself.");
  const [f, o, i] = await Promise.all([
    get(ref(db, `friends/${me}/${target}`)),
    get(ref(db, `sentRequests/${me}/${target}`)),
    get(ref(db, `friendRequests/${me}/${target}`)),
  ]);
  if (f.exists()) throw new Error('You are already friends.');
  if (o.exists()) throw new Error('Request already sent.');
  if (i.exists()) throw new Error('This user already sent you a request. Accept it in Contacts.');
  await update(ref(db), {
    [`friendRequests/${target}/${me}`]: { senderUid: me, status: 'pending', createdAt: serverTimestamp() },
    [`sentRequests/${me}/${target}`]: true,
  });
}
export const cancelRequest = (me, target) => update(ref(db), {
  [`friendRequests/${target}/${me}`]: null, [`sentRequests/${me}/${target}`]: null });
export const acceptRequest = (me, sender) => update(ref(db), {
  [`friends/${me}/${sender}`]: true, [`friends/${sender}/${me}`]: true,
  [`friendRequests/${me}/${sender}`]: null, [`sentRequests/${sender}/${me}`]: null });
export const rejectRequest = (me, sender) => update(ref(db), {
  [`friendRequests/${me}/${sender}`]: null, [`sentRequests/${sender}/${me}`]: null });

const sub = (path, cb) => onValue(ref(db, path), (s) => cb(s.val() || {}));
export const subscribeFriends = (me, cb) => sub(`friends/${me}`, cb);
export const subscribeIncoming = (me, cb) => sub(`friendRequests/${me}`, cb);
export const subscribeOutgoing = (me, cb) => sub(`sentRequests/${me}`, cb);

/* ---------------- CHAT ---------------- */
export async function sendMessage(me, other, text) {
  const t = text.trim();
  if (!t) return;
  if (t.length > 2000) throw new Error('Message too long (max 2000 characters).');
  const cid = chatIdFor(me, other);
  const key = push(ref(db, `chats/${cid}/messages`)).key;
  await update(ref(db), {
    [`chats/${cid}/messages/${key}`]: { senderUid: me, text: t, timestamp: serverTimestamp(), delivered: false, read: false },
    [`userChats/${me}/${other}/lastText`]: t,
    [`userChats/${me}/${other}/lastTimestamp`]: serverTimestamp(),
    [`userChats/${me}/${other}/total`]: increment(1),
    [`userChats/${other}/${me}/lastText`]: t,
    [`userChats/${other}/${me}/lastTimestamp`]: serverTimestamp(),
    [`userChats/${other}/${me}/total`]: increment(1),
    [`userChats/${other}/${me}/unread`]: increment(1),
  });
}

export function subscribeMessages(me, other, limit, cb) {
  const q = query(ref(db, `chats/${chatIdFor(me, other)}/messages`), limitToLast(limit));
  return onValue(q, (snap) => {
    const list = [];
    snap.forEach((c) => { list.push({ id: c.key, ...c.val() }); });
    cb(list);
  });
}

export async function markRead(me, other, messages) {
  const cid = chatIdFor(me, other);
  const upd = { [`userChats/${me}/${other}/unread`]: 0 };
  messages.forEach((m) => {
    if (m.senderUid !== me && !m.read) {
      upd[`chats/${cid}/messages/${m.id}/read`] = true;
      upd[`chats/${cid}/messages/${m.id}/delivered`] = true;
    }
  });
  await update(ref(db), upd);
}

export async function markDelivered(me, other, count) {
  const cid = chatIdFor(me, other);
  const snap = await get(query(ref(db, `chats/${cid}/messages`), limitToLast(Math.min(count, 50))));
  const upd = {};
  snap.forEach((c) => {
    const m = c.val();
    if (m.senderUid !== me && !m.delivered) upd[`chats/${cid}/messages/${c.key}/delivered`] = true;
  });
  if (Object.keys(upd).length) await update(ref(db), upd);
}

export function setTyping(me, other, on) {
  const r = ref(db, `typing/${chatIdFor(me, other)}/${me}`);
  if (on) { onDisconnect(r).remove(); return set(r, true).catch(() => {}); }
  return remove(r).catch(() => {});
}
export const subscribeTyping = (me, other, cb) =>
  onValue(ref(db, `typing/${chatIdFor(me, other)}/${other}`), (s) => cb(!!s.val()));
export const subscribeConversations = (me, cb) =>
  onValue(ref(db, `userChats/${me}`), (s) => cb(s.val() || {}));
