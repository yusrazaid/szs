/**
 * EXIF/metadata stripping — pure TypeScript, zero dependencies (Workers-safe).
 * Student privacy requirement (Phase 4): GPS/EXIF must never survive an upload.
 *
 * JPEG: removes APP1..APP15 segments (Exif, XMP, Photoshop IRB, ICCP is APP2 —
 *       also removed; colour profile loss is acceptable for web thumbnails).
 * PNG:  removes eXIf, tEXt, iTXt, zTXt, and private chunks; keeps critical chunks.
 * WebP: removes EXIF and XMP chunks from the RIFF container.
 * Other types: returned unchanged (PDFs are not images; documents are handled
 * by policy review, not metadata stripping).
 */

export function stripImageMetadata(bytes: Uint8Array, contentType: string): Uint8Array {
  const ct = contentType.toLowerCase();
  if (ct.includes('jpeg') || ct.includes('jpg') || looksLikeJpeg(bytes)) return stripJpeg(bytes);
  if (ct.includes('png') || looksLikePng(bytes)) return stripPng(bytes);
  if (ct.includes('webp') || looksLikeWebp(bytes)) return stripWebp(bytes);
  return bytes;
}

function looksLikeJpeg(b: Uint8Array): boolean {
  return b.length > 3 && b[0] === 0xff && b[1] === 0xd8;
}
function looksLikePng(b: Uint8Array): boolean {
  return b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
}
function looksLikeWebp(b: Uint8Array): boolean {
  return (
    b.length > 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && // RIFF
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50   // WEBP
  );
}

/** JPEG: walk segments from SOI; drop APPn (0xE0–0xEF) and COM (0xFE); keep the rest. */
export function stripJpeg(bytes: Uint8Array): Uint8Array {
  if (!looksLikeJpeg(bytes)) return bytes;
  const out: number[] = [0xff, 0xd8];
  let i = 2;
  while (i < bytes.length - 1) {
    if (bytes[i] !== 0xff) { i++; continue; }
    const marker = bytes[i + 1];
    // Standalone markers (no length payload)
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      out.push(0xff, marker);
      i += 2;
      if (marker === 0xd9) break; // EOI
      continue;
    }
    if (i + 3 >= bytes.length) break;
    const len = (bytes[i + 2] << 8) | bytes[i + 3]; // includes the 2 length bytes
    if (len < 2 || i + 2 + len > bytes.length) break; // malformed — stop, keep what we have
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const isCom = marker === 0xfe;
    if (!isApp && !isCom) {
      for (let k = i; k < i + 2 + len; k++) out.push(bytes[k]);
    }
    i += 2 + len;
    if (marker === 0xda) {
      // SOS: entropy-coded data follows until EOI — copy verbatim.
      while (i < bytes.length) { out.push(bytes[i]); i++; }
      break;
    }
  }
  return new Uint8Array(out);
}

/** PNG: walk chunks; drop metadata chunks; keep everything else byte-for-byte. */
export function stripPng(bytes: Uint8Array): Uint8Array {
  if (!looksLikePng(bytes)) return bytes;
  const DROP = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME']);
  const parts: Uint8Array[] = [bytes.subarray(0, 8)];
  let i = 8;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  while (i + 8 <= bytes.length) {
    const len = dv.getUint32(i);
    const type = String.fromCharCode(bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]);
    const total = 12 + len; // len(4) + type(4) + data(len) + crc(4)
    if (i + total > bytes.length) break;
    const isPrivate = type[0] >= 'a' && type[0] <= 'z'; // private chunks: drop
    if (!DROP.has(type) && !isPrivate) parts.push(bytes.subarray(i, i + total));
    i += total;
    if (type === 'IEND') break;
  }
  const totalLen = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(totalLen);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

/** WebP (RIFF): drop EXIF/XMP chunks; rebuild container with corrected size. */
export function stripWebp(bytes: Uint8Array): Uint8Array {
  if (!looksLikeWebp(bytes)) return bytes;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: Uint8Array[] = [];
  let i = 12;
  let changed = false;
  while (i + 8 <= bytes.length) {
    const fourcc = String.fromCharCode(bytes[i], bytes[i + 1], bytes[i + 2], bytes[i + 3]);
    const size = dv.getUint32(i + 4, true);
    const padded = size + (size % 2);
    if (i + 8 + padded > bytes.length) break;
    if (fourcc === 'EXIF' || fourcc === 'XMP ') {
      changed = true;
    } else {
      chunks.push(bytes.subarray(i, i + 8 + padded));
    }
    i += 8 + padded;
  }
  if (!changed) return bytes;
  const payloadLen = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(12 + payloadLen);
  out.set(bytes.subarray(0, 8)); // RIFF????
  out.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  const od = new DataView(out.buffer);
  od.setUint32(4, 4 + payloadLen, true);
  let off = 12;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}
