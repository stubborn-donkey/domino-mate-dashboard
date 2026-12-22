// 차트 그리기. 계산이 끝난 숫자를 받아서 그림으로만 바꿔요.
import { h, s, tip } from './ui.js';

const FEW = 5;   // 기록이 이보다 적으면 흐리게 (우연일 수 있어서)

// 차트 한 장: 제목 + 설명 + 그림 + "표로 보기"
export function card(title, note, body, table) {
  return h('section', { class: 'card' }, h('h2', {}, title), h('p', { class: 'note' }, note), body,
    table && table.rows.length ? h('details', {}, h('summary', {}, '표로 보기'), h('div', { class: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, table.head.map(x => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, table.rows.map(r => h('tr', {}, r.map(x => h('td', {}, String(x)))))))))
      : null);
}

export const empty = () => h('p', { class: 'note' }, '이 조건에 맞는 기록이 없어요');

const legend = list => h('div', { class: 'legend' }, list.map(x => h('span', {}, h('i', { style: `background:${x.color}` }), x.name)));
const nameOf = r => h('span', { class: 'name' }, r.name, r.sub ? h('small', {}, r.sub) : null);
const line = (r, onPick, track) => tip(
  h(onPick ? 'button' : 'div', { class: 'bar' + (r.n < FEW ? ' few' : ''), tabindex: onPick ? null : 0, onclick: onPick ? () => onPick(r) : null, 'aria-label': r.tip }, nameOf(r), track), r.tip);

// 가로 막대. rows: { name, sub, n, tip, values:[숫자…] }, series: [{ name, color }]
export function bars(rows, { series, max, format, onPick }) {
  if (!rows.length) return empty();
  const top = max || Math.max(...rows.flatMap(r => r.values.map(v => v || 0))) || 1;
  return h('div', {}, series.length > 1 ? legend(series) : null, h('div', { class: 'bars' }, rows.map(r =>
    line(r, onPick, h('span', { class: 'track' + (series.length > 1 ? ' pair' : '') }, r.values.map((v, i) =>
      h('span', { class: 'fill' }, h('i', { style: `width:${(v || 0) / top * 100}%;background:${series[i].color}` }), h('em', {}, format(v)))))))));
}

// 비율을 쌓은 막대 (별 개수)
export function stacks(rows, { series, onPick }) {
  if (!rows.length) return empty();
  return h('div', {}, legend(series), h('div', { class: 'bars' }, rows.map(r =>
    line(r, onPick, h('span', { class: 'stack' }, r.values.map((v, i) => (v ? h('i', { style: `flex:${v} 0 0;background:${series[i].color}` }) : null)))))));
}

// 눈금을 1, 2, 5, 10 … 처럼 깔끔한 숫자로
function ticks(max, whole) {
  if (max <= 0) return [0, 1];
  const raw = max / 4, p = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 5, 10].map(x => x * p).find(x => x >= raw);
  if (whole) step = Math.max(1, step);
  const out = [];
  for (let v = 0; v < max + step * 0.999; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

// 세로로 그리는 두 그림이 함께 쓰는 틀. 폰에서는 폭을 좁게 잡아 글자가 작아지지 않게 해요.
function frame(n, max, format, whole, label, half) {
  const wide = document.documentElement.clientWidth;
  const W = wide < 860 ? Math.max(290, wide - 58) : half ? 500 : 1020, H = half ? 190 : 220;
  const L = 46, R = 14, T = 20, B = 28;
  const ys = ticks(max, whole), top = ys[ys.length - 1];
  const y = v => T + (H - T - B) * (1 - v / top);
  const slot = (W - L - R) / n;
  const svg = s('svg', { class: 'plot', viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': label },
    ys.map(v => [s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: 'var(--line)' }), s('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, format(v))]));
  const every = Math.ceil(n / Math.floor((W - L - R) / 48));   // 글자가 겹치지 않게 건너뛰기
  return { svg, y, slot, W, H, L, T, B, every, x: i => L + slot * (i + 0.5) };
}
const hit = (f, i, text) => tip(s('rect', { class: 'hit', x: f.L + f.slot * i, y: f.T, width: f.slot, height: f.H - f.T - f.B, tabindex: 0, 'aria-label': text }), text);

// 날짜 선 그래프. points: { name, value, tip }
export function lineChart(points, { format, label, half }) {
  if (!points.length) return empty();
  const f = frame(points.length, Math.max(...points.map(p => p.value)), format, true, label, half);
  const last = points.length - 1;
  const path = points.map((p, i) => `${f.x(i)},${f.y(p.value)}`).join(' ');
  f.svg.append(
    s('polygon', { points: `${f.x(0)},${f.y(0)} ${path} ${f.x(last)},${f.y(0)}`, fill: 'var(--blue)', 'fill-opacity': 0.12 }),
    s('polyline', { points: path, fill: 'none', stroke: 'var(--blue)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
    s('circle', { cx: f.x(last), cy: f.y(points[last].value), r: 4, fill: 'var(--blue)', stroke: 'var(--card)', 'stroke-width': 2 }),
    ...points.map((p, i) => ((last - i) % f.every ? null : s('text', { x: f.x(i), y: f.H - 8, 'text-anchor': 'middle' }, p.name))).filter(Boolean),
    ...points.map((p, i) => hit(f, i, p.tip)));
  return f.svg;
}

// 세로 막대 (단계별). points: { name, value, tip }
export function columns(points, { format, label, whole, half, color = 'var(--blue)' }) {
  if (!points.length) return empty();
  const f = frame(points.length, Math.max(...points.map(p => p.value || 0)), format, whole, label, half);
  const w = Math.min(24, f.slot - 2), base = f.y(0);
  points.forEach((p, i) => {
    const x = f.x(i) - w / 2, y0 = f.y(p.value || 0), r = Math.min(4, w / 2, base - y0);
    if (p.value) f.svg.append(s('path', { d: `M${x} ${base}V${y0 + r}Q${x} ${y0} ${x + r} ${y0}H${x + w - r}Q${x + w} ${y0} ${x + w} ${y0 + r}V${base}Z`, fill: color, 'fill-opacity': p.n < FEW ? 0.4 : 1 }));
    if (i % f.every === 0) f.svg.append(s('text', { x: f.x(i), y: f.H - 8, 'text-anchor': 'middle' }, p.name));
    f.svg.append(hit(f, i, p.tip));
  });
  return f.svg;
}

// 난이도 지도: 칸 하나 = 판 하나, 밝을수록 많이 실패
// rows: [{ name, cells: [{ label, rate, few, tip, level }] }]
const HEAT = ['var(--heat0)', 'var(--heat1)', 'var(--heat2)', 'var(--heat3)', 'var(--heat4)'];
const step = v => Math.min(4, Math.floor(v * 5));
export function heatmap(rows, onPick) {
  const wide = Math.max(...rows.map(r => r.cells.length));
  return h('div', {}, h('div', { class: 'heat', style: `--n:${wide}` }, rows.map(r => [h('b', {}, r.name), h('div', { class: 'cells' }, r.cells.map(c =>
    tip(h('button', { class: 'cell' + (c.rate === null ? ' none' : step(c.rate) > 2 ? ' lit' : '') + (c.few && c.rate !== null ? ' few' : ''), style: c.rate === null ? null : `background:${HEAT[step(c.rate)]}`, 'aria-label': c.tip, onclick: () => onPick(c.level) }, c.label), c.tip)))])),
    h('div', { class: 'heatkey' }, '실패율 0%', h('span', {}, HEAT.map(x => h('i', { style: `background:${x}` }))), '100%', h('span', { class: 'pair' }, h('i', { class: 'cell few' }), '기록 5건 미만'), h('span', { class: 'pair' }, h('i', { class: 'cell none' }), '기록 없음')));
}
