import { squeeze } from "./woff";

/** Some programs, such as unzip on a Mac, read other letters than A to Z in a name only if the zip says that it was made by Unix. That goes with a file mode: everybody may read, the owner may write. */
const UNIX = 3 << 8, FILE_MODE = 0o100644 << 16;
/** Puts files into a zip. A slash in a name makes a folder. */
export async function zip(files: { name: string; bytes: Uint8Array }[]): Promise<Uint8Array<ArrayBuffer>> {
  const now = new Date(), time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts: Uint8Array[] = [], list: Uint8Array[] = [];
  let at = 0;
  for (const { name, bytes } of files) {
    const body = await squeeze(bytes, "deflate-raw"), title = new TextEncoder().encode(name), PLAIN = 0, DEFLATED = 8, VERSION = 20, UTF8_NAME = 1 << 11;
    const about = [[2, VERSION], [2, UTF8_NAME], [2, body === bytes ? PLAIN : DEFLATED], [2, time], [2, date], [4, crc32(bytes)], [4, body.length], [4, bytes.length], [2, title.length], [2, 0]];
    parts.push(low([[4, 0x04034b50], ...about]), title, body);
    list.push(low([[4, 0x02014b50], [2, UNIX | VERSION], ...about, [2, 0], [2, 0], [2, 0], [4, FILE_MODE], [4, at]]), title);
    at += 30 + title.length + body.length;
  }
  const size = list.reduce((n, p) => n + p.length, 0);
  return new Uint8Array(await new Blob([...parts, ...list, low([[4, 0x06054b50], [4, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])] as BlobPart[]).arrayBuffer());
}

/** Numbers with their size in bytes, lowest byte first, as zip files have them. */
const low = (fields: number[][]) => Uint8Array.from(fields.flatMap(([size, value]) => Array.from({ length: size }, (_, i) => value >>> (8 * i))));

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(bytes: Uint8Array): number {
  let c = -1;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}
