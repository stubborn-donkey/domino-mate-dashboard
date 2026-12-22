// 화면 조각을 만드는 작은 도우미들

// h('p', { class: 'note' }, '안녕') → <p class="note">안녕</p>
// 글자는 언제나 "글자"로만 넣어요. 기록에 이상한 코드가 섞여 와도 실행되지 않아요.
export function h(tag, attrs = {}, ...kids) {
  return fill(document.createElement(tag), attrs, kids);
}
// 그림(SVG)용
export function s(tag, attrs = {}, ...kids) {
  return fill(document.createElementNS('http://www.w3.org/2000/svg', tag), attrs, kids);
}
function fill(el, attrs, kids) {
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter(k => k !== null && k !== undefined && k !== false));
  return el;
}

// 막대 위에 올리거나(PC) 누르면(폰) 뜨는 설명 상자
export function tip(el, text) {
  const box = () => document.getElementById('tip');
  const show = e => {
    const b = box(), r = el.getBoundingClientRect();
    b.textContent = text; b.hidden = false;
    const x = e.clientX || r.left + r.width / 2, y = e.clientY || r.top;
    b.style.left = Math.max(8, Math.min(innerWidth - b.offsetWidth - 8, x + 12)) + 'px';
    b.style.top = (y - b.offsetHeight - 12 < 8 ? y + 18 : y - b.offsetHeight - 12) + 'px';
  };
  const hide = () => { box().hidden = true; };
  el.addEventListener('pointerenter', show);
  el.addEventListener('pointermove', show);
  el.addEventListener('pointerleave', hide);
  el.addEventListener('focus', show);
  el.addEventListener('blur', hide);
  return el;
}

export const pct = v => (v === null ? '기록 없음' : Math.round(v * 100) + '%');
export const count = v => Math.round(v).toLocaleString('ko-KR');
export const dec = v => (v === null ? '기록 없음' : (Math.round(v * 10) / 10).toLocaleString('ko-KR'));
export function time(sec) {
  if (sec === null) return '기록 없음';
  const v = Math.round(sec);
  if (v < 60) return v + '초';
  if (v < 3600) return Math.floor(v / 60) + '분' + (v % 60 ? ' ' + (v % 60) + '초' : '');
  return Math.floor(v / 3600) + '시간 ' + Math.floor(v % 3600 / 60) + '분';
}
