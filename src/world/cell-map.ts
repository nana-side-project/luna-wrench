// A map of small numbers, one for each cell of the plain, as short text for the storage: runs of equal cells, each a number
// (length * 2^bits + value) in groups of seven bits, all of it in base64. Pure.

/** Values above 2^bits - 1 are written as that. */
export function encodeCells(map: Uint8Array, bits: number): string {
  const top = 2 ** bits - 1;
  let s = '';
  for (let k = 0; k < map.length; ) {
    const v = Math.min(top, map[k]!);
    let n = 1;
    while (k + n < map.length && Math.min(top, map[k + n]!) === v) n++;
    if (k + n === map.length && v === 0) break; // the untouched rest goes without saying
    for (let q = n * (top + 1) + v; ; q = Math.floor(q / 128)) {
      s += String.fromCharCode((q % 128) | (q >= 128 ? 128 : 0));
      if (q < 128) break;
    }
    k += n;
  }
  return btoa(s);
}
/** False, and an empty map, when the text is no such map. */
export function decodeCells(text: string, map: Uint8Array, bits: number): boolean {
  const base = 2 ** bits;
  map.fill(0);
  try {
    const s = atob(text);
    let k = 0, q = 0, f = 1;
    for (let i = 0; i < s.length; i++) {
      const b = s.charCodeAt(i);
      q += (b & 127) * f;
      if (b & 128) {
        f *= 128;
        if (f > 2 ** 28) throw new Error('no number');
        continue;
      }
      const n = Math.floor(q / base);
      if (!n || k + n > map.length) throw new Error('too long');
      map.fill(q % base, k, k + n);
      k += n;
      q = 0;
      f = 1;
    }
    if (f !== 1) throw new Error('cut off');
    return true;
  } catch {
    map.fill(0);
    return false;
  }
}
