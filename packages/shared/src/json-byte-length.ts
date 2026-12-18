/** UTF-8 length of the JSON (no TextEncoder: this package also runs in React Native). */
export function jsonByteLength(value: unknown): number {
  const json = JSON.stringify(value);
  let n = 0;
  for (let i = 0; i < json.length; i++) {
    const c = json.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c < 0xdc00) {
      n += 4; // surrogate pair: one 4-byte character
      i++;
    } else n += 3;
  }
  return n;
}
