// 검사: node tests/run.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { unpackMap } from '../js/variant.js';
import { clean, cleanStall, stuckMove, summary, filterRows, runDepths, byDay, median, byRelic } from '../js/stats.js';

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

// 6) 오류 기록: 난 버전으로 세고, 이상한 글자는 버리고, 도착하지 못한 이동만 고름
const stall = x => cleanStall('id', { name: 'web_stall', schema: 1, uid: 'a', t: '2026-12-23 07:00:00+09:00', reason: 'frame_gap', source_ver: '0.1.36', ver: '0.1.37', level: 'tutorial_1', destination: 'tutorial_2', phase: 'result', gap_ms: 7654, ...x });
assert.deepEqual([stall({}).ver, stall({}).gap, stuckMove(stall({}))], ['0.1.36', 7.654, true]);
assert.equal(stall({ reason: 'x' }), null);
assert.equal(stall({ name: 'board' }), null);
assert.equal(clean('id', { name: 'web_stall', schema: 1 }), null);
assert.deepEqual([stall({ level: '<b>' }).level, stall({ destination: 'a b' }).to], ['', '']);
assert.equal(stuckMove(stall({ destination: 'levels', phase: 'levels' })), false);
assert.equal(stuckMove(stall({ destination: 'tutorial_1' })), false);
assert.equal(filterRows([stall({})], { days: 0, ver: '0.1.36', mine: new Set() }).length, 1);
assert.deepEqual(byDay([stall({})], '2026-12-25').map(d => d.boards), [1, 0, 0]);
console.log('모두 통과');
