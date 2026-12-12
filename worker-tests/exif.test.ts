import { describe, it, expect } from 'vitest';
import { stripJpeg, stripPng, stripWebp, stripGif, detectImageMime, stripImageMetadata } from '../functions/_lib/exif';

// ---- synthetic JPEG: SOI + APP0(JFIF) + APP1(Exif with "GPS") + COM + SOS + entropy + EOI
function buildJpeg(): Uint8Array {
  const seg = (marker: number, payload: number[]): number[] => {
    const len = payload.length + 2;
    return [0xff, marker, (len >> 8) & 0xff, len & 0xff, ...payload];
  };
  const bytes = [
    0xff, 0xd8,
    ...seg(0xe0, [0x4a, 0x46, 0x49, 0x46, 0x00]), // APP0 JFIF
    ...seg(0xe1, [...new TextEncoder().encode('Exif\0\0GPS-LOCATION-SECRET')]), // APP1 Exif
    ...seg(0xfe, [...new TextEncoder().encode('private comment')]), // COM
    ...seg(0xdb, [0x00, 0x01, 0x02]), // DQT (kept)
    ...seg(0xda, [0x00]), // SOS header
    0x11, 0x22, 0x33, 0xff, 0x00, 0x44, // entropy data (includes stuffed FF)
    0xff, 0xd9, // EOI
  ];
  return new Uint8Array(bytes);
}

describe('stripJpeg', () => {
  it('removes APPn and COM segments, keeps structure + entropy data', () => {
    const out = stripJpeg(buildJpeg())!;
    const text = new TextDecoder().decode(out);
    expect(text).not.toContain('GPS-LOCATION-SECRET');
    expect(text).not.toContain('private comment');
    expect(text).not.toContain('JFIF');
    expect(out[0]).toBe(0xff);
    expect(out[1]).toBe(0xd8);
    expect(out[out.length - 2]).toBe(0xff);
    expect(out[out.length - 1]).toBe(0xd9);
    // DQT marker survives
    const hasDqt = out.some((b, i) => b === 0xff && out[i + 1] === 0xdb);
    expect(hasDqt).toBe(true);
    // entropy bytes survive
    expect(out.some((b, i) => b === 0x11 && out[i + 1] === 0x22 && out[i + 2] === 0x33)).toBe(true);
  });

  it('rejects non-JPEG data (fail closed)', () => {
    const data = new Uint8Array([1, 2, 3]);
    expect(stripJpeg(data)).toBeNull();
  });

  it('truncates APP1/Exif placed AFTER SOS (crafted bypass)', () => {
    // SOI + DQT + SOS + entropy + APP1(GPS) + EOI
    const seg = (marker: number, payload: number[]): number[] => {
      const len = payload.length + 2;
      return [0xff, marker, (len >> 8) & 0xff, len & 0xff, ...payload];
    };
    const bytes = new Uint8Array([
      0xff, 0xd8,
      ...seg(0xdb, [0x00, 0x01]),
      ...seg(0xda, [0x00]),
      0x11, 0x22, 0x33,
      ...seg(0xe1, [...new TextEncoder().encode('Exif\0\0GPS-LAT-53.4025')]),
      0xff, 0xd9,
    ]);
    const out = stripJpeg(bytes)!;
    expect(out).not.toBeNull();
    const text = new TextDecoder().decode(out);
    expect(text).not.toContain('GPS-LAT-53.4025');
    expect(text).not.toContain('Exif');
    // image data preserved, properly terminated
    expect(out.some((b, i) => b === 0x11 && out[i + 1] === 0x22)).toBe(true);
    expect(out[out.length - 2]).toBe(0xff);
    expect(out[out.length - 1]).toBe(0xd9);
    // dispatch-level guarantee
    expect(stripImageMetadata(bytes, 'image/jpeg')).not.toBeNull();
    expect(new TextDecoder().decode(stripImageMetadata(bytes, 'image/jpeg')!)).not.toContain('GPS');
  });

  it('truncates XMP APP1 placed after SOS', () => {
    const seg = (marker: number, payload: number[]): number[] => {
      const len = payload.length + 2;
      return [0xff, marker, (len >> 8) & 0xff, len & 0xff, ...payload];
    };
    const bytes = new Uint8Array([
      0xff, 0xd8,
      ...seg(0xda, [0x00]),
      0x11, 0x22,
      ...seg(0xe1, [...new TextEncoder().encode('http://ns.adobe.com/xap/1.0/\0<xmp>secret</xmp>')]),
      0xff, 0xd9,
    ]);
    const out = stripImageMetadata(bytes, 'image/jpeg');
    expect(out).not.toBeNull();
    expect(new TextDecoder().decode(out!)).not.toContain('ns.adobe.com');
  });
});

// ---- synthetic PNG: signature + IHDR + eXIf + tEXt + IDAT + IEND (CRCs not validated by stripper)
function pngChunk(type: string, data: number[]): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  return out;
}
function buildPng(): Uint8Array {
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const parts = [
    sig,
    pngChunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]),
    pngChunk('eXIf', [...new TextEncoder().encode('GPS-SECRET-EXIF')]),
    pngChunk('tEXt', [...new TextEncoder().encode('Comment\0private text')]),
    pngChunk('IDAT', [0x78, 0x9c, 0x01, 0x02]),
    pngChunk('IEND', []),
  ];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

describe('stripPng', () => {
  it('removes eXIf/tEXt, keeps IHDR/IDAT/IEND', () => {
    const out = stripPng(buildPng())!;
    const text = new TextDecoder().decode(out);
    expect(text).not.toContain('GPS-SECRET-EXIF');
    expect(text).not.toContain('private text');
    expect(text).toContain('IHDR');
    expect(text).toContain('IDAT');
    expect(text).toContain('IEND');
    expect(out.length).toBeLessThan(buildPng().length);
  });
});

// ---- synthetic WebP: RIFF + WEBP + VP8 (dummy) + EXIF
function buildWebp(): Uint8Array {
  const vp8 = new Uint8Array([0x56, 0x50, 0x38, 0x20, 4, 0, 0, 0, 1, 2, 3, 4]); // 'VP8 ' size 4
  const exifPayload = new TextEncoder().encode('GPS-SECRET-WEBP');
  const exif = new Uint8Array(8 + exifPayload.length + (exifPayload.length % 2));
  exif.set([0x45, 0x58, 0x49, 0x46], 0); // 'EXIF'
  new DataView(exif.buffer).setUint32(4, exifPayload.length, true);
  exif.set(exifPayload, 8);
  const payloadLen = vp8.length + exif.length;
  const out = new Uint8Array(12 + payloadLen);
  out.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  new DataView(out.buffer).setUint32(4, 4 + payloadLen, true);
  out.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  out.set(vp8, 12);
  out.set(exif, 12 + vp8.length);
  return out;
}

describe('stripWebp', () => {
  it('removes EXIF chunk and fixes RIFF size', () => {
    const input = buildWebp();
    const out = stripWebp(input)!;
    expect(out).not.toBeNull();
    const text = new TextDecoder().decode(out);
    expect(text).not.toContain('GPS-SECRET-WEBP');
    expect(text).toContain('VP8 ');
    const declared = new DataView(out.buffer, out.byteOffset, out.byteLength).getUint32(4, true);
    expect(declared).toBe(out.length - 8);
  });

  it('REJECTS (null) a malformed file with oversized chunk before EXIF — never fail-open', () => {
    const input = buildWebp();
    // Corrupt the first chunk's size to overrun the buffer
    const corrupted = new Uint8Array(input);
    new DataView(corrupted.buffer).setUint32(12 + 4, 100000, true);
    expect(stripWebp(corrupted)).toBeNull();
    expect(stripImageMetadata(corrupted, 'image/webp')).toBeNull();
  });
});

// ---- synthetic GIF89a: Header + LSD (no GCT) + NETSCAPE2.0 + Comment + XMP + Image + Trailer
function buildGif(): Uint8Array {
  const enc = (s: string) => [...new TextEncoder().encode(s)];
  const commentPayload = enc('GIF-GPS-COMMENT');
  const xmpHeader = enc('XMP DataXMP');
  const xmpPayload = enc('http://ns.adobe.com/xap/1.0/\0secret');
  const netscapeApp = enc('NETSCAPE2.0');
  const bytes = [
    ...enc('GIF89a'),
    1, 0, 1, 0, 0x00, 0, 0, // Logical Screen Descriptor (no GCT)
    0x21, 0xff, 11, ...netscapeApp, 3, 1, 0, 0, 0x00, // NETSCAPE2.0 loop extension
    0x21, 0xfe, commentPayload.length, ...commentPayload, 0x00, // Comment Extension
    0x21, 0xff, 11, ...xmpHeader, xmpPayload.length, ...xmpPayload, 0x00, // XMP App Extension
    0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0x00, // Image Descriptor (no LCT)
    2, // LZW min code size
    2, 0x4c, 0x01, // sub-block
    0x00, // block terminator
    0x3b, // trailer
  ];
  return new Uint8Array(bytes);
}

describe('stripGif', () => {
  it('strips Comment and XMP Application extensions while preserving NETSCAPE2.0 and image data', () => {
    const out = stripGif(buildGif())!;
    expect(out).not.toBeNull();
    const text = new TextDecoder('latin1').decode(out);
    expect(text).not.toContain('GIF-GPS-COMMENT');
    expect(text).not.toContain('XMP DataXMP');
    expect(text).not.toContain('ns.adobe.com');
    expect(text).toContain('NETSCAPE2.0');
    expect(out[out.length - 1]).toBe(0x3b);
  });

  it('rejects truncated GIF missing 0x3B trailer (fail closed)', () => {
    const gif = buildGif();
    expect(stripGif(gif.subarray(0, gif.length - 1))).toBeNull();
  });
});

describe('fail-closed guarantees', () => {
  it('rejects truncated PNG without IEND', () => {
    const png = buildPng();
    const truncated = png.subarray(0, png.length - 12); // cut IEND
    expect(stripPng(truncated)).toBeNull();
  });

  it('stripImageMetadata never returns bytes containing Exif/XMP signatures', () => {
    const jpeg = buildJpeg();
    const out = stripImageMetadata(jpeg, 'image/jpeg')!;
    const text = new TextDecoder('latin1').decode(out);
    expect(text.includes('Exif\0\0')).toBe(false);
    expect(text.includes('http://ns.adobe.com/xap/1.0/')).toBe(false);
  });
});

describe('detectImageMime & stripImageMetadata dispatch', () => {
  it('detects magic bytes and rejects non-images or spoofed content types', () => {
    const jpeg = buildJpeg();
    const png = buildPng();
    const webp = buildWebp();
    const gif = buildGif();
    expect(detectImageMime(jpeg)).toBe('image/jpeg');
    expect(detectImageMime(png)).toBe('image/png');
    expect(detectImageMime(webp)).toBe('image/webp');
    expect(detectImageMime(gif)).toBe('image/gif');

    expect(new TextDecoder().decode(stripImageMetadata(jpeg, 'image/jpeg')!)).not.toContain('GPS-LOCATION-SECRET');
    expect(new TextDecoder().decode(stripImageMetadata(jpeg, 'application/octet-stream')!)).not.toContain('GPS-LOCATION-SECRET');
    expect(new TextDecoder('latin1').decode(stripImageMetadata(gif, 'image/gif')!)).not.toContain('GIF-GPS-COMMENT');

    const pdf = new TextEncoder().encode('%PDF-1.7 not an image');
    const html = new TextEncoder().encode('<html><script>alert(1)</script></html>');
    expect(detectImageMime(pdf)).toBeNull();
    expect(detectImageMime(html)).toBeNull();
    expect(stripImageMetadata(pdf, 'application/pdf')).toBeNull();
    expect(stripImageMetadata(pdf, 'image/gif')).toBeNull();
    expect(stripImageMetadata(html, 'image/jpeg')).toBeNull();
  });
});
