// 복사하기: 화면에 보이는 내용을 글로 바꿔요. 대화창에 그대로 붙여 넣으면 Claude가 읽고 판단할 수 있어요.
// 기록은 한 줄에 하나씩 JSON(이름과 값을 짝지은 글)으로 적어서, 숫자가 빠지거나 바뀌지 않게 해요.
import { h } from './ui.js';

const MAX_STALLS = 10;    // 한 번에 복사할 오류 수. 너무 길면 폰에서 붙여 넣기 힘들어요
const MAX_MAPS = 5;       // 도전 맵 원본까지 넣을 판 수
const BEFORE = 3;         // 오류 직전에 같은 기기가 한 판을 몇 개까지 넣을지

// 비어 있는 값은 빼서 글을 짧게
const slim = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined && !(Array.isArray(v) && !v.length)));
const line = o => JSON.stringify(slim(o));
// 기기 번호는 앞 네 글자만. 화면에 보이는 이름과 같아요
const shortId = uid => (uid.startsWith('sample-device-') ? uid.slice(-2) : uid.slice(0, 4));

// 판 기록 하나. full 이면 놓은 도미노와 도전 맵까지, 아니면 결과만
export function boardLine(r, mine, full = true) {
  const base = { id: r.id, t: r.t, ver: r.ver, os: r.os, device: shortId(r.uid), mine: mine.has(r.uid) || null, dev: r.dev || null, practice: r.practice || null,
    level: r.level, result: r.result, play_sec: r.play, tries: r.tries.join(' ') };
  if (!full) return line(base);
  return line({ ...base, try_sec: r.trySec, try_left: r.tryLeft, first_push_sec: r.firstPush, enemies: r.enemies, remaining: r.remaining, stars: r.mode === 'stage' ? r.stars : null,
    retries: r.retries, draws: r.draws, hints: r.hints, hp: r.hp, relics: r.relics, score: r.score,
    first_layout: r.first, final_layout: r.last, last_failed_layout: r.failed, map: r.map });
}

export function stallLine(r, mine) {
  return line({ id: r.id, t: r.t, ver: r.ver, os: r.os, browser: r.browser, device: shortId(r.uid), mine: mine.has(r.uid) || null, dev: r.dev || null,
    reason: r.reason, trace: r.trace, level: r.level, phase: r.phase, action: r.action, destination: r.to, gap_sec: r.gap, board: r.board });
}

// 오류 기록들 + 그때 하던 판 + 직전에 한 판. boards 는 모든 판 기록(최근 것부터)
export function stallText(stalls, boards, mine) {
  const known = new Map(boards.map(r => [r.id, r])), used = new Set(), out = [];
  let maps = 0;
  for (const s of stalls.slice(0, MAX_STALLS)) {
    out.push(`오류: ${stallLine(s, mine)}`);
    const now = known.get(s.board);
    if (now && !used.has(now.id)) { out.push(`  하던 판: ${boardLine(maps < MAX_MAPS ? now : { ...now, map: null }, mine)}`); used.add(now.id); if (now.map) maps++; }
    else out.push(now ? `  하던 판: 위에 나온 ${now.id}` : `  하던 판: 기록 없음`);
    const before = boards.filter(r => r.uid === s.uid && r.t <= s.t && r.id !== s.board).slice(0, BEFORE);
    for (const r of before) if (!used.has(r.id)) { out.push(`  직전에 한 판: ${boardLine(r, mine, false)}`); used.add(r.id); }
  }
  if (stalls.length > MAX_STALLS) out.push(`(오류 ${stalls.length}건 가운데 최근 ${MAX_STALLS}건만 적음)`);
  return out.join('\n');
}

// 화면의 숫자 칸과 표를 글로. 그림은 빼고, 카드마다 숨어 있는 "표로 보기"의 내용을 써요
export function cardsText(root) {
  const text = el => el.textContent.trim(), out = [];
  for (const t of root.querySelectorAll('.tile')) out.push(`${text(t.querySelector('span'))}: ${text(t.querySelector('b'))}`);
  for (const c of root.querySelectorAll('.card')) {
    const table = c.querySelector('table');
    if (!table) continue;
    const about = c.querySelector('.wrong b, .playtime b');
    out.push('', `## ${text(c.querySelector('h2'))}${about ? ` (${text(about)})` : ''}`, text(c.querySelector('.note')),
      ...[...table.rows].map(r => [...r.cells].map(text).join(' | ')));
  }
  return out.join('\n');
}

// 맨 위에 붙는 설명. 언제, 어떤 조건으로 본 것인지 알아야 숫자를 바르게 읽을 수 있어요
export const heading = (what, now, sample) => [`[도미노 메이트 대시보드] ${what}`, `복사한 때: ${new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 16).replace('T', ' ')} 한국 시각`,
  `조건: ${now}`, sample ? '주의: 화면 시험용 가짜 기록이에요' : '', ''].filter((x, i) => x || i === 4).join('\n');

// 누르면 make() 가 만든 글을 복사하는 버튼. 브라우저가 막으면 직접 고를 수 있게 글 상자를 보여 줌
export function copyButton(name, make, cls) {
  const button = h('button', { class: cls, onclick: async () => {
    const text = make();
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = '복사했어요. 대화창에 붙여 넣으세요';
      setTimeout(() => { button.textContent = name; }, 3000);
    } catch {
      const box = h('textarea', { class: 'copybox', readonly: true, rows: 8, 'aria-label': '복사할 글' });
      box.value = text;
      button.replaceWith(box);
      box.focus(); box.select();
    }
  } }, name);
  return button;
}
