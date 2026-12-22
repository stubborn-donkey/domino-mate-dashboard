// 시험용 가짜 기록 만들기
// 쓰는 법: node tools/make_sample.mjs <export_maps.gd 가 만든 폴더>
// 진짜 맵에 "그럴듯한" 플레이를 지어내요. 실제 플레이 결과가 아니에요.
import fs from 'node:fs';

const dir = process.argv[2];
const stages = JSON.parse(fs.readFileSync(dir + '/stages.json', 'utf8'));
const packs = JSON.parse(fs.readFileSync(dir + '/challenge.json', 'utf8'));

let seed = 20261222;   // 같은 숫자에서 시작하면 언제나 같은 가짜 기록이 나와요
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = a => a[int(0, a.length - 1)];
const two = n => String(n).padStart(2, '0');
const clock = () => `${two(int(9, 23))}:${two(int(0, 59))}:${two(int(0, 59))}`;

// 정답에서 도미노 하나를 돌려 놓은 "실패 배치"
function wrong(sol) {
  const out = [...sol], i = int(0, out.length - 1), p = out[i].split(',');
  p[2] = String((Number(p[2]) + pick([2, 3, 5, 6])) % 8);
  out[i] = p.join(',');
  return out.slice(0, Math.max(1, out.length - int(0, 1)));
}

// 시도 여러 번을 지어내서 기록 한 건의 공통 칸을 채움
function visit(sol, enemies, failChance, quitChance, base) {
  const r = { attempt_sec: [], attempt_results: [], attempt_remaining: [], first_layout: [], last_failed_layout: [], final_layout: [] };
  for (;;) {
    const x = rnd() < quitChance ? 'leave' : rnd() < failChance ? 'fail' : 'clear';
    const layout = x === 'clear' ? sol : x === 'fail' ? wrong(sol) : sol.slice(0, int(0, sol.length - 1));
    r.attempt_results.push(x);
    r.attempt_sec.push(int(base, base * 3));
    r.attempt_remaining.push(x === 'clear' ? 0 : x === 'fail' ? int(1, Math.max(1, enemies - 1)) : enemies);
    if (r.attempt_sec.length === 1) r.first_layout = layout;
    if (x === 'fail') r.last_failed_layout = layout;
    r.final_layout = layout;
    if (x !== 'fail' || r.attempt_sec.length > 14) break;
  }
  const n = r.attempt_sec.length;
  r.result = r.attempt_results[n - 1];
  r.remaining = r.attempt_remaining[n - 1];
  r.retries = n - 1;
  r.first_push_sec = r.attempt_results[0] === 'leave' ? -1 : r.attempt_sec[0];
  r.play_sec = r.attempt_sec.reduce((a, b) => a + b, 0) + n * 4;
  return r;
}

const rows = [];
// 게임에서 깨는 순서대로
const place = l => stages.theme_order.indexOf(l.split('_')[0]) * 100 + Number(l.split('_')[1]);
const order = Object.keys(stages.levels).sort((a, b) => place(a) - place(b));
for (let u = 0; u < 12; u++) {
  const uid = 'sample-device-' + two(u + 1), os = u % 4 === 3 ? 'Web' : 'Android', ver = pick(['0.1.31', '0.1.32']);
  let ago = int(14, 28);
  const reach = int(10, order.length);   // 이 기기가 어디까지 했나
  for (let i = 0; i < reach; i++) {
    const lv = stages.levels[order[i]], nth = Number(order[i].split('_')[1]);
    const tutorial = order[i].startsWith('tutorial');
    const hard = tutorial ? 0.1 + nth * 0.02 : 0.35 + nth * 0.045;
    for (let again = 0; again < 3; again++) {
      const v = visit(lv.board.sol, lv.board.enemies.length, hard, tutorial ? 0.02 : 0.05, tutorial ? 8 : 25);
      const ok = v.attempt_results.includes('clear');
      rows.push({ uid, os, ver, dev: false, mode: 'stage', level: order[i], ago, clock: clock(), draws: 0, hints: 0,
        enemies: lv.board.enemies.length, stars: ok ? 1 + (v.retries === 0) + (rnd() < 0.6) : 0, first_clear: ok, ...v });
      if (rnd() < 0.3 && ago > 0) ago--;
      if (ok) break;
    }
  }
  for (let run = 0; run < int(1, 4); run++) {
    let hp = 5;
    const relics = [], day = int(0, 12), run_id = `sample-run-${u}-${run}`;
    for (let st = 1; st <= 27 && hp > 0; st++) {
      const m = packs[st - 1].plain;
      const sol = m.sol.flat().map(d => `${d.x},${d.y},${d.dir},${d.p.k},${d.p.el}`);
      const v = visit(sol, m.enemies.length, 0.25 + st * 0.02, 0, 20);
      const before = hp;
      if (rnd() < 0.12 + st * 0.015) {   // 다 못 잡고 정산
        const cut = v.attempt_results.length - 1;
        v.attempt_results[cut] = 'fail'; v.result = 'fail';
        v.remaining = v.attempt_remaining[cut] = int(1, Math.min(3, m.enemies.length));
        v.last_failed_layout = v.final_layout = wrong(sol);
        hp = Math.max(0, hp - v.remaining);
      }
      if (st % 3 === 0 && relics.length < 6) { const k = pick(Object.keys(stages.relics)); if (!relics.includes(k)) relics.push(k); }
      rows.push({ uid, os, ver, dev: false, practice: false, mode: 'challenge', level: 'c' + st, stage: st, run_id, ago: day, clock: clock(),
        draws: int(0, 1 + (st >> 3)), hints: rnd() < 0.2 ? 1 : 0, enemies: m.enemies.length, hp: [before, hp], relics: [...relics],
        ...(hp === 0 ? { score: st * 120 + int(0, 90) } : {}), pack: st - 1, ...v });
    }
  }
}
// 오류 기록: 웹으로 한 판 가운데 몇 개에서 멈춘 것으로 지어냄
const stalls = [], web = rows.map((r, i) => ({ r, i })).filter(x => x.r.os === 'Web');
for (let n = 0; n < 34; n++) {
  const { r, i } = pick(web), nth = order.indexOf(r.level);
  const action = pick(['next_level', 'next_level', 'build_board', 'chain', 'push', 'board_tap', 'navigate']);
  const reason = pick(['frame_gap', 'frame_gap', 'frame_gap', 'reload_gap', 'webgl_lost', 'memory_error', 'runtime_error']);
  const move = action === 'next_level', next = r.mode === 'stage' ? order[nth + 1] || r.level : 'c' + (r.stage + 1);
  stalls.push({ uid: r.uid, os: r.os, ver: r.ver, source_ver: r.ver, ago: r.ago, clock: r.clock, reason, mode: r.mode, level: r.level, related_board: 'sample' + i,
    browser: pick(['chrome', 'chrome', 'samsung', 'safari', 'edge']), action: move && r.mode === 'challenge' ? 'next_challenge' : action,
    phase: move ? 'result' : action === 'chain' ? 'anim' : 'place', destination: move ? next : action === 'navigate' ? 'levels' : '',
    gap_ms: reason.endsWith('_gap') ? int(6000, 45000) : 0 });
}
fs.writeFileSync('sample/sample.json', JSON.stringify({ packs: packs.map(p => p.packed), rows, stalls }));
fs.writeFileSync('maps/0.1.31.json', JSON.stringify(stages));
fs.writeFileSync('tests/challenge-map.json', JSON.stringify([packs[1], packs[8], packs[22]]));
console.log(rows.length, '건');
