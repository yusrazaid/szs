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

export function stripImageMetadata(bytes: Uint8Array, contentType: string): Uint8Array | null {
  const ct = contentType.toLowerCase();
  let out: Uint8Array | null;
  if (ct.includes('jpeg') || ct.includes('jpg') || looksLikeJpeg(bytes)) out = stripJpeg(bytes);
  else if (ct.includes('png') || looksLikePng(bytes)) out = stripPng(bytes);
  else if (ct.includes('webp') || looksLikeWebp(bytes)) out = stripWebp(bytes);
  else return bytes; // non-image (PDFs handled by policy review, not stripping)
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
