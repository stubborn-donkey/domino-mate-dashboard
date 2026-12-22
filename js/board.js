// 맵 그림: 위에서 내려다본 판을 SVG로 그려요.
import { h, s } from './ui.js';

const C = 40;   // 한 칸 크기
// 8방향. 번호는 게임과 같아요: 0→ 1↘ 2↓ 3↙ 4← 5↖ 6↑ 7↗
const DIR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const EL = { '': '#faf0ce', fire: '#ff6b3d', water: '#3aa0ff', elec: '#facb42' };
const EL_NAME = { '': '무속성', fire: '불', water: '물', elec: '전기' };
const FLOOR = ['#4b4757', '#403c4b'];
const TILE = { rock: '#8b8880', water: '#1f5f94', lava: '#a63a1c', wood: '#7a5230', hole: '#101216', puddle: '#4d7391', wire: null, mir: '#5d6470', door: '#6e4d2c', sw: null, lily: '#1f5f94' };
const TILE_NAME = { rock: '바위', water: '물', lava: '용암', wood: '장작', hole: '구멍', puddle: '물웅덩이', wire: '전선', mir: '반사벽', door: '문', sw: '버튼', lily: '연잎' };
const PIECE_NAME = { pawn: '폰', bishop: '비숍', knight: '나이트', rook: '룩', queen: '퀸', king: '킹' };

function tile(t, m, x, y) {
  const px = x * C, py = y * C, cx = px + C / 2, cy = py + C / 2, g = [];
  g.push(s('rect', { x: px, y: py, width: C, height: C, fill: TILE[t] || FLOOR[(x + y) % 2] }));
  const stroke = (d, color, width = 3) => s('path', { d, fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round' });
  if (t === 'rock') g.push(s('rect', { x: px + 4, y: py + 4, width: C - 8, height: C - 8, rx: 8, fill: '#a5a298' }));
  if (t === 'water' || t === 'lava') g.push(stroke(`M${px + 8} ${cy}q6 -7 12 0t12 0`, t === 'water' ? '#5fa8dd' : '#ff9a4d', 2));
  if (t === 'puddle') g.push(s('ellipse', { cx, cy, rx: 13, ry: 8, fill: '#7fb4d8' }));
  if (t === 'wire') g.push(stroke(`M${px + 3} ${cy}H${px + C - 3}M${cx} ${py + 3}V${py + C - 3}`, '#c9a227', 2));
  if (t === 'wood') g.push(stroke(`M${px + 8} ${py + 13}H${px + C - 8}M${px + 8} ${cy}H${px + C - 8}M${px + 8} ${py + 27}H${px + C - 8}`, '#b98350', 4));
  if (t === 'mir') g.push(stroke(m ? `M${px + 7} ${py + 7}L${px + C - 7} ${py + C - 7}` : `M${px + 7} ${py + C - 7}L${px + C - 7} ${py + 7}`, '#d8f0ff', 5));
  if (t === 'door') g.push(stroke(`M${px + 11} ${py + 5}V${py + C - 5}M${cx} ${py + 5}V${py + C - 5}M${px + 29} ${py + 5}V${py + C - 5}`, '#d6a35e', 4));
  if (t === 'sw') g.push(s('rect', { x: px + 9, y: py + 9, width: C - 18, height: C - 18, rx: 4, fill: '#d9a321', stroke: '#fff3c4', 'stroke-width': 2 }));
  if (t === 'lily') g.push(s('circle', { cx, cy, r: 12, fill: '#4e9c4a' }));
  return g;
}

// 말 그림은 게임에서 쓰는 도트 그림 그대로. 몸 색 = 속성 (퀸·킹은 약점 색)
const spriteOf = e => `art/pieces/${e.pc in PIECE_NAME ? e.pc : 'pawn'}_${(['queen', 'king'].includes(e.pc) ? e.weak : e.el) || 'none'}.png`;

function enemy(e, x, y) {
  const px = x * C, py = y * C;
  return [
    s('ellipse', { cx: px + C / 2, cy: py + C - 6, rx: 13, ry: 4, fill: '#000', 'fill-opacity': 0.35 }),
    s('image', { href: spriteOf(e), x: px + 5, y: py + C - 62, width: 30, height: 60, style: 'image-rendering:pixelated' }),
    e.hp > 1 ? s('g', {}, s('rect', { x: px + C - 15, y: py + C - 15, width: 14, height: 14, rx: 3, fill: '#dc3c3d' }), s('text', { x: px + C - 8, y: py + C - 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: '#fff' }, String(e.hp))) : null,
  ];
}

// 도미노: 넘어지는 방향과 직각으로 선 막대 + 넘어지는 쪽 화살표
function domino(d, fixed) {
  const cx = d.x * C + C / 2, cy = d.y * C + C / 2, color = fixed ? '#9aa0ab' : EL[d.el] || EL[''];
  const arrow = (dir, cells) => {
    const [vx, vy] = DIR[dir], len = Math.hypot(vx, vy), ux = vx / len, uy = vy / len;
    const reach = (cells - 0.5) * C * len + 4, ex = cx + ux * reach, ey = cy + uy * reach;
    const d1 = `M${cx} ${cy}L${ex} ${ey}`, d2 = `M${ex} ${ey}l${-ux * 8 - uy * 5} ${-uy * 8 + ux * 5}M${ex} ${ey}l${-ux * 8 + uy * 5} ${-uy * 8 - ux * 5}`;
    return [s('path', { d: d1 + d2, stroke: '#14161b', 'stroke-width': 5, 'stroke-linecap': 'round', fill: 'none' }), s('path', { d: d1 + d2, stroke: color, 'stroke-width': 2.4, 'stroke-linecap': 'round', fill: 'none' })];
  };
  const arrows = d.k === 'split' ? [arrow((d.dir + 7) % 8, 1), arrow((d.dir + 1) % 8, 1)] : [arrow(d.dir, d.k === 'big' ? 2 : 1)];
  return s('g', {}, arrows, s('rect', { x: cx - 5, y: cy - 14, width: 10, height: 28, rx: 2, fill: color, stroke: '#14161b', 'stroke-width': 1.5, transform: `rotate(${d.dir * 45} ${cx} ${cy})` }));
}

// 도미노 하나를 글로: "불, 오른쪽 아래로"
const DIR_NAME = ['오른쪽', '오른쪽 아래', '아래', '왼쪽 아래', '왼쪽', '왼쪽 위', '위', '오른쪽 위'];
export const pieceName = d => `${EL_NAME[d.el]}${d.k === 'big' ? ' 두 칸' : d.k === 'split' ? ' 갈래' : ''}, ${DIR_NAME[d.dir]}로`;

// "3,4,0,big,fire" → { x:3, y:4, dir:0, k:'big', el:'fire' }. 판 밖이거나 이상하면 버림
export function parseLayout(list, board) {
  return list.map(t => {
    const [x, y, dir, k, el = ''] = t.split(',');
    return { x: Number(x), y: Number(y), dir: Number(dir), k, el };
  }).filter(d => Number.isInteger(d.x) && Number.isInteger(d.y) && d.x >= 0 && d.y >= 0 && d.x < board.W && d.y < board.H && DIR[d.dir] && d.k in { n: 1, big: 1, split: 1 } && d.el in EL);
}

// 도전 맵의 말에는 종류(type)만 있어서 이름표(foes)로 모양과 속성을 채움
export function drawBoard(board, layout, foes, small = false) {
  const { W, H } = board;
  if (!(W > 0 && H > 0 && W <= 40 && H <= 40) || board.cells.length !== W * H) throw new Error('맵 크기가 이상해요');
  const svg = s('svg', { viewBox: `0 0 ${W * C} ${H * C}`, role: 'img', 'aria-label': `가로 ${W}칸, 세로 ${H}칸 맵. 놓은 도미노 ${layout.length}개` });
  const tiles = new Set(), els = new Set(), pcs = new Set();
  board.cells.forEach((c, i) => {
    const x = i % W, y = Math.floor(i / W);
    svg.append(...tile(c.t, c.m, x, y));
    if (c.t in TILE) tiles.add(c.t);
    if (c.push) svg.append(s('rect', { x: x * C + 3, y: y * C + 3, width: C - 6, height: C - 6, rx: 4, fill: 'none', stroke: '#7dff9b', 'stroke-width': 2.5, 'stroke-dasharray': '6 4' }));
  });
  for (const b of board.balls) svg.append(s('circle', { cx: b.x * C + C / 2, cy: b.y * C + C / 2, r: 11, fill: '#cfd6e4', stroke: '#14161b', 'stroke-width': 2 }));
  for (const d of board.doms) if (DIR[d.dir]) svg.append(domino({ x: d.x, y: d.y, dir: d.dir, k: d.p.k, el: d.p.el }, true));
  for (const d of layout) { svg.append(domino(d, false)); els.add(d.el); }
  // 말은 키가 커서 윗칸을 살짝 가려요. 위쪽 줄부터 그려야 앞뒤가 맞아요.
  for (const e of [...board.enemies].sort((a, b) => a.y - b.y)) {
    const foe = foes[e.type] || { pc: 'king', el: '' };
    const full = { pc: e.pc || foe.pc, el: e.el ?? e.imm ?? foe.el, weak: e.weak || '', hp: e.hp };
    svg.append(...enemy(full, e.x, e.y).filter(Boolean));
    pcs.add(full.pc); if (!['queen', 'king'].includes(full.pc)) els.add(full.el);
  }
  // 번호표: 자주 하는 오답처럼 아래 목록과 짝을 맞출 때
  for (const d of layout.filter(d => d.mark)) svg.append(s('circle', { cx: d.x * C + 10, cy: d.y * C + 10, r: 9, fill: '#f4ead2', stroke: '#14161b', 'stroke-width': 1.5 }), s('text', { x: d.x * C + 10, y: d.y * C + 14, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#20180f' }, String(d.mark)));
  if (small) return h('div', { class: 'board' }, svg);   // 작은 미리보기는 설명 없이 그림만
  return h('div', {}, h('div', { class: 'board' }, svg), key(tiles, pcs, els, board));
}

// 이 판에 실제로 나온 것만 설명
function key(tiles, pcs, els, board) {
  const icon = (...kids) => s('svg', { viewBox: `0 0 ${C} ${C}`, 'aria-hidden': 'true' }, ...kids);
  const item = (pic, name) => h('span', {}, pic, name);
  const push = s('rect', { x: 3, y: 3, width: C - 6, height: C - 6, rx: 4, fill: '#403c4b', stroke: '#7dff9b', 'stroke-width': 3, 'stroke-dasharray': '6 4' });
  return h('div', { class: 'boardkey' },
    item(icon(push), '밀기 칸'),
    [...tiles].map(t => item(icon(...tile(t, 0, 0, 0)), TILE_NAME[t])),
    [...pcs].map(p => item(s('svg', { viewBox: '-10 -22 60 62', 'aria-hidden': 'true' }, ...enemy({ pc: p, el: '', weak: '', hp: 1 }, 0, 0).filter(Boolean)), (PIECE_NAME[p] || p) + (p === 'queen' || p === 'king' ? ' (몸 색 = 약점)' : ''))),
    [...els].filter(Boolean).map(e => item(icon(s('rect', { width: C, height: C, fill: EL[e] })), EL_NAME[e] + ' 속성')),
    board.doms.length ? item(icon(s('rect', { width: C, height: C, fill: '#9aa0ab' })), '처음부터 있던 도미노') : null,
    board.balls.length ? item(icon(s('circle', { cx: 20, cy: 20, r: 14, fill: '#cfd6e4' })), '구슬') : null);
}
