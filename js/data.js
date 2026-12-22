// 기록 가져오기: 구글 로그인 → Firestore에서 읽기 → 브라우저에 저장
//
// 아래 설정값은 비밀이 아니에요. 게임 안에도 그대로 들어 있는 "주소" 같은 값이에요.
// 기록을 지키는 건 Firestore 규칙이에요. 주인 계정으로 로그인해야만 읽기가 허락돼요.
import { clean, cleanStall, dayString } from './stats.js';

const CONFIG = {
  apiKey: 'AIzaSyCL-rmA5TNgBJXbXhBYFhfyZJyUbN4Ghgc',
  authDomain: 'domino-mate.firebaseapp.com',
  projectId: 'domino-mate',
};
const PAGE = 1000;        // 한 번에 받는 기록 수
const LIVE_HOURS = 3;     // 켜 둔 동안 자동으로 볼 때는 최근 3시간 안에 시작한 판만 확인 (무료 읽기 횟수 아끼기)
const RECENT_DAYS = 14;   // 하루에 한 번은 최근 14일 치를 다시 받음 (인터넷이 끊겼다가 늦게 온 기록까지)
const AGAIN_DAYS = 1;     // 같은 날 또 열면 어제와 오늘 것만
const DEEP = 'domino-mate-deep-day';

let fb, app, auth;
let session = 0;   // 로그아웃하면 바뀜. 받던 중에 로그아웃했으면 그 기록은 저장하지 않음

// Firebase 도구는 커서, 필요할 때 처음 한 번만 불러와요
async function firebase() {
  if (!fb) {
    fb = await import('../vendor/firebase-13.5.1.js');
    app = fb.initializeApp(CONFIG);
    auth = fb.getAuth(app);
  }
  return fb;
}

// 전에 로그인한 적이 있으면 그 계정을, 없으면 null 을 돌려줌
export async function currentUser() {
  await firebase();
  return new Promise(done => { const stop = fb.onAuthStateChanged(auth, u => { stop(); done(u); }); });
}
export async function signIn() {
  await firebase();
  return (await fb.signInWithPopup(auth, new fb.GoogleAuthProvider())).user;
}
export async function signOut() {
  session++;
  await firebase();
  await fb.signOut(auth);
  await store('readwrite', s => s.clear());
  try { localStorage.removeItem(DEEP); } catch { /* 저장이 막힌 브라우저 */ }
}

// 기록 받기. full 이 참이면 처음부터 전부 다시, live 가 참이면 방금 들어온 것만 확인해요.
export async function loadRows({ full = false, live = false, onProgress = () => {} } = {}) {
  const mine = session, today = dayString(Date.now());
  await firebase();
  const old = full ? [] : (await store('readonly', s => s.getAll())) || [];
  // 판 시작 시각(t)은 "2026-12-22 23:26:50+09:00" 같은 글자라서 글자 순서 = 시간 순서예요.
  // 옛 기록은 t가 숫자라 이 조건에 자동으로 안 걸려요.
  const from = live ? kstString(Date.now() - LIVE_HOURS * 3600000) : old.length ? dayString(Date.now() - (deepDay() === today ? AGAIN_DAYS : RECENT_DAYS) * 86400000) : '2026';
  const events = fb.collection(fb.getFirestore(app), 'events');
  const fresh = [];
  let after = null;
  for (;;) {
    const parts = [fb.where('t', '>=', from), fb.orderBy('t'), fb.limit(PAGE)];
    if (after) parts.splice(2, 0, fb.startAfter(after));
    const snap = await fb.getDocs(fb.query(events, ...parts));
    snap.forEach(d => fresh.push({ id: d.id, data: d.data() }));
    onProgress(fresh.length);
    if (snap.docs.length < PAGE) break;
    after = snap.docs[snap.docs.length - 1];
  }
  if (mine !== session) throw Object.assign(new Error('로그아웃함'), { code: 'signed-out' });
  if (full) await store('readwrite', s => s.clear());
  await store('readwrite', s => { for (const x of fresh) s.put(x); });
  if (!live) { try { localStorage.setItem(DEEP, today); } catch { /* 저장이 막힌 브라우저 */ } }
  if (live) return { ...tidy(fresh), reads: fresh.length };   // 화면에 이미 있는 기록과 합치는 건 app.js 가 함
  const all = new Map(old.map(x => [x.id, x]));
  for (const x of fresh) all.set(x.id, x);
  return tidy([...all.values()]);
}

const deepDay = () => { try { return localStorage.getItem(DEEP); } catch { return null; } };

// 한국 시각 글자 (기록의 t 와 같은 모양)
const kstString = ms => new Date(ms + 9 * 3600000).toISOString().slice(0, 19).replace('T', ' ');

// 시험용 가짜 기록
export async function loadSample() {
  const { packs, rows, stalls } = await (await fetch('sample/sample.json')).json();
  // 가짜 기록의 날짜는 "며칠 전" 으로 적혀 있어서 오늘 기준으로 바꿔 줌
  const day = r => `${dayString(Date.now() - r.ago * 86400000)} ${r.clock}+09:00`;
  return tidy([
    ...rows.map((r, i) => ({ id: 'sample' + i, data: { ...r, name: 'board', schema: 2, t: day(r), map: packs[r.pack] || null } })),
    ...stalls.map((r, i) => ({ id: 'stall' + i, data: { ...r, name: 'web_stall', schema: 1, t: day(r) } })),
  ]);
}

// 판 기록(rows)과 오류 기록(stalls)으로 나눠서 최근 것부터 줄 세움
function tidy(list) {
  const sorted = make => list.map(x => make(x.id, x.data)).filter(Boolean).sort((a, b) => (a.t < b.t ? 1 : -1));
  return { rows: sorted(clean), stalls: sorted(cleanStall) };
}

// 브라우저 안의 작은 저장소(IndexedDB) 쓰기. 막혀 있으면 저장 없이 그냥 넘어가요.
function store(mode, work) {
  return new Promise(done => {
    let open;
    try { open = indexedDB.open('domino-mate-dashboard', 1); } catch { return done(null); }
    open.onupgradeneeded = () => open.result.createObjectStore('events', { keyPath: 'id' });
    open.onerror = () => done(null);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('events', mode);
      const req = work(tx.objectStore('events'));
      tx.oncomplete = () => { db.close(); done(req ? req.result : null); };
      tx.onerror = tx.onabort = () => { db.close(); done(null); };
    };
  });
}
