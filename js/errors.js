// 탭 4: 오류. 게임이 멈추거나 꺼진 기록(web_stall)을 종류, 장소, 기기 환경별로 세어서 보여 줘요.
import { h, count, time } from './ui.js';
import { groupBy, byDay, dayString, stuckMove } from './stats.js';
import { card, bars, lineChart } from './charts.js';

// 종류: [이름, 풀이]
const REASON = {
  frame_gap: ['6초 넘게 응답 없음', '화면은 켜져 있는데 게임이 멈춤. 폰 절전일 수도 있음'],
  reload_gap: ['멈춘 뒤 새로고침', '응답이 끊기고 6초 이상 지나 새로고침함. 원인은 모름'],
  webgl_lost: ['그래픽 연결 손실', '화면을 그리는 장치와 연결이 끊김'],
  memory_error: ['메모리 부족', '게임이 쓸 메모리를 더 받지 못함'],
  runtime_error: ['실행 오류', '게임 프로그램이 도중에 멈춤'],
};
const ACTION = {
  boot: '게임 켜기', next_level: '스테이지 들어가기', next_challenge: '다음 도전 단계로', generate: '도전 맵 만들기', build_board: '판 그리기',
  retry: '다시 하기', board_tap: '판 누르기', push: '밀기', chain: '도미노 넘어지는 중', replay: '다시 보기', settle: '결과 계산', navigate: '화면 옮기기',
};
const SCREEN = {
  menu: '시작 화면', intro: '인트로 영상', modes: '모드 고르기', themes: '테마 고르기', levels: '스테이지 고르기',
  place: '도미노 놓는 중', anim: '넘어지는 중', result: '결과창', between: '판 사이', pause: '일시정지', replay: '다시 보기',
};
const BROWSER = { chrome: '크롬', samsung: '삼성 인터넷', safari: '사파리', edge: '엣지', firefox: '파이어폭스', other: '그 밖의 브라우저' };
const name = (list, key) => list[key] || key || '모름';

// "null_function.350ms.2736.4863.2238…" → 시간은 매번 달라서 빼고, 종류와 앞 번호 세 개로 같은 고장인지 봄
export const crashKey = t => { const [kind, , ...calls] = t.split('.'); return [kind, ...calls.slice(0, 3)].join(' '); };

// stalls: 오류 기록, boards: 같은 조건의 판 기록, all: 조건과 상관없는 모든 판 기록
export function errorTab({ stalls, boards, all, shown, label, device, openBoard, copyOne, more }) {
  if (!stalls.length) return h('section', { class: 'card' }, h('h2', {}, '아직 오류 기록이 없어요'),
    h('p', { class: 'note', style: 'margin:6px 0 0' }, '게임이 6초 넘게 멈추거나 그래픽 연결이 끊기면 여기에 나와요. 웹 버전 0.1.36부터 기록하고, 앱(APK)에서는 아직 기록하지 않아요. 위쪽 조건 때문에 안 보일 수도 있어요.'));

  const place = r => (r.level ? label(r.level) : name(SCREEN, r.phase));
  const target = to => SCREEN[to] || label(to);
  const reasons = l => [...groupBy(l, r => r.reason)].sort((a, b) => b[1].length - a[1].length).map(([k, x]) => `${REASON[k][0]} ${x.length}번`).join('\n');
  // 같은 것끼리 세어서 많은 순서로. sub 는 이름 아래 작은 글씨
  const tally = (list, key, sub = () => '') => [...groupBy(list, key)].sort((a, b) => b[1].length - a[1].length)
    .map(([k, l]) => ({ name: k, sub: sub(k), n: l.length, devices: new Set(l.map(r => r.uid)).size, list: l }));
  const chart = (title, note, list, head) => card(title, note,
    bars(list.slice(0, 8).map(x => ({ name: x.name, sub: x.sub, n: 99, values: [x.n], tip: `${x.name}\n${count(x.n)}번, 기기 ${count(x.devices)}대\n${reasons(x.list)}` })), { series: [{ name: '', color: 'var(--fail)' }], format: v => count(v) + '번' }),
    { head: [head, '횟수', '기기'], rows: list.map(x => [x.name, x.n, x.devices]) });

  const kindRows = tally(stalls, r => REASON[r.reason][0]).map(x => ({ ...x, sub: REASON[x.list[0].reason][1] }));
  const moves = stalls.filter(stuckMove);
  const web = groupBy(boards.filter(r => r.os === 'Web'), r => r.ver);   // 많이 한 버전은 오류도 많으니 판 수를 함께 봄
  const vers = tally(stalls, r => r.ver, v => `웹에서 ${count((web.get(v) || []).length)}판`).sort((a, b) => b.name.localeCompare(a.name, 'en', { numeric: true }));
  const days = byDay(stalls, dayString(Date.now())).slice(-30);
  const devices = new Set(stalls.map(r => r.uid)).size, froze = stalls.filter(r => r.reason.endsWith('_gap')).length;
  const known = new Map(all.map(r => [r.id, r]));
  const tile = (piece, k, v) => h('div', { class: 'tile' }, h('img', { src: `art/pieces/${piece}.png`, alt: '' }), h('div', {}, h('span', {}, k), h('b', {}, v)));

  return [
    h('div', { class: 'tiles' }, tile('pawn_fire', '오류 기록', count(stalls.length) + '번'), tile('knight_water', '겪은 기기', count(devices) + '대'),
      tile('rook_none', '게임 멈춤', count(froze) + '번'), tile('queen_elec', '그래픽·메모리', count(stalls.length - froze) + '번')),
    h('p', { class: 'note', style: 'margin-bottom:12px' }, '웹 버전 0.1.36부터의 기록이에요. 탭이 통째로 꺼지면 기록이 안 남을 수 있어서 실제보다 적을 수 있어요.'),
    h('div', { class: 'glance' },
      chart('어떤 문제였나', '게임이 알아챈 신호의 종류', kindRows, '종류'),
      card('하루에 몇 번', '한국 시각 기준, 최근 30일까지', lineChart(days.map(d => ({ name: d.day.slice(5).replace('-', '/'), value: d.boards, tip: `${d.day}\n오류 ${count(d.boards)}번\n기기 ${count(d.devices)}대` })), { format: count, label: '날짜별 오류 수', half: true }),
        { head: ['날짜', '횟수', '기기'], rows: days.map(d => [d.day, d.boards, d.devices]) }),
      chart('마지막으로 있던 곳', '멈추기 직전의 판. 판 밖이었으면 화면 이름', tally(stalls, place), '곳'),
      chart('옮겨 가다 멈춘 곳', '다음 판이나 화면으로 가다가 도착하지 못한 기록만', tally(moves, r => `${place(r)} → ${target(r.to)}`), '어디서 어디로'),
      chart('마지막 조작', '멈추기 직전에 하던 일', tally(stalls, r => name(ACTION, r.action)), '조작'),
      stalls.some(r => r.trace) ? chart('고장 자리', '번호가 같으면 같은 고장이에요', tally(stalls.filter(r => r.trace), r => crashKey(r.trace), () => '게임이 꺼진 순간의 엔진 함수 번호'), '고장 자리') : null,
      chart('브라우저', '기록된 브라우저 종류', tally(stalls, r => name(BROWSER, r.browser)), '브라우저'),
      chart('게임 버전', '오류가 난 버전. 작은 글씨는 그 버전으로 웹에서 한 판 수', vers, '버전')),
    h('section', { class: 'card' }, h('h2', {}, '하나씩 보기'), h('p', { class: 'note' }, '최근 것부터. 누르면 자세히 나와요'),
      stalls.slice(0, shown).map(r => {
        const board = known.get(r.board), fact = (k, v) => h('div', {}, h('span', {}, k), v);
        return h('details', { class: 'stall' },
          h('summary', {}, h('span', {}, h('b', {}, REASON[r.reason][0]), h('small', {}, `${place(r)}${stuckMove(r) ? ' → ' + target(r.to) : ''}, ${name(ACTION, r.action)}`)), h('small', {}, r.t.slice(5, 16))),
          h('p', { class: 'note' }, REASON[r.reason][1]),
          h('div', { class: 'facts' }, fact('마지막 응답', r.t.slice(0, 19)), fact('알아챌 때까지', r.gap ? time(r.gap) : '바로'), fact('화면', name(SCREEN, r.phase)), fact('마지막 조작', name(ACTION, r.action)),
            fact('가려던 곳', r.to ? target(r.to) : '없음'), fact('브라우저', `${name(BROWSER, r.browser)}, ${r.os}`), fact('게임 버전', r.ver), fact('기기', device(r.uid)), r.trace ? fact('고장 자리', r.trace.replaceAll('.', ' ')) : null),
          h('div', { class: 'row' }, copyOne(r), board ? h('button', { onclick: () => openBoard(board) }, '그 판의 기록과 맵 보기') : null));
      }), stalls.length > shown ? h('button', { onclick: more }, '더 보기') : null),
  ];
}
