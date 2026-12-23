// 검사: node tests/run.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { unpackMap } from '../js/variant.js';
import { stallText } from '../js/copy.js';
import { crashKey } from '../js/errors.js';
import { clean, cleanStall, stuckMove, playTime, reached, lastPlaces, wrongPieces, summary, filterRows, runDepths, byDay, median, byRelic } from '../js/stats.js';

// 1) 도전 맵 풀기: 게임이 압축하기 전 내용과 완전히 같아야 함
const plain = x => JSON.parse(JSON.stringify(x));
for (const p of JSON.parse(fs.readFileSync(new URL('./challenge-map.json', import.meta.url)))) {
  assert.deepEqual(plain((await unpackMap(p.packed)).board), p.plain);
}
await assert.rejects(unpackMap({ codec: 'godot4-deflate', data: 'AAAA' }));
await assert.rejects(unpackMap(null));

// 2) 기록 다듬기
const base = { name: 'board', schema: 2, mode: 'stage', level: 'pond_3', uid: 'a', t: '2026-12-22 23:26:50+09:00', play_sec: 60, dev: false };
const doc = x => clean('id', { ...base, ...x });
assert.equal(doc({ schema: 1 }), null);
assert.equal(doc({ level: '<img src=x>' }), null);
assert.equal(doc({ t: 1735689599 }), null);
assert.equal(doc({ play_sec: -5 }), null);

// 3) 문서의 예시: 깬 뒤 다시 하다 나간 방문도 "깬 것", 실패율 = 2 / 3
const ex = doc({ result: 'leave', attempt_results: ['fail', 'fail', 'clear', 'giveup', 'leave'], stars: 2 });
let s = summary([ex]);
assert.equal(s.quitRate, 0);
assert.equal(s.failRate, 2 / 3);
assert.deepEqual(s.stars, [0, 0, 1, 0]);
// 한 번도 안 민 기록만 있으면 실패율은 0%가 아니라 "모름"
assert.equal(summary([doc({ attempt_results: ['leave'] })]).failRate, null);
// 같은 기기가 두 번 와도 기기 수는 1
s = summary([ex, doc({ attempt_results: ['fail', 'leave'] })]);
assert.deepEqual([s.devices, s.clearedDevices, s.quitRate, s.failRate], [1, 1, 0.5, 0.75]);

// 4) 필터: 개발자 모드·연습은 기본으로 뺌
const f = { days: 0, mine: new Set(['a']) };
assert.equal(filterRows([ex, doc({ dev: true })], f).length, 1);
assert.equal(filterRows([ex, doc({ dev: true })], { ...f, extra: true }).length, 2);
assert.equal(filterRows([ex], { ...f, hideMine: true }).length, 0);

// 5) 나머지
assert.equal(median([5, 1, 100]), 5);
assert.equal(median([1, 3]), 2);
assert.deepEqual(byDay([ex, doc({ t: '2026-12-20 10:00:00+09:00' })]).map(d => d.boards), [1, 0, 1]);
const ch = (stage, extra) => clean('i', { ...base, mode: 'challenge', level: 'c' + stage, stage, run_id: 'r', ...extra });
assert.deepEqual(runDepths([ch(1), ch(4), ch(2)]), [4]);
assert.deepEqual(byRelic([ch(1, { relics: ['fire'], attempt_results: ['clear'] }), ch(2, { relics: ['fire'] })]), [{ relic: 'fire', n: 2, clear: 0.5 }]);

// 복사한 글: 다시 읽었을 때 기록과 같아야 하고, 기기 번호 전체는 나가면 안 됨
{
  const uid = 'abcdef0123456789', mine = new Set([uid]);
  const b = doc({ uid, mode: 'challenge', level: 'c3', stage: 3, attempt_results: ['fail'], final_layout: ['1,2,0,n,'], map: { codec: 'godot4-deflate', data: 'AAAA' } });
  const old = { ...doc({ uid, t: '2026-12-22 23:00:00+09:00' }), id: 'old' }, later = { ...old, id: 'later', t: '2026-12-24 00:00:00+09:00' };
  const e = cleanStall('e', { name: 'web_stall', schema: 1, uid, t: '2026-12-23 07:00:00+09:00', reason: 'runtime_error', source_ver: '0.1.42', level: 'c3', phase: 'anim', action: 'settle', related_board: 'id', gap_ms: 0, trace: 'null_function.350ms.2736' });
  const text = stallText([e, e], [later, b, old], mine), json = l => JSON.parse(l.slice(l.indexOf('{')));
  const lines = text.split('\n');
  assert.equal(json(lines[0]).trace, 'null_function.350ms.2736');
  assert.deepEqual([json(lines[1]).final_layout, json(lines[1]).map.data], [['1,2,0,n,'], 'AAAA']);
  assert.ok(lines[2].startsWith('  직전에 한 판') && json(lines[2]).id === 'old');
  assert.ok(!text.includes('later') && !text.includes(uid));
  assert.equal(crashKey(e.trace), 'null_function 2736');
}

// 6) 오류 기록: 난 버전으로 세고, 이상한 글자는 버리고, 도착하지 못한 이동만 고름
const stall = x => cleanStall('id', { name: 'web_stall', schema: 1, uid: 'a', t: '2026-12-23 07:00:00+09:00', reason: 'frame_gap', source_ver: '0.1.36', ver: '0.1.37', level: 'tutorial_1', destination: 'tutorial_2', phase: 'result', gap_ms: 7654, ...x });
assert.deepEqual([stall({}).ver, stall({}).gap, stuckMove(stall({}))], ['0.1.36', 7.654, true]);
assert.deepEqual([stall({}).trace, stall({ trace: 'null_function.350ms.2736' }).trace, stall({ trace: '<b>' }).trace], ['', 'null_function.350ms.2736', '']);
assert.equal(stall({ reason: 'x' }), null);
assert.equal(stall({ name: 'board' }), null);
assert.equal(clean('id', { name: 'web_stall', schema: 1 }), null);
assert.deepEqual([stall({ level: '<b>' }).level, stall({ destination: 'a b' }).to], ['', '']);
assert.equal(stuckMove(stall({ destination: 'levels', phase: 'levels' })), false);
assert.equal(stuckMove(stall({ destination: 'tutorial_1' })), false);
assert.equal(filterRows([stall({})], { days: 0, ver: '0.1.36', mine: new Set() }).length, 1);
assert.deepEqual(byDay([stall({})], '2026-12-25').map(d => d.boards), [1, 0, 0]);

// 7) 플레이타임: 처음 깰 때까지만 세고(100초 + 60초의 절반), 기록 없는 판은 같은 테마 값으로 채움
const pt = playTime([
  doc({ level: 'pond_1', t: '2026-12-22 10:00:00+09:00', play_sec: 100, attempt_results: ['fail', 'leave'], attempt_sec: [40, 50] }),
  doc({ level: 'pond_1', t: '2026-12-22 11:00:00+09:00', play_sec: 60, first_clear: true, attempt_results: ['clear', 'clear'], attempt_sec: [20, 20] }),
  doc({ level: 'pond_1', t: '2026-12-22 12:00:00+09:00', play_sec: 999, attempt_results: ['clear'], attempt_sec: [900] }),
], [{ theme: 'pond', levels: ['pond_1', 'pond_2'] }, { theme: 'lava', levels: ['lava_1'] }]);
assert.deepEqual([pt.themes[0].sec, pt.themes[1].sec, pt.sec, pt.known, pt.total], [260, 130, 390, 1, 3]);
assert.equal(playTime([], [{ theme: 'tutorial', levels: ['tutorial_1'] }]).sec, null);

// 8) 어디까지 가나, 마지막으로 한 판
const seq = [doc({ uid: 'a', level: 'tutorial_3', attempt_results: ['clear'], t: '2026-12-10 10:00:00+09:00' }), doc({ uid: 'a', level: 'pond_1', attempt_results: ['fail'], t: '2026-12-11 10:00:00+09:00' }), doc({ uid: 'b', level: 'tutorial_1', attempt_results: ['clear'], t: '2026-12-20 10:00:00+09:00' })];
assert.deepEqual(reached(seq, ['tutorial', 'normal', 'pond', 'lava']).map(x => x.devices), [2, 1, 1, 0]);
assert.deepEqual(lastPlaces(seq, '2026-12-18'), [{ level: 'pond_1', gone: 1, recent: 0, unsolved: 1 }, { level: 'tutorial_1', gone: 0, recent: 1, unsolved: 0 }]);

// 9) 자주 하는 오답: 정답과 깬 배치에 있는 도미노는 빼고, 같은 칸은 하나만, 두 번 이상만
const bad = (uid, failed) => doc({ uid, attempt_results: ['fail'], first_layout: failed, last_failed_layout: failed });
assert.deepEqual(wrongPieces([bad('a', ['1,1,0,n,', '2,2,2,n,', '5,5,0,n,']), bad('b', ['1,1,0,n,', '2,2,2,n,', '2,2,3,n,', '5,5,0,n,']), bad('b', ['2,2,3,n,', '9,9,0,n,']),
  doc({ result: 'clear', attempt_results: ['clear'], final_layout: ['5,5,0,n,'] })], ['1,1,0,n,']), [{ piece: '2,2,2,n,', n: 2, devices: 2 }]);

// 10) 테스트로 보낸 기록은 평소 집계에서 빠지고, 폰과 배포한 웹 기록은 남음
const usual = { days: 0, mine: new Set() };
const kept = (os, ver) => [filterRows([doc({ os, ver })], usual).length, filterRows([stall({ os, ver })], usual).length];
assert.deepEqual([kept('Linux', '0.1.0'), kept('Web', '0.1.0'), kept('Web', '0.1.36'), kept('Android', '0.1.0')], [[0, 0], [0, 0], [1, 1], [1, 1]]);
console.log('모두 통과');
