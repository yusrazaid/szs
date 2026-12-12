/**
 * EXIF/metadata stripping — pure TypeScript, zero dependencies (Workers-safe).
 * Student privacy requirement: GPS/EXIF must NEVER survive an upload.
 *
 * FAIL-CLOSED design (review hardening, 2026-12-12):
 * - JPEG: APPn/COM segments removed before SOS; any APPn/COM appearing AFTER
 *   SOS (crafted/concatenated files) truncates the tail; a final signature
 *   scan rejects the file if Exif/XMP markers still remain.
 * - PNG: metadata + private chunks removed; a walk that never reaches IEND
 *   (malformed/truncated) is rejected, not passed through.
 * - WebP: EXIF/XMP chunks removed; any chunk size overrunning the buffer
 *   (malformed) is rejected — never return the original bytes on error.
 * - stripImageMetadata returns null when it cannot guarantee a clean file;
 *   upload paths MUST reject null.
 */

const EXIF_SIG = 'Exif\0\0';
const XMP_SIG = 'http://ns.adobe.com/xap/1.0/';

export type SupportedImageMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

export function detectImageMime(b: Uint8Array): SupportedImageMime | null {
  if (looksLikeJpeg(b)) return 'image/jpeg';
  if (looksLikePng(b)) return 'image/png';
  if (looksLikeWebp(b)) return 'image/webp';
  if (looksLikeGif(b)) return 'image/gif';
  return null;
}

export function stripImageMetadata(bytes: Uint8Array, _contentType = ''): Uint8Array | null {
  const mime = detectImageMime(bytes);
  let out: Uint8Array | null;
  if (mime === 'image/jpeg') out = stripJpeg(bytes);
  else if (mime === 'image/png') out = stripPng(bytes);
  else if (mime === 'image/webp') out = stripWebp(bytes);
  else if (mime === 'image/gif') out = stripGif(bytes);
  else return null; // fail closed on non-image or unknown/polyglot payloads
  if (!out) return null;
  // Belt-and-braces: reject if any known metadata signature survived.
  if (containsMetadataSignature(out)) return null;
  return out;
}

function containsMetadataSignature(bytes: Uint8Array): boolean {
  const text = new TextDecoder('latin1').decode(bytes);
  return text.includes(EXIF_SIG) || text.includes(XMP_SIG);
}

function looksLikeJpeg(b: Uint8Array): boolean {
  return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}
function looksLikePng(b: Uint8Array): boolean {
  return (
    b.length > 8 &&
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
  );
}
function looksLikeWebp(b: Uint8Array): boolean {
  return (
    b.length > 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && // RIFF
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50   // WEBP
  );
}
function looksLikeGif(b: Uint8Array): boolean {
  return (
    b.length >= 14 &&
    b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 && // GIF8
    (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61                    // 7a | 9a
  );
}

/**
 * JPEG: walk segments from SOI; drop APPn (0xE0–0xEF) and COM (0xFE).
 * After SOS, entropy data is copied but ANY APPn/COM marker encountered in the
 * tail truncates the file there (crafted post-scan metadata) and appends EOI.
 * Returns null if the structure is malformed beyond repair.
 */
export function stripJpeg(bytes: Uint8Array): Uint8Array | null {
  if (!looksLikeJpeg(bytes)) return null;
  const out: number[] = [0xff, 0xd8];
  let i = 2;
  let sawEoi = false;
  while (i < bytes.length - 1) {
    if (bytes[i] !== 0xff) { i++; continue; }
    const marker = bytes[i + 1];
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      out.push(0xff, marker);
      i += 2;
      if (marker === 0xd9) { sawEoi = true; break; }
      continue;
    }
    if (i + 3 >= bytes.length) return null; // truncated segment header
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (len < 2 || i + 2 + len > bytes.length) return null; // malformed length
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const isCom = marker === 0xfe;
    if (!isApp && !isCom) {
      for (let k = i; k < i + 2 + len; k++) out.push(bytes[k]);
    }
    i += 2 + len;
    if (marker === 0xda) {
      // SOS: copy entropy data, but inspect every marker-looking pair.
      while (i < bytes.length) {
        if (bytes[i] === 0xff && i + 1 < bytes.length) {
          const m2 = bytes[i + 1];
          if (m2 === 0xd9) { out.push(0xff, 0xd9); sawEoi = true; i += 2; break; }
          if ((m2 >= 0xe0 && m2 <= 0xef) || m2 === 0xfe) {
            // Metadata marker inside/after scan data — truncate fail-closed.
            out.push(0xff, 0xd9);
            sawEoi = true;
            break;
          }
          if (m2 === 0x00 || (m2 >= 0xd0 && m2 <= 0xd7)) {
            out.push(0xff, m2); i += 2; continue; // stuffed byte / restart marker
          }
        }
        out.push(bytes[i]); i++;
      }
      break;
    }
  }
  if (!sawEoi) out.push(0xff, 0xd9); // normalise termination
  return new Uint8Array(out);
}

/**
 * PNG: walk chunks; drop metadata/private chunks. Reject (null) if the walk
 * cannot complete through IEND — never pass through a partially-walked file.
 */
export function stripPng(bytes: Uint8Array): Uint8Array | null {
  if (!looksLikePng(bytes)) return null;
  const DROP = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME']);
  const parts: Uint8Array[] = [bytes.subarray(0, 8)];
  let i = 8;
  let sawIend = false;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  while (i + 8 <= bytes.length) {
    const len = dv.getUint32(i);
    const type = String.fromCharCode(bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]);
    const total = 12 + len;
    if (len > 0x7fffffff || i + total > bytes.length) return null; // malformed
    const isPrivate = type[0] >= 'a' && type[0] <= 'z';
    if (!DROP.has(type) && !isPrivate) parts.push(bytes.subarray(i, i + total));
    i += total;
    if (type === 'IEND') { sawIend = true; break; }
  }
  if (!sawIend) return null;
  const totalLen = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(totalLen);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

/**
 * WebP (RIFF): drop EXIF/XMP chunks; rebuild with corrected size.
 * Any malformed/overrunning chunk → null (fail-closed, never original bytes).
 */
export function stripWebp(bytes: Uint8Array): Uint8Array | null {
  if (!looksLikeWebp(bytes)) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const declared = dv.getUint32(4, true);
  if (declared + 8 > bytes.length) return null; // RIFF size overruns buffer
  const chunks: Uint8Array[] = [];
  let i = 12;
  let changed = false;
  while (i + 8 <= bytes.length) {
    const fourcc = String.fromCharCode(bytes[i], bytes[i + 1], bytes[i + 2], bytes[i + 3]);
    const size = dv.getUint32(i + 4, true);
    const padded = size + (size % 2);
    if (size > 0x7fffffff || i + 8 + padded > bytes.length) return null; // malformed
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
  out.set(bytes.subarray(0, 8));
  out.set([0x57, 0x45, 0x42, 0x50], 8);
  new DataView(out.buffer).setUint32(4, 4 + payloadLen, true);
  let off = 12;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

/**
 * GIF87a/89a: drop Comment Extensions (0xFE) and Application Extensions (0xFF)
 * such as XMP DataXMP, keeping NETSCAPE2.0 / ANIMEXTS1.0 loop control.
 * Fails closed (null) on truncated/malformed blocks or missing 0x3B trailer.
 */
export function stripGif(bytes: Uint8Array): Uint8Array | null {
  if (!looksLikeGif(bytes)) return null;
  const parts: Uint8Array[] = [];
  let i = 13; // 6-byte header + 7-byte Logical Screen Descriptor
  if ((bytes[10] & 0x80) !== 0) {
    i += 3 * (1 << ((bytes[10] & 0x07) + 1));
  }
  if (i > bytes.length) return null;
  parts.push(bytes.subarray(0, i));

  let sawTrailer = false;
  while (i < bytes.length) {
    const sep = bytes[i];
    if (sep === 0x3b) {
      parts.push(bytes.subarray(i, i + 1));
      sawTrailer = true;
      break;
    }
    if (sep === 0x2c) {
      // Image Descriptor (10 bytes) + optional LCT + LZW min code size (1 byte) + sub-blocks
      if (i + 10 > bytes.length) return null;
      let pos = i + 10;
      if ((bytes[i + 9] & 0x80) !== 0) {
        pos += 3 * (1 << ((bytes[i + 9] & 0x07) + 1));
      }
      if (pos + 1 > bytes.length) return null;
      pos += 1; // LZW minimum code size
      let terminated = false;
      while (pos < bytes.length) {
        const len = bytes[pos++];
        if (len === 0) { terminated = true; break; }
        if (pos + len > bytes.length) return null;
        pos += len;
      }
      if (!terminated) return null;
      parts.push(bytes.subarray(i, pos));
      i = pos;
      continue;
    }
    if (sep === 0x21) {
      if (i + 3 > bytes.length) return null;
      const label = bytes[i + 1];
      let pos = i + 2;
      let terminated = false;
      while (pos < bytes.length) {
        const len = bytes[pos++];
        if (len === 0) { terminated = true; break; }
        if (pos + len > bytes.length) return null;
        pos += len;
      }
      if (!terminated) return null;
      let keep = label === 0xf9 || label === 0x01;
      if (label === 0xff && bytes[i + 2] === 11 && i + 14 <= pos) {
        const appId = String.fromCharCode(...bytes.subarray(i + 3, i + 14));
        if (appId === 'NETSCAPE2.0' || appId === 'ANIMEXTS1.0') keep = true;
      }
      if (keep) parts.push(bytes.subarray(i, pos));
      i = pos;
      continue;
    }
    return null;
  }

  if (!sawTrailer) return null;
  const totalLen = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(totalLen);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}
