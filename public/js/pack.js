// 사진 여러 장을 한 번에 주고받는 묶음. 요청 수를 아끼려고 쓴다.
// [머리의 길이, 4바이트 LE][머리 JSON: 사진마다 { ..., n: 크기 }][사진들을 이어 붙인 것]
export function pack(items) {
  const head = new TextEncoder().encode(JSON.stringify(items.map(({ img, ...rest }) => ({ ...rest, n: img.byteLength }))));
  const out = new Uint8Array(4 + head.length + items.reduce((sum, p) => sum + p.img.byteLength, 0));
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  let at = 4 + head.length;
  for (const { img } of items) {
    out.set(img, at);
    at += img.byteLength;
  }
  return out;
}

// 모양이 틀리면 null
export function unpack(bytes) {
  try {
    const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true);
    const head = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(4, 4 + size)));
    let at = 4 + size;
    const out = head.map(({ n, ...rest }) => {
      if (!Number.isInteger(n) || n <= 0 || at + n > bytes.byteLength) throw new Error('size');
      return { ...rest, img: bytes.slice(at, at += n) };
    });
    return at === bytes.byteLength ? out : null;
  } catch {
    return null;
  }
}
