// 화면 전체를 움직이는 곳: 로그인 화면 → 기록 받기 → 탭 다섯 개
import { h, tip, pct, count, dec, time } from './ui.js';
import { currentUser, signIn, signOut, loadRows, loadSample } from './data.js';
import { summary, filterRows, groupBy, byDay, runDepths, byRelic, playTime, reached, lastPlaces, wrongPieces, dayString, won, failsOf } from './stats.js';
import { card, bars, stacks, lineChart, columns, heatmap, empty } from './charts.js';
import { drawBoard, parseLayout, pieceName } from './board.js';
import { errorTab } from './errors.js';
import { unpackMap } from './variant.js';
import { copyButton, heading, cardsText, stallText, boardLine } from './copy.js';

const main = document.getElementById('main'), account = document.getElementById('account');
const RESULT = { clear: '깸', fail: '실패', giveup: '안 밀고 끝냄', leave: '나감', unknown: '모름' };
const LAYOUT = { failed: '마지막 실패', last: '마지막', first: '처음' };
const MINE = 'domino-mate-my-devices';
const FIRST = innerWidth < 860 ? 12 : 40;   // 목록에 처음 보여 줄 개수 (폰은 적게)

// 지금 화면 상태. 이 값을 바꾸고 draw() 를 부르면 화면이 새로 그려져요.
const st = {
  rows: [], stalls: [], sample: false, tab: 'home', theme: 'tutorial', metric: 'failRate', chart: 0, wrong: '', filterOpen: false,
  filter: { days: 0, ver: '', os: '', extra: false, hideMine: false, mine: new Set(readMine()) },
  find: { mode: '', level: '', result: '', uid: '' }, picked: null, layout: 'failed', shown: FIRST, errShown: FIRST,
};
let maps = {}, mapVers = [], info = null;   // info = 가장 새 버전의 맵·이름표

function readMine() { try { return JSON.parse(localStorage.getItem(MINE)) || []; } catch { return []; } }
function saveMine() { try { localStorage.setItem(MINE, JSON.stringify([...st.filter.mine])); } catch { /* 저장이 막힌 브라우저 */ } }

// ----- 시작 -----
start();
async function start() {
  try {
    mapVers = await (await fetch('maps/index.json')).json();
    info = await stageFile(mapVers[mapVers.length - 1]);
  } catch { return message('맵 파일을 불러오지 못했어요', '인터넷 연결을 확인하고 새로고침해 주세요.'); }
  if (location.hash === '#sample') return openSample();
  try {
    const user = await currentUser();
    if (user) return openReal(user);
  } catch { /* 로그인 확인이 안 되면 로그인 화면부터 */ }
  loginScreen();
}

// 버전별 스테이지 맵. 목록에서 "기록 버전과 같거나 바로 앞" 파일을 골라요.
async function stageFile(ver) {
  if (!maps[ver]) maps[ver] = await (await fetch(`maps/${ver}.json`)).json();
  return maps[ver];
}
function mapVersionFor(ver) {
  const n = v => Number(v.split('.')[2]) || 0;
  return [...mapVers].reverse().find(v => n(v) <= n(ver)) || mapVers[0];
}

function message(title, text, ...more) {
  main.replaceChildren(h('section', { class: 'card login' }, h('h2', {}, title), h('p', {}, text), ...more));
}

function loginScreen(error) {
  account.replaceChildren();
  const go = h('button', { class: 'main', onclick: async () => {
    go.disabled = true;
    try { await openReal(await signIn()); } catch (e) { loginScreen(loginError(e)); }
  } }, '구글로 로그인');
  message('기록은 주인만 볼 수 있어요', '게임 주인의 구글 계정으로 로그인하면 플레이 기록이 열려요.',
    error ? h('p', { class: 'banner', role: 'alert' }, error) : null,
    h('div', { class: 'row' }, go, h('button', { onclick: openSample }, '가짜 기록으로 둘러보기')));
}
function loginError(e) {
  const code = (e && e.code) || '';
  if (code.includes('popup-closed') || code.includes('cancelled')) return '로그인 창이 닫혔어요. 다시 눌러 주세요.';
  if (code.includes('popup-blocked')) return '브라우저가 로그인 창을 막았어요. 팝업을 허용하고 다시 눌러 주세요.';
  if (code.includes('unauthorized-domain')) return `Firebase 콘솔 > Authentication > 설정 > 승인된 도메인에 ${location.hostname} 을 추가해 주세요.`;
  if (code.includes('operation-not-allowed') || code.includes('configuration-not-found')) return 'Firebase 콘솔 > Authentication 에서 Google 로그인을 켜 주세요.';
  return '로그인하지 못했어요. ' + code;
}

async function openSample() {
  stopLive();
  message('가짜 기록을 불러오는 중', '잠시만 기다려 주세요.');
  try { Object.assign(st, await loadSample()); } catch { return message('가짜 기록을 불러오지 못했어요', '새로고침해 주세요.'); }
  st.sample = true; st.picked = null;
  account.replaceChildren(h('button', { onclick: () => { location.hash = ''; loginScreen(); } }, '로그인'));
  draw();
}

async function openReal(user, full = false) {
  stopLive();
  const run = liveRun;   // 받는 사이에 로그아웃하거나 다시 누르면 바뀜 → 늦게 온 결과는 버림
  st.sample = false; st.picked = null;
  message('기록을 받는 중', '처음에는 조금 걸릴 수 있어요.', h('p', { class: 'note', id: 'got' }));
  account.replaceChildren(h('div', { class: 'row' },
    h('span', { class: 'note', id: 'live', role: 'status' }), h('button', { onclick: () => openReal(user) }, '새로 받기'),
    h('button', { onclick: () => openReal(user, true) }, '전체 다시 받기'),
    h('button', { onclick: async () => { stopLive(); await signOut(); st.rows = []; st.stalls = []; loginScreen(); } }, '로그아웃')));
  try {
    const got = await loadRows({ full, onProgress: n => { const el = document.getElementById('got'); if (el) el.textContent = `${count(n)}건 받음`; } });
    if (run !== liveRun) return;
    st.rows = got.rows; st.stalls = got.stalls;
    draw();
    startLive();
  } catch (e) {
    if (run !== liveRun) return;
    if (e && e.code === 'permission-denied') return rulesHelp(user);
    if (e && e.code === 'resource-exhausted') return message('오늘 무료 읽기 횟수를 다 썼어요', '기록은 안전하게 쌓이고 있어요. 한국 시각으로 오후 4~5시쯤 다시 열려요.');
    message('기록을 받지 못했어요', '인터넷 연결을 확인하고 "새로 받기"를 눌러 주세요. ' + ((e && e.code) || ''));
  }
}

// ----- 자동으로 새 기록 받기 -----
// 화면을 보고 있는 동안 1분마다, 그리고 다른 앱에 갔다가 돌아왔을 때 확인해요.
// Firestore는 받은 기록 수만큼 무료 횟수를 써요. 최근 기록이 많으면 확인 간격을 늘려서 한 시간에 1,500건쯤으로 묶어요.
const LIVE_MS = 60000, LIVE_MAX_MS = 15 * 60000, READ_MS = 2400;
let liveTimer = 0, liveRun = 0, liveAt = 0, liveGap = LIVE_MS, checking = false;
function startLive() { stopLive(); liveAt = Date.now(); liveGap = LIVE_MS; checking = false; liveTimer = setInterval(() => { if (Date.now() - liveAt >= liveGap - 1000) checkLive(); }, LIVE_MS); liveNote('자동으로 받는 중'); }
function stopLive() { clearInterval(liveTimer); liveTimer = 0; liveRun++; }
function liveNote(...kids) { const el = document.getElementById('live'); if (el) el.replaceChildren(...kids); }
document.addEventListener('visibilitychange', () => { if (liveTimer && !document.hidden && Date.now() - liveAt > Math.max(15000, liveGap / 4)) checkLive(); });

async function checkLive() {
  if (document.hidden || checking) return;   // 인터넷이 느려서 앞 확인이 안 끝났으면 겹쳐 보내지 않음
  checking = true;
  liveAt = Date.now();
  const run = liveRun;
  let got;
  try { got = await loadRows({ live: true }); } catch (e) {
    if (run !== liveRun) return;
    checking = false;
    if (e && e.code === 'resource-exhausted') { stopLive(); return liveNote('오늘 무료 읽기 횟수를 다 써서 자동 받기를 멈췄어요'); }
    return liveNote('연결이 끊겼어요. 다시 확인할게요');
  }
  if (run !== liveRun) return;   // 받는 사이에 로그아웃했거나 다시 받기를 눌렀음
  checking = false;
  liveGap = Math.min(LIVE_MAX_MS, Math.max(LIVE_MS, got.reads * READ_MS));
  const fresh = [];
  for (const k of ['rows', 'stalls']) {
    const have = new Set(st[k].map(r => r.id)), add = got[k].filter(r => !have.has(r.id));
    if (add.length) st[k] = [...add, ...st[k]].sort((a, b) => (a.t < b.t ? 1 : -1));
    fresh.push(...add);
  }
  const clock = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  // 맵을 보거나 표를 펼친 중이면 화면을 갑자기 바꾸지 않고, 눌러서 보게 함
  const busy = st.tab === 'find' || main.querySelector('.card details[open]') || main.contains(document.activeElement);
  if (fresh.length && busy) return liveNote(h('button', { onclick: () => { liveNote('자동으로 받는 중'); draw(); } }, '새 기록 보기'));
  if (fresh.length) draw();
  if (!document.querySelector('#live button')) liveNote(fresh.length ? `${clock} 새 기록 ${fresh.length}건` : `${clock} 확인함`);
}

// 로그인은 됐는데 읽기 규칙이 아직 없을 때: 붙여 넣을 규칙을 만들어서 보여 줌
function rulesHelp(user) {
  const rule = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /events/{id} {
      allow create: if request.resource.data.keys().hasAll(['name', 'uid', 't'])
        && request.resource.data.name is string
        && request.resource.data.name.size() < 40
        && request.resource.data.size() < 60;
      allow read: if request.auth != null && request.auth.uid == '${user.uid}';
      allow update, delete: if false;
    }
  }
}`;
  const copy = h('button', { class: 'main', onclick: async () => {
    try { await navigator.clipboard.writeText(rule); copy.textContent = '복사했어요'; } catch { copy.textContent = '아래 글을 직접 복사해 주세요'; }
  } }, '규칙 복사');
  main.replaceChildren(h('section', { class: 'card' }, h('h2', {}, '마지막 설정 하나가 남았어요'),
    h('p', {}, '로그인은 됐지만, 이 계정이 기록을 읽어도 된다는 규칙이 아직 없어요. 게임 주인이라면 아래 규칙을 Firebase 콘솔 > Firestore Database > 규칙에 통째로 붙여 넣고 게시해 주세요. 1분쯤 뒤에 위쪽 "새로 받기"를 누르면 열려요.'),
    h('div', { class: 'row', style: 'margin:12px 0' }, copy, h('a', { href: 'https://console.firebase.google.com/project/domino-mate/firestore/rules', target: '_blank', rel: 'noopener' }, 'Firebase 규칙 화면 열기')),
    h('pre', {}, rule)));
}

// ----- 화면 틀 -----
function draw() {
  document.getElementById('tip').hidden = true;
  const rows = filterRows(st.rows, st.filter);
  const tabs = { home: ['한눈에', homeTab], stage: ['스테이지', stageTab], challenge: ['도전', challengeTab], error: ['오류', errors], find: ['판 찾기', findTab] };
  main.replaceChildren(
    st.sample ? h('p', { class: 'banner' }, '지금 보이는 숫자는 화면 시험용 가짜 기록이에요. 실제 플레이 결과가 아니에요.') : '',
    h('div', { class: 'tabs', role: 'tablist' }, Object.entries(tabs).map(([k, [name]]) =>
      h('button', { role: 'tab', 'aria-selected': String(st.tab === k), onclick: () => { st.tab = k; draw(); } }, name))),
    filters(), copyBar(tabs[st.tab][0], rows), h('div', { id: 'body' }, tabs[st.tab][1](rows)));
}

// 지금 보는 화면을 통째로 복사하는 버튼. 탭마다 필요한 것이 달라요
function copyBar(name, rows) {
  return h('div', { class: 'copybar' }, copyButton('이 화면 복사하기', () => {
    const body = document.getElementById('body'), head = heading(name + (st.tab === 'stage' ? ` (${info.theme_names[st.theme]})` : ''), filterNow(), st.sample);
    if (st.tab === 'error') return [head, cardsText(body), '', '## 기록 원본', stallText(filterRows(st.stalls, st.filter), st.rows, st.filter.mine)].join('\n');
    if (st.tab === 'find') return head + (st.picked ? copyBoard(st.picked) + '\n\n' : '') + `## 목록 (최근 것부터 ${Math.min(20, found(rows).length)}건)\n` + found(rows).slice(0, 20).map(r => boardLine(r, st.filter.mine, false)).join('\n');
    return head + cardsText(body);
  }), h('span', { class: 'note' }, '붙여 넣으면 Claude가 바로 읽을 수 있어요'));
}
const copyBoard = r => `## ${levelLabel(r.level)} ${levelName(r.level)} 판 기록\n${boardLine(r, st.filter.mine)}`;

function select(label, value, options, onchange) {
  const el = h('select', { 'aria-label': label, onchange: () => { onchange(el.value); draw(); } }, options.map(([v, name]) => h('option', { value: v, selected: v === value }, name)));
  return el;
}
function check(label, on, onchange) {
  const box = h('input', { type: 'checkbox', checked: on, onchange: () => { onchange(box.checked); draw(); } });
  return h('label', {}, box, label);
}
// 지금 걸어 둔 조건을 글로
function filterNow() {
  const f = st.filter;
  return [f.days ? `최근 ${f.days}일` : '전체 기간', f.ver ? `버전 ${f.ver}` : '모든 버전', f.os || '모든 환경', f.hideMine && f.mine.size ? '내 기기 뺌' : '', f.extra ? '개발자·연습·테스트 포함' : ''].filter(Boolean).join(', ');
}
function filters() {
  const f = st.filter, all = k => [...new Set([...st.rows, ...st.stalls].map(r => r[k]))].sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  // 평소에는 한 줄로 접어 두고, 지금 조건만 글로 보여 줌
  const box = h('details', { class: 'filters', open: st.filterOpen, ontoggle: () => { st.filterOpen = box.open; } }, h('summary', {}, '조건: ' + filterNow()), h('div', { class: 'row' },
    select('기간', String(f.days), [['0', '전체 기간'], ['7', '최근 7일'], ['30', '최근 30일']], v => { f.days = Number(v); }),
    select('게임 버전', f.ver, [['', '모든 버전'], ...all('ver').map(v => [v, v])], v => { f.ver = v; }),
    select('실행 환경', f.os, [['', '모든 환경'], ...all('os').map(v => [v, v])], v => { f.os = v; }),
    f.mine.size ? check('내 기기 빼기', f.hideMine, v => { f.hideMine = v; }) : null,
    check('개발자 모드·연습·테스트 포함', f.extra, v => { f.extra = v; })));
  return box;
}

// 막대를 누르면 그 판의 기록만 모아 보기
function goFind(mode, level) {
  st.find = { mode, level, result: '', uid: '' }; st.picked = null; st.shown = FIRST; st.tab = 'find';
  draw(); scrollTo(0, 0);
}
const themeOf = level => level.split('_')[0];
const levelName = level => (info.levels[level] ? info.levels[level].name : '');
const levelLabel = level => (level[0] === 'c' && !level.includes('_') ? `도전 ${level.slice(1)}단계` : `${info.theme_names[themeOf(level)] || themeOf(level)} ${level.split('_')[1]}`);

// 큰 숫자 한 칸 (왼쪽에 게임 말 그림)
const tile = (piece, k, v) => h('div', { class: 'tile' }, h('img', { src: `art/pieces/${piece}.png`, alt: '' }), h('div', {}, h('span', {}, k), h('b', {}, v)));

// ----- 탭 1: 한눈에 -----
function homeTab(rows) {
  if (!rows.length) return empty();
  const a = summary(rows), days = byDay(rows).slice(-30);
  const levels = new Map([...groupBy(rows.filter(r => r.mode === 'stage'), r => r.level)].map(([level, l]) => [level, { level, ...summary(l) }]));
  const tried = [...levels.values()].filter(x => x.fail);   // 한 번도 실패가 없는 판은 "막히는 판"이 아님
  const enough = tried.filter(x => x.push >= 5);          // 5번은 밀어 봐야 "막힌다"고 말할 수 있음
  const hard = (enough.length ? enough : tried).sort((x, y) => y.failRate - x.failRate).slice(0, 4);
  const depth = runDepths(rows.filter(r => r.mode === 'challenge')), far = Math.max(1, ...depth);
  const reach = Array.from({ length: far }, (_, i) => depth.filter(d => d === i + 1).length);
  const hours = a.play >= 36000 ? Math.round(a.play / 3600) + '시간' : a.play >= 3600 ? Math.round(a.play / 360) / 10 + '시간' : Math.round(a.play / 60) + '분';
  return [
    h('div', { class: 'tiles' }, tile('pawn_water', '플레이한 기기', count(a.devices) + '대'), tile('knight_none', '플레이한 판', count(a.n) + '판'), tile('rook_elec', '플레이 시간', hours), tile('queen_fire', '밀기 성공률', a.push ? pct(1 - a.failRate) : '없음')),
    playCard(rows),
    h('div', { class: 'glance' },
      ...quitCards(rows),
      hard.length ? h('section', { class: 'card' }, h('h2', {}, '지금 제일 막히는 판'), h('p', { class: 'note' }, enough.length ? '밀었을 때 말이 남은 비율이 가장 높은 판' : '아직 기록이 적어서 순위가 바뀔 수 있어요'), worst(hard)) : h('section', { class: 'card' }, h('h2', {}, '지금 제일 막히는 판'), h('p', { class: 'note', style: 'margin:2px 0 0' }, '아직 실패한 판이 없어요')),
      card('난이도 지도', '칸 하나가 판 하나. 밝을수록 많이 실패해요. 누르면 그 판의 기록이 열려요', heatmap(info.theme_order.map(th => ({ name: info.theme_names[th],
        cells: Object.keys(info.levels).filter(l => themeOf(l) === th).sort((x, y) => x.split('_')[1] - y.split('_')[1]).map(level => {
          const x = levels.get(level);
          return { level, label: level.split('_')[1], rate: x ? x.failRate : null, few: !!x && x.n < 5, tip: x ? levelTip(x) : `${levelLabel(level)} ${levelName(level)}\n아직 기록이 없어요` };
        }) })), level => goFind('stage', level)), levelTable([...levels.values()].sort((x, y) => order(x.level) - order(y.level) || x.level.localeCompare(y.level, 'en', { numeric: true })))),
      card('하루에 몇 판', '한국 시각 기준, 최근 30일까지', lineChart(days.map(d => ({ name: d.day.slice(5).replace('-', '/'), value: d.boards, tip: `${d.day}\n판 ${count(d.boards)}개\n기기 ${count(d.devices)}대` })), { format: count, label: '날짜별 플레이한 판 수', half: true }),
        { head: ['날짜', '판', '기기'], rows: days.map(d => [d.day, d.boards, d.devices]) }),
      depth.length ? card('도전이 끝난 단계', `도전 ${count(depth.length)}번 가운데 가장 멀리 간 단계는 ${far}`, columns(reach.map((n, i) => ({ name: String(i + 1), value: n, n: 99, tip: `${i + 1}단계에서 끝남: ${n}번` })), { format: count, whole: true, half: true, label: '도전이 끝난 단계별 횟수' }),
        { head: ['단계', '끝난 도전'], rows: reach.map((n, i) => [i + 1, n]) }) : null),
  ];
}

// 다 깨는 데 걸리는 시간. 큰 숫자 하나와 테마별 막대
function playCard(rows) {
  const stagesOf = th => Object.keys(info.levels).filter(l => themeOf(l) === th);
  const p = playTime(rows, info.theme_order.map(theme => ({ theme, levels: stagesOf(theme) })));
  const about = v => (v === null ? '모름' : v < 3600 ? `${Math.max(1, Math.round(v / 60))}분` : `${Math.floor(Math.round(v / 600) / 6)}시간` + (Math.round(v / 600) % 6 ? ` ${Math.round(v / 600) % 6 * 10}분` : ''));
  const guess = x => (x.known === x.total ? '모든 판을 기록으로 계산' : x.known ? `${x.total}판 가운데 ${x.known}판 기록` : '기록 없음, 짐작');
  const note = p.sec === null ? '튜토리얼과 테마 판을 처음 깬 기록이 하나씩은 있어야 계산할 수 있어요'
    : p.known === p.total ? `${p.total}판 모두 실제 기록으로 계산했어요` : `${p.total}판 가운데 ${p.known}판만 실제 기록이고, 나머지는 비슷한 판의 시간으로 짐작했어요`;
  return card('다 깨는 데 걸리는 시간', '스테이지를 처음 깰 때까지 쓴 시간. 다시 하기는 넣고 도전 모드는 뺐어요', h('div', { class: 'playtime' },
    h('div', {}, h('b', {}, p.sec === null ? '아직 몰라요' : `약 ${about(p.sec)}`), h('p', { class: 'note' }, note)),
    bars(p.themes.map(x => ({ name: info.theme_names[x.theme], sub: guess(x), n: x.known === x.total ? 99 : 0, values: [x.sec], tip: `${info.theme_names[x.theme]} ${x.total}판\n약 ${about(x.sec)}\n${guess(x)}` })), { series: [{ name: '', color: 'var(--blue)' }], format: about })),
    { head: ['테마', '걸리는 시간', '기록 있는 판', '전체 판'], rows: p.themes.map(x => [info.theme_names[x.theme], about(x.sec), x.known, x.total]) });
}

// 어디까지 하고 그만두나: 테마마다 남은 기기 + 마지막으로 한 판
const QUIT_DAYS = 3;
function quitCards(rows) {
  const steps = reached(rows, info.theme_order), start = steps[0].devices;
  const name = l => (l === 'challenge' ? '도전 모드' : levelLabel(l));
  const last = lastPlaces(rows, dayString(Date.now() - QUIT_DAYS * 86400000)), gone = last.reduce((n, x) => n + x.gone, 0);
  return [
    card('어디까지 가나', '스테이지를 시작한 기기 가운데 그 테마까지 간 기기. 갑자기 줄어드는 곳이 고칠 곳이에요',
      bars(start ? steps.map((x, i) => ({ name: info.theme_names[x.theme], sub: i && steps[i - 1].devices > x.devices ? `앞에서 ${steps[i - 1].devices - x.devices}대 줄어듦` : '', n: start, values: [x.devices], tip: `${info.theme_names[x.theme]}까지 간 기기 ${x.devices}대\n시작한 기기의 ${pct(x.devices / start)}` })) : [], { series: [{ name: '', color: 'var(--blue)' }], max: start, format: v => count(v) + '대' }),
      { head: ['테마', '간 기기', '비율'], rows: start ? steps.map(x => [info.theme_names[x.theme], x.devices, pct(x.devices / start)]) : [] }),
    card('마지막으로 한 판', gone ? `${QUIT_DAYS}일 넘게 안 한 기기를 그만둔 것으로 봤어요. 스테이지를 누르면 기록이 열려요` : `${QUIT_DAYS}일 넘게 안 한 기기가 아직 없어요. 지금은 다들 하는 중으로 봐요`,
      bars(last.slice(0, 6).map(x => ({ level: x.level, name: name(x.level), sub: x.unsolved ? `못 깨고 멈춤 ${x.unsolved}대` : '깨고 멈춤', n: 99, values: [x.gone, x.recent], tip: `${name(x.level)}\n그만둔 기기 ${x.gone}대\n최근에 한 기기 ${x.recent}대\n마지막 판을 못 깬 기기 ${x.unsolved}대` })),
        { series: [{ name: '그만둠', color: 'var(--orange)' }, { name: '최근에 함', color: 'var(--blue)' }], format: v => count(v) + '대', onPick: r => goFind(r.level === 'challenge' ? 'challenge' : 'stage', r.level === 'challenge' ? '' : r.level) }),
      { head: ['판', '그만둠', '최근에 함', '못 깨고 멈춤'], rows: last.map(x => [name(x.level), x.gone, x.recent, x.unsolved]) }),
  ];
}

// 1등은 맵 그림과 함께 크게, 2~4등은 막대로
function worst([top, ...rest]) {
  return h('div', { class: 'worst' },
    h('button', { class: 'big', onclick: () => goFind('stage', top.level), 'aria-label': levelTip(top) },
      info.levels[top.level] ? drawBoard(info.levels[top.level].board, [], info.foes, true) : null,
      h('span', { class: 'what' }, h('span', {}, h('b', {}, `${levelLabel(top.level)} ${levelName(top.level)}`), h('span', { class: 'note' }, `${count(top.push)}번 밀어서 ${count(top.fail)}번 실패`)),
        h('span', { class: 'rate' }, pct(top.failRate), h('small', {}, '실패')))),
    rest.length ? levelBars(rest, 'failRate', pct, 1) : null);
}

function levelBars(list, key, format, max) {
  return bars(list.map(x => ({ level: x.level, name: levelLabel(x.level), sub: levelName(x.level), n: x.n, values: [x[key]], tip: levelTip(x) })),
    { series: [{ name: '', color: key === 'failRate' ? 'var(--fail)' : 'var(--blue)' }], max, format, onPick: r => goFind('stage', r.level) });
}
const levelTip = x => `${levelLabel(x.level)} ${levelName(x.level)}\n기록 ${count(x.n)}건 (기기 ${count(x.devices)}대)\n밀기 ${count(x.push)}번 가운데 실패 ${count(x.fail)}번\n플레이 시간 중앙값 ${time(x.medianPlay)}\n못 깨고 나감 ${pct(x.quitRate)}`;
const levelTable = list => ({ head: ['판', '이름', '기록', '기기', '깬 기기', '밀기', '실패율', '시간 중앙값', '못 깨고 나감'],
  rows: list.map(x => [levelLabel(x.level), levelName(x.level), x.n, x.devices, x.clearedDevices, x.push, pct(x.failRate), time(x.medianPlay), pct(x.quitRate)]) });

// ----- 탭 2: 스테이지 -----
function stageTab(rows) {
  const g = groupBy(rows.filter(r => r.mode === 'stage' && themeOf(r.level) === st.theme), r => r.level);
  const list = [...g].map(([level, l]) => ({ level, ...summary(l) })).sort((a, b) => a.level.localeCompare(b.level, 'en', { numeric: true }));
  const pick = r => goFind('stage', r.level), one = x => ({ level: x.level, name: levelLabel(x.level), sub: levelName(x.level), n: x.n });
  const starSeries = [0, 1, 2, 3].map(n => ({ name: `별 ${n}개`, color: `var(--star${n})` }));
  return [
    h('div', { class: 'chips', style: 'margin-bottom:16px' }, info.theme_order.map(t => h('button', { 'aria-pressed': String(st.theme === t), onclick: () => { st.theme = t; st.wrong = ''; draw(); } }, info.theme_names[t]))),
    h('p', { class: 'note', style: 'margin-bottom:12px' }, '막대를 누르면 그 판의 기록으로 넘어가요. 기록이 5건보다 적은 판은 흐리게 보여요.'),
    h('div', { class: 'chips phone', style: 'margin-bottom:12px' }, ['실패율', '시간', '그만둔 곳', '별'].map((n, i) => h('button', { 'aria-pressed': String(st.chart === i), onclick: () => { st.chart = i; draw(); } }, n))),
    h('div', { class: 'grid2 charts' }, [
      card('밀기 실패율', '민 횟수 가운데 말이 남은 비율', levelBars(list, 'failRate', pct, 1), levelTable(list)),
      card('플레이 시간', '한 번 들어와서 쓴 시간의 중앙값', levelBars(list, 'medianPlay', time)),
      card('어디서 그만두나', '해 본 기기와 깬 기기의 수', bars(list.map(x => ({ ...one(x), values: [x.devices, x.clearedDevices], tip: `${levelTip(x)}\n해 본 기기 ${x.devices}대, 깬 기기 ${x.clearedDevices}대` })),
        { series: [{ name: '해 본 기기', color: 'var(--orange)' }, { name: '깬 기기', color: 'var(--blue)' }], format: count, onPick: pick })),
      card('받은 별', '깬 기기마다 가장 많이 받은 별의 비율', stacks(list.filter(x => x.clearedDevices).map(x => ({ ...one(x), n: x.clearedDevices, values: x.stars, tip: `${levelLabel(x.level)} ${levelName(x.level)}\n` + x.stars.map((n, i) => `별 ${i}개: ${n}대`).join('\n') })), { series: starSeries, onPick: pick }),
        { head: ['판', '별 0개', '별 1개', '별 2개', '별 3개'], rows: list.map(x => [levelLabel(x.level), ...x.stars]) }),
    ].map((c, i) => { if (i === st.chart) c.classList.add('on'); return c; })),
    wrongCard(rows),
  ];
}

// 자주 하는 오답: 실패한 배치에서 여러 번 나온 "정답에 없는 도미노"를 맵 위에 번호로 표시
function wrongCard(rows) {
  const newest = mapVers[mapVers.length - 1];   // 맵이 바뀌기 전 기록은 자리가 안 맞아서 뺌
  const usable = groupBy(rows.filter(r => r.mode === 'stage' && themeOf(r.level) === st.theme && mapVersionFor(r.ver) === newest), r => r.level);
  const levels = Object.keys(info.levels).filter(l => themeOf(l) === st.theme).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const found = new Map(levels.map(l => [l, wrongPieces(usable.get(l) || [], info.levels[l].board.sol).slice(0, 6)]));
  const most = l => (found.get(l)[0] ? found.get(l)[0].devices * 1000 + found.get(l)[0].n : 0);
  const level = levels.includes(st.wrong) ? st.wrong : [...levels].sort((a, b) => most(b) - most(a))[0];
  const board = info.levels[level].board, list = found.get(level).map(x => ({ ...x, d: parseLayout([x.piece], board)[0] })).filter(x => x.d);
  const fails = (usable.get(level) || []).filter(r => failsOf(r)).length;
  return card('자주 하는 오답', '실패한 배치에 두 번 이상 나온, 정답에 없는 도미노예요. 여러 사람이 똑같이 틀리면 그 자리가 헷갈린다는 뜻이에요', h('div', {},
    h('div', { class: 'chips', style: 'margin-bottom:12px' }, levels.map(l => h('button', { 'aria-pressed': String(l === level), 'aria-label': levelLabel(l), class: found.get(l).length ? null : 'dim', onclick: () => { st.wrong = l; draw(); } }, l.split('_')[1]))),
    h('div', { class: 'wrong' },
      h('div', {}, h('b', {}, `${levelLabel(level)} ${levelName(level)}`), drawBoard(board, list.map((x, i) => ({ ...x.d, mark: i + 1 })), info.foes, true)),
      list.length ? bars(list.map((x, i) => ({ name: `${i + 1}번`, sub: pieceName(x.d), n: 99, values: [x.n], tip: `${i + 1}번 ${pieceName(x.d)}\n실패한 기록 ${fails}건 가운데 ${x.n}건, 기기 ${x.devices}대` })), { series: [{ name: '', color: 'var(--fail)' }], max: fails, format: v => count(v) + '건' })
        : h('p', { class: 'note' }, fails ? `실패한 기록이 ${fails}건 있지만, 똑같이 틀린 도미노는 아직 없어요.` : '이 판은 아직 실패한 기록이 없어요.'))),
    list.length ? { head: ['번호', '칸 (왼쪽 위가 0,0)', '도미노', '실패 기록', '기기'], rows: list.map((x, i) => [i + 1, `${x.d.x},${x.d.y}`, pieceName(x.d), x.n, x.devices]) } : null);
}

// ----- 탭 3: 도전 -----
const METRIC = {
  failRate: ['밀기 실패율', pct], hpLoss: ['잃은 체력', dec], retries: ['다시 하기', dec], draws: ['캡슐 뽑기', dec], hints: ['힌트', dec],
};
function challengeTab(rows) {
  const list = rows.filter(r => r.mode === 'challenge');
  if (!list.length) return empty();
  const depth = runDepths(list), far = Math.max(1, ...depth);
  const reach = Array.from({ length: far }, (_, i) => ({ stage: i + 1, n: depth.filter(d => d === i + 1).length }));
  const stages = [...groupBy(list, r => r.stage)].sort((a, b) => a[0] - b[0]).map(([stage, l]) => ({ stage, ...summary(l) }));
  const [name, format] = METRIC[st.metric], relics = byRelic(list), rname = k => info.relics[k] || k;
  const best = Math.max(0, ...list.map(r => r.score || 0)), mid = [...depth].sort((a, b) => a - b)[depth.length >> 1];
  return [
    h('div', { class: 'tiles' }, tile('pawn_none', '끝난 도전', count(depth.length) + '번'), tile('knight_elec', '보통 가는 곳', (mid || 0) + '단계'), tile('king_fire', '가장 멀리', far + '단계'), tile('queen_elec', '최고 점수', best ? count(best) : '없음')),
    card('도전이 끝난 단계', `도전 ${count(depth.length)}번이 각각 어디까지 갔는지. 9단계마다 킹이 나와요. 진행 중인 도전은 아직 안 보여요`,
      columns(reach.map(x => ({ name: String(x.stage), value: x.n, n: 99, tip: `${x.stage}단계에서 끝남: ${x.n}번` })), { format: count, whole: true, label: '도전이 끝난 단계별 횟수' }),
      { head: ['단계', '끝난 도전'], rows: reach.map(x => [x.stage, x.n]) }),
    card('단계별로 보기', st.metric === 'failRate' ? '민 횟수 가운데 말이 남은 비율' : `판 하나에서 ${name} 평균`, h('div', {},
      h('div', { class: 'chips', style: 'margin-bottom:12px' }, Object.entries(METRIC).map(([k, [n]]) => h('button', { 'aria-pressed': String(st.metric === k), onclick: () => { st.metric = k; draw(); } }, n))),
      columns(stages.map(x => ({ name: String(x.stage), value: x[st.metric], n: x.n, tip: `${x.stage}단계 (기록 ${x.n}건)\n${name} ${format(x[st.metric])}` })), { format, label: `단계별 ${name}`, color: st.metric === 'failRate' ? 'var(--fail)' : 'var(--blue)' })),
      { head: ['단계', '기록', ...Object.values(METRIC).map(m => m[0]), '시간 중앙값'], rows: stages.map(x => [x.stage, x.n, ...Object.entries(METRIC).map(([k, m]) => m[1](x[k])), time(x.medianPlay)]) }),
    card('유물을 들고 있을 때 전멸 비율', '말을 모두 잡은 판의 비율. 늦게 얻는 유물은 어려운 단계의 기록이 많아서 낮게 보일 수 있어요',
      bars(relics.map(x => ({ name: rname(x.relic), n: x.n, values: [x.clear], tip: `${rname(x.relic)}\n들고 한 판 ${x.n}개\n전멸 ${pct(x.clear)}` })), { series: [{ name: '', color: 'var(--blue)' }], max: 1, format: pct }),
      { head: ['유물', '판', '전멸'], rows: relics.map(x => [rname(x.relic), x.n, pct(x.clear)]) }),
  ];
}

// 기기 이름표. 긴 번호 대신 앞 네 글자만 보여 주고, 내 기기로 표시한 것은 "내 기기"를 붙임
const deviceName = uid => (st.filter.mine.has(uid) ? '내 기기 ' : '기기 ') + (uid.startsWith('sample-device-') ? uid.slice(-2) : uid.slice(0, 4) || '모름');

// 내 기기 표시를 켜고 끄기
function toggleMine(uid) {
  const mine = st.filter.mine;
  if (mine.has(uid)) mine.delete(uid); else mine.add(uid);
  saveMine(); draw();
}

// 기기 목록: 판 찾기 맨 위. 내 기기가 아직 없으면 펼쳐서 보여 줌
function deviceList() {
  const all = [...groupBy(st.rows.filter(r => st.filter.extra || !r.dev), r => r.uid)].map(([uid, l]) => ({ uid, n: l.length, last: l[0].t, os: l[0].os })).sort((a, b) => (a.last < b.last ? 1 : -1));
  const open = st.devOpen ?? !all.some(d => st.filter.mine.has(d.uid));
  const box = h('details', { class: 'card devices', open }, h('summary', {}, `기기 목록 ${all.length}대, 내 기기 표시하기`),
    h('p', { class: 'note' }, '방금 플레이한 시각과 같은 기기가 내 기기예요. 최근에 한 순서로 나와요.'),
    h('div', { class: 'devlist' }, all.map(d => {
      const mine = st.filter.mine.has(d.uid);
      return h('div', { class: 'device' }, h('span', {}, h('b', {}, deviceName(d.uid)), h('small', {}, `${d.os}, ${count(d.n)}판, 마지막 ${d.last.slice(5, 16)}`)),
        h('button', { 'aria-pressed': String(mine), onclick: () => { st.devOpen = true; toggleMine(d.uid); } }, mine ? '내 기기' : '내 기기로 표시'));
    })));
  box.querySelector('summary').addEventListener('click', () => { st.devOpen = !box.open; });
  return box;
}

// ----- 탭 4: 오류 (그리는 일은 errors.js) -----
const errors = rows => errorTab({
  copyOne: r => copyButton('이 오류만 복사하기', () => heading('오류 기록 1건', filterNow(), st.sample) + stallText([r], st.rows, st.filter.mine)),
  stalls: filterRows(st.stalls, st.filter), boards: rows, all: st.rows, shown: st.errShown, label: levelLabel, device: deviceName,
  more: () => { st.errShown += 40; draw(); },
  openBoard: r => {
    st.find = { mode: r.mode, level: r.level, result: '', uid: r.uid };
    st.picked = r; st.layout = r.failed.length ? 'failed' : 'last'; st.shown = FIRST; st.tab = 'find';
    draw(); (innerWidth < 860 ? main.querySelector('.detail') : main).scrollIntoView();
  },
});

// ----- 탭 5: 판 찾기와 맵 재현 -----
// 고른 조건에 맞는 판
function found(rows) {
  const q = st.find;
  return rows.filter(r => (!q.mode || r.mode === q.mode) && (!q.uid || r.uid === q.uid) && (!q.level || r.level === q.level) && (!q.result || (q.result === 'clear' ? won(r) : q.result === 'failed' ? r.failed.length > 0 : !won(r))));
}
function findTab(rows) {
  const q = st.find;
  const inMode = rows.filter(r => !q.mode || r.mode === q.mode);
  const levels = [...new Set(inMode.map(r => r.level))].sort((a, b) => order(a) - order(b) || a.localeCompare(b, 'en', { numeric: true }));
  if (q.level && !levels.includes(q.level)) levels.unshift(q.level);
  const people = [...groupBy(rows, r => r.uid)].sort((a, b) => st.filter.mine.has(b[0]) - st.filter.mine.has(a[0]) || b[1].length - a[1].length);
  if (q.uid && !people.some(p => p[0] === q.uid)) people.unshift([q.uid, []]);
  const list = found(rows);
  if (!list.includes(st.picked)) st.picked = null;
  const reset = () => { st.shown = FIRST; st.picked = null; };
  const detail = h('div', { class: 'detail' });
  const items = list.slice(0, st.shown).map(r => {
    const b = h('button', { class: 'item', 'aria-pressed': String(r === st.picked), onclick: () => {
      st.picked = r; st.layout = r.failed.length ? 'failed' : 'last';
      items.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      showDetail(detail, r);
      if (innerWidth < 860) detail.scrollIntoView({ behavior: 'smooth' });   // 폰에서는 맵이 있는 곳으로 내려감
    } }, h('span', {}, h('b', {}, `${levelLabel(r.level)} `), h('small', {}, levelName(r.level))), badge(r), h('small', {}, `${r.t.slice(5, 16)} · ${time(r.play)}`), h('small', {}, deviceName(r.uid)));
    return b;
  });
  if (st.picked) showDetail(detail, st.picked);
  else detail.append(h('section', { class: 'card' }, h('p', { class: 'note', style: 'margin:0' }, '목록에서 기록을 고르면 그 판의 맵과 놓은 도미노를 볼 수 있어요.')));
  return [
    deviceList(),
    h('div', { class: 'row', style: 'margin-bottom:12px' },
      select('모드', q.mode, [['', '모든 모드'], ['stage', '스테이지'], ['challenge', '도전']], v => { q.mode = v; q.level = ''; reset(); }),
      select('판', q.level, [['', '모든 판'], ...levels.map(l => [l, `${levelLabel(l)} ${levelName(l)}`.trim()])], v => { q.level = v; reset(); }),
      select('결과', q.result, [['', '모든 결과'], ['failed', '실패 배치가 있는 판'], ['never', '끝내 못 깬 판'], ['clear', '깬 판']], v => { q.result = v; reset(); }),
      select('기기', q.uid, [['', '모든 기기'], ...people.map(([uid, l]) => [uid, `${deviceName(uid)} (${l.length}판)`])], v => { q.uid = v; reset(); })),
    h('p', { class: 'note', style: 'margin-bottom:8px' }, `기록 ${count(list.length)}건, 최근 것부터`),
    h('div', { class: 'find' },
      h('div', { class: 'list' }, items, list.length > st.shown ? h('button', { onclick: () => { st.shown += 40; draw(); } }, '더 보기') : null), detail),
  ];
}
const order = level => { const i = info.theme_order.indexOf(themeOf(level)); return i < 0 ? 99 : i; };
const badge = r => h('span', { class: 'badge ' + (won(r) ? 'clear' : r.tries.includes('fail') ? 'fail' : '') }, won(r) ? '깸' : r.tries.includes('fail') ? '못 깸' : RESULT[r.result]);

async function showDetail(box, r) {
  const area = h('div', {}, h('p', { class: 'note' }, '맵을 그리는 중'));
  const lists = { failed: r.failed, last: r.last, first: r.first };
  const chips = Object.entries(LAYOUT).map(([k, n]) => h('button', { disabled: k === 'failed' && !r.failed.length, 'aria-pressed': String(st.layout === k), onclick: () => { st.layout = k; showDetail(box, r); } }, n + ' 배치'));
  const mine = st.filter.mine.has(r.uid);
  const fact = (k, v) => h('div', {}, h('span', {}, k), v);
  box.replaceChildren(h('section', { class: 'card' },
    h('h2', {}, `${levelLabel(r.level)} ${levelName(r.level)}`),
    h('p', { class: 'note' }, `${r.t.slice(0, 16)} 시작, ${deviceName(r.uid)}, ${r.os}, 버전 ${r.ver}`),
    h('div', { class: 'chips' }, chips), area,
    h('div', { class: 'facts' }, fact('플레이 시간', time(r.play)), fact('실패', `${failsOf(r)}번`), fact('처음 민 때', r.firstPush < 0 ? '안 밀었음' : time(r.firstPush)), fact('말', `${r.enemies}개 가운데 ${r.remaining}개 남음`),
      r.mode === 'stage' ? fact('별', `${r.stars}개`) : [fact('체력', r.hp.join(' → ') || '모름'), fact('뽑기 / 힌트', `${r.draws}번 / ${r.hints}번`), fact('유물', r.relics.map(k => info.relics[k] || k).join(', ') || '없음'), r.score === null ? null : fact('최종 점수', count(r.score))]),
    h('h2', {}, '시도 순서'),
    h('div', { class: 'tries' }, r.tries.slice(0, 60).map((x, i) => tip(h('span', { class: 'badge ' + x, tabindex: 0 }, `${i + 1}. ${RESULT[x]}`), `${time(r.trySec[i] ?? null)}` + (r.tryLeft[i] >= 0 ? `\n남은 말 ${r.tryLeft[i]}개` : '')))),
    h('div', { class: 'row' }, copyButton('이 판 복사하기', () => heading('판 기록 1건', filterNow(), st.sample) + copyBoard(r)), h('button', { onclick: () => { st.find = { mode: '', level: '', result: '', uid: r.uid }; st.picked = null; st.shown = FIRST; draw(); scrollTo(0, 0); } }, '이 기기 기록 모두 보기'),
    h('button', { onclick: () => toggleMine(r.uid) }, mine ? '내 기기 표시 지우기' : '이 기기를 내 기기로 표시'))));
  try {
    const board = r.mode === 'challenge' ? (await unpackMap(r.map)).board : await stageBoard(r);
    const layout = parseLayout(lists[st.layout], board);
    area.replaceChildren(drawBoard(board, layout, info.foes), layout.length ? '' : h('p', { class: 'note', style: 'margin-top:8px' }, '이 배치에는 놓은 도미노가 없어요.'));
  } catch (e) {
    area.replaceChildren(h('p', { class: 'banner' }, '이 기록의 맵을 그리지 못했어요. ' + (e.message || '')));
  }
}
async function stageBoard(r) {
  const lv = (await stageFile(mapVersionFor(r.ver))).levels[r.level];
  if (!lv) throw new Error('이 버전의 맵 파일에 없는 판이에요');
  return lv.board;
}
