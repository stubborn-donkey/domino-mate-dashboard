// 도전 모드 맵 풀기
//
// 도전 맵은 매번 새로 만들어지기 때문에, 게임이 맵 전체를 기록에 넣어 보내요.
// 크기를 줄이려고 세 겹으로 포장돼 있어서 거꾸로 벗겨야 해요.
//   글자(Base64) → 압축(DEFLATE) → 고도 엔진의 저장 형식(Variant)
//
// 이 파일은 세 겹을 모두 벗겨 평범한 자바스크립트 값으로 돌려줘요.

const MAX_BYTES = 1024 * 1024;   // 풀었을 때 1MB가 넘으면 이상한 기록으로 보고 멈춤
const MAX_DEPTH = 32;

// 고도 저장 형식 읽기. 값마다 앞에 "종류 번호"가 있고 그 뒤에 내용이 이어져요.
export function decodeVariant(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = new TextDecoder();
  let pos = 0;   // 지금 읽는 위치

  const u32 = () => { const v = view.getUint32(pos, true); pos += 4; return v; };
  const readText = () => {
    const n = u32();
    if (n > bytes.length - pos) throw new Error('맵 데이터가 잘렸어요');
    const s = text.decode(bytes.subarray(pos, pos + n));
    pos += n + (4 - n % 4) % 4;   // 글자는 4바이트 단위로 자리를 맞춰 저장돼요
    return s;
  };
  // 배열·사전에 "이 안에는 이런 종류만" 이라는 표시가 있으면 건너뜀
  const skipType = kind => { if (kind === 1) u32(); else if (kind >= 2) readText(); };

  function value(depth) {
    if (depth > MAX_DEPTH) throw new Error('맵 데이터가 너무 깊어요');
    const head = u32();
    const type = head & 0xff;
    const wide = (head >> 16) & 1;   // 1이면 8바이트짜리 큰 숫자
    switch (type) {
      case 0: return null;
      case 1: return u32() !== 0;
      case 2: {
        if (!wide) { const v = view.getInt32(pos, true); pos += 4; return v; }
        const v = Number(view.getBigInt64(pos, true)); pos += 8; return v;
      }
      case 3: {
        if (!wide) { const v = view.getFloat32(pos, true); pos += 4; return v; }
        const v = view.getFloat64(pos, true); pos += 8; return v;
      }
      case 4: case 21: return readText();
      case 6: { const x = view.getInt32(pos, true), y = view.getInt32(pos + 4, true); pos += 8; return { x, y }; }
      case 27: {
        skipType((head >> 16) & 3); skipType((head >> 18) & 3);
        const n = u32() & 0x7fffffff;
        const out = Object.create(null);
        for (let i = 0; i < n; i++) { const k = value(depth + 1); out[String(k)] = value(depth + 1); }
        return out;
      }
      case 28: {
        skipType((head >> 16) & 3);
        const n = u32() & 0x7fffffff;
        const out = [];
        for (let i = 0; i < n; i++) out.push(value(depth + 1));
        return out;
      }
      default: throw new Error('모르는 데이터 종류 ' + type);
    }
  }
  return value(0);
}

// 압축 풀기 (브라우저에 원래 들어 있는 기능). 너무 커지면 중간에 멈춰요.
async function inflate(bytes) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) { await reader.cancel(); throw new Error('맵 데이터가 너무 커요'); }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}

// 기록의 map 칸 → { board, initial_hand, relics }
export async function unpackMap(map) {
  if (!map || map.codec !== 'godot4-deflate' || typeof map.data !== 'string') throw new Error('맵이 없는 기록이에요');
  const packed = Uint8Array.from(atob(map.data), c => c.charCodeAt(0));
  const out = decodeVariant(await inflate(packed));
  if (!out || !out.board || !Array.isArray(out.board.cells)) throw new Error('맵 형식이 달라요');
  return out;
}
