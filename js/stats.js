// 숫자 계산 모음. 화면은 전혀 건드리지 않고, 기록 목록을 받아 숫자만 돌려줘요.
// 여기 있는 규칙은 게임 저장소의 firebase/BOARD_TELEMETRY.md 를 따라요.

const RESULTS = ['clear', 'fail', 'giveup', 'leave', 'unknown'];

const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = (v, max = 80) => (typeof v === 'string' ? v.slice(0, max) : '');
const strs = (v, max) => (Array.isArray(v) ? v.slice(0, max).map(x => str(x)) : []);

// Claude가 테스트하며 보낸 기록인가. 폰은 Android, 웹은 Web 이라서 Linux 는 작업용 컴퓨터뿐이고,
// 버전 0.1.0 은 배포하지 않은 빌드예요. 폰의 0.1.0 은 직접 깐 APK일 수 있어서 빼지 않아요.
const isTest = d => d.os === 'Linux' || (d.os === 'Web' && d.ver === '0.1.0');

// 들어온 기록 다듬기. 누구나 기록을 보낼 수 있어서, 모양이 이상한 것은 null 로 버려요.
export function clean(id, d) {
  if (!d || d.name !== 'board' || d.schema !== 2) return null;            // 옛 형식은 뜻이 달라서 섞지 않음
  if (d.mode !== 'stage' && d.mode !== 'challenge') return null;
  if (!/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/.test(d.t || '')) return null;
  if (!(d.mode === 'stage' ? /^[a-z]+_\d{1,3}$/ : /^c\d{1,4}$/).test(d.level || '')) return null;
  const play = num(d.play_sec);
  if (play < 0 || play > 86400 * 7) return null;
  const hp = Array.isArray(d.hp) ? d.hp.map(x => num(x)) : [];
  return {
    id: str(id), uid: str(d.uid), t: str(d.t, 25), day: d.t.slice(0, 10),
    ver: str(d.ver, 20) || '?', os: str(d.os, 20) || '?', dev: d.dev === true || isTest(d),
    mode: d.mode, level: d.level, result: RESULTS.includes(d.result) ? d.result : 'unknown',
    retries: num(d.retries), draws: num(d.draws), hints: num(d.hints),
    play, firstPush: num(d.first_push_sec, -1), enemies: num(d.enemies), remaining: num(d.remaining),
    tries: strs(d.attempt_results, 1024).map(x => (RESULTS.includes(x) ? x : 'unknown')),
    trySec: (Array.isArray(d.attempt_sec) ? d.attempt_sec : []).slice(0, 1024).map(x => num(x)),
    tryLeft: (Array.isArray(d.attempt_remaining) ? d.attempt_remaining : []).slice(0, 1024).map(x => num(x, -1)),
    first: strs(d.first_layout, 200), last: strs(d.final_layout, 200), failed: strs(d.last_failed_layout, 200),
    stars: Math.max(0, Math.min(3, num(d.stars))), firstClear: d.first_clear === true,
    run: str(d.run_id), stage: num(d.stage), practice: d.practice === true, hp,
    relics: strs(d.relics, 40), score: typeof d.score === 'number' ? d.score : null, map: d.map || null,
  };
}

// 오류 기록(web_stall) 다듬기. 게임이 멈추거나 그래픽 연결이 끊겼을 때 웹 버전이 보내요.
const REASONS = ['frame_gap', 'reload_gap', 'webgl_lost', 'memory_error', 'runtime_error'];
export function cleanStall(id, d) {
  if (!d || d.name !== 'web_stall' || d.schema !== 1 || !REASONS.includes(d.reason)) return null;
  if (!/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/.test(d.t || '')) return null;
  const word = v => (/^[\w.-]{1,40}$/.test(v || '') ? v : '');
  return {
    id: str(id), uid: str(d.uid), t: str(d.t, 25), day: d.t.slice(0, 10), reason: d.reason,
    ver: word(d.source_ver) || word(d.ver) || '?',   // 보낸 버전(ver)이 아니라 오류가 난 버전으로 셈
    os: str(d.os, 20) || '?', dev: isTest(d), browser: word(d.browser),
    level: /^([a-z]+_\d{1,3}|c\d{1,4})$/.test(d.level || '') ? d.level : '',
    to: word(d.destination), phase: word(d.phase), action: word(d.action), board: str(d.related_board),
    gap: Math.max(0, num(d.gap_ms)) / 1000,
    trace: /^[a-z0-9_.]{1,120}$/.test(d.trace || '') ? d.trace : '',   // 멈춘 자리 (새 버전부터)
  };
}
// 다른 판이나 화면으로 가다가 도착하기 전에 멈췄나 (이미 도착했으면 아님)
export const stuckMove = r => r.to !== '' && r.to !== r.level && r.to !== r.phase;

export const won = r => r.tries.includes('clear');   // 이번 방문에서 한 번이라도 깼나
export const pushes = r => r.tries.filter(x => x === 'clear' || x === 'fail').length;
export const failsOf = r => r.tries.filter(x => x === 'fail').length;

export function filterRows(rows, f) {
  const from = f.days ? dayString(Date.now() - (f.days - 1) * 86400000) : '';
  return rows.filter(r =>
    (!from || r.day >= from) && (!f.ver || r.ver === f.ver) && (!f.os || r.os === f.os) &&
    (f.extra || (!r.dev && !r.practice)) && !(f.hideMine && f.mine.has(r.uid)));
}

// 한국 시각 기준 날짜 글자 (2026-12-22)
export function dayString(ms) { return new Date(ms + 9 * 3600000).toISOString().slice(0, 10); }

export const sum = a => a.reduce((x, y) => x + y, 0);
export const mean = a => (a.length ? sum(a) / a.length : null);
// 중앙값: 줄 세웠을 때 한가운데 값. 켜 놓고 잊은 기록 하나에 덜 흔들려요.
export function median(a) {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export function groupBy(rows, key) {
  const m = new Map();
  for (const r of rows) { const k = key(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return m;
}
const devices = rows => new Set(rows.map(r => r.uid)).size;

// 여러 기록을 한 줄로 요약. 밀기 실패율의 분모는 "민 시도"만 (안 밀고 나간 건 뺌)
export function summary(rows) {
  const push = sum(rows.map(pushes)), fail = sum(rows.map(failsOf));
  const cleared = rows.filter(won);
  const starOf = new Map();   // 기기마다 가장 많이 받은 별
  for (const r of cleared) starOf.set(r.uid, Math.max(starOf.get(r.uid) || 0, r.stars));
  const stars = [0, 0, 0, 0];
  for (const n of starOf.values()) stars[n]++;
  return {
    n: rows.length, devices: devices(rows), clearedDevices: devices(cleared), push, fail,
    failRate: push ? fail / push : null,
    quitRate: rows.length ? 1 - cleared.length / rows.length : null,
    medianPlay: median(rows.map(r => r.play)), play: sum(rows.map(r => r.play)), stars,
    draws: mean(rows.map(r => r.draws)), hints: mean(rows.map(r => r.hints)), retries: mean(rows.map(r => r.retries)),
    hpLoss: mean(rows.filter(r => r.hp.length === 2).map(r => Math.max(0, r.hp[0] - r.hp[1]))),
  };
}

// 날짜별 판 수. 기록이 없는 날도 0으로 채워야 선이 거짓말을 안 해요.
// until 을 주면 그날까지 이어서 채워요.
export function byDay(rows, until = '') {
  if (!rows.length) return [];
  const g = groupBy(rows, r => r.day), days = [...g.keys()].sort();
  const out = [];
  const end = Date.parse(until > days[days.length - 1] ? until : days[days.length - 1]);
  for (let ms = Math.max(Date.parse(days[0]), end - 365 * 86400000); ms <= end; ms += 86400000) {
    const day = new Date(ms).toISOString().slice(0, 10), list = g.get(day) || [];
    out.push({ day, boards: list.length, devices: devices(list) });
  }
  return out;
}

// 이번 방문에서 처음 깰 때까지 쓴 초. 깬 뒤에 더 놀았던 시간은 비율로 덜어 냄
function untilClear(r) {
  const all = sum(r.trySec), at = r.tries.indexOf('clear');
  return at < 0 || !all ? r.play : r.play * sum(r.trySec.slice(0, at + 1)) / all;
}
// 스테이지를 처음부터 끝까지 깨는 데 걸리는 시간.
// 기기마다 "처음 깰 때까지 쓴 시간"을 모두 더하고, 판마다 중앙값을 골라 테마별로 합쳐요.
// 아직 아무도 못 깬 판은 같은 테마의 보통 값으로, 테마 기록이 없으면 다른 테마의 보통 값으로 채워요.
export function playTime(rows, themes) {   // themes: [{ theme, levels: ['pond_1', …] }]
  const g = groupBy(rows.filter(r => r.mode === 'stage'), r => r.level);
  const secs = level => [...groupBy(g.get(level) || [], r => r.uid).values()].map(l => {
    const sorted = [...l].sort((a, b) => (a.t < b.t ? -1 : 1)), first = sorted.findIndex(r => r.firstClear);
    return first < 0 ? null : sum(sorted.slice(0, first + 1).map(untilClear));
  }).filter(v => v !== null);
  const out = themes.map(({ theme, levels }) => {
    const mids = levels.map(l => median(secs(l))).filter(v => v !== null);
    return { theme, total: levels.length, known: mids.length, mids };
  });
  // 튜토리얼은 훨씬 짧아서 다른 테마를 짐작하는 데 쓰지 않음
  const usual = median(out.filter(x => x.theme !== 'tutorial').flatMap(x => x.mids));
  for (const x of out) {
    const fill = x.mids.length ? median(x.mids) : x.theme === 'tutorial' ? null : usual;
    x.sec = x.known === x.total || fill !== null ? sum(x.mids) + (x.total - x.known) * (fill || 0) : null;
  }
  return { themes: out, known: sum(out.map(x => x.known)), total: sum(out.map(x => x.total)),
    sec: out.every(x => x.sec !== null) ? sum(out.map(x => x.sec)) : null };
}

// 테마마다 거기까지 가 본 기기 수. 뒤 테마를 한 기기는 앞 테마도 지나간 것으로 봄 (게임이 순서대로 열려서)
export function reached(rows, themes) {
  const far = [...groupBy(rows.filter(r => r.mode === 'stage'), r => r.uid).values()]
    .map(l => Math.max(...l.map(r => themes.indexOf(r.level.split('_')[0]))));
  return themes.map((theme, i) => ({ theme, devices: far.filter(n => n >= i).length }));
}

// 기기마다 마지막으로 한 판. since 날짜 뒤로 기록이 없으면 그만둔 것(gone)으로 봄
export function lastPlaces(rows, since) {
  const last = [...groupBy(rows, r => r.uid).values()].map(l => l.reduce((a, b) => (b.t > a.t ? b : a)));
  return [...groupBy(last, r => (r.mode === 'stage' ? r.level : 'challenge'))].map(([level, l]) => ({
    level, gone: l.filter(r => r.day < since).length, recent: l.filter(r => r.day >= since).length, unsolved: l.filter(r => !won(r)).length,
  })).sort((a, b) => b.gone - a.gone || b.recent - a.recent);
}

// 한 판에서 자주 잘못 놓는 도미노. 실패한 배치에 있는데 정답(sol)이나 실제로 깬 배치에는 없는 것만 세요.
// 한 기록에서 여러 번 틀려도 1번. 같은 칸이면 가장 많이 나온 방향 하나만, 두 번 이상 나온 것만 돌려줘요.
export function wrongPieces(rows, sol) {
  const right = new Set([...sol, ...rows.filter(r => r.result === 'clear').flatMap(r => r.last)]);
  const seen = new Map();
  for (const r of rows) {
    for (const p of new Set([...(r.tries[0] === 'fail' ? r.first : []), ...r.failed])) {
      if (right.has(p)) continue;
      if (!seen.has(p)) seen.set(p, []);
      seen.get(p).push(r.uid);
    }
  }
  const cells = new Set(), cell = p => p.split(',').slice(0, 2).join();
  return [...seen].map(([piece, uids]) => ({ piece, n: uids.length, devices: new Set(uids).size }))
    .filter(x => x.n > 1).sort((a, b) => b.devices - a.devices || b.n - a.n)
    .filter(x => !cells.has(cell(x.piece)) && cells.add(cell(x.piece)));
}

// 도전마다 어디까지 갔나: 같은 run_id 가운데 가장 큰 단계
export function runDepths(rows) {
  return [...groupBy(rows.filter(r => r.run), r => r.run).values()].map(l => Math.max(...l.map(r => r.stage)));
}

export function byRelic(rows) {
  const m = new Map();
  for (const r of rows) for (const k of new Set(r.relics)) { if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return [...m].map(([relic, list]) => ({ relic, n: list.length, clear: list.filter(won).length / list.length }))
    .sort((a, b) => b.clear - a.clear);
}
