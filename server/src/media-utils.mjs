// Media / upload helpers shared by the media, venue and enquiry routes.

const EXT_BY_CONTENT_TYPE = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'application/pdf': 'pdf',
};

const CONTENT_TYPE_BY_EXT = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  pdf: 'application/pdf',
  csv: 'text/csv; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  json: 'application/json; charset=utf-8',
};

export const IMAGE_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/svg+xml',
];
export const VIDEO_CONTENT_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
export const QUOTATION_CONTENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
export const MAX_QUOTATION_BYTES = 15 * 1024 * 1024;

export function normalizeContentType(value) {
  return String(value || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
}

export function extFromContentType(contentType) {
  return EXT_BY_CONTENT_TYPE[normalizeContentType(contentType)] || 'bin';
}

export function contentTypeForKey(key) {
  const ext = String(key || '').split('.').pop().toLowerCase();
  return CONTENT_TYPE_BY_EXT[ext] || 'application/octet-stream';
}

export function mediaUrl(baseUrl, key) {
  if (!key) return null;
  const encoded = String(key)
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `${baseUrl}/uploads/${encoded}`;
}

export function maskEmail(email) {
  const text = String(email || '').trim();
  const at = text.indexOf('@');
  if (at <= 0) return text ? `${text[0]}***` : '';
  const local = text.slice(0, at);
  const domain = text.slice(at + 1);
  if (local.length <= 2) return `${local[0]}***@${domain}`;
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

export function maskName(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Guest';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/** Best-effort intrinsic dimension parser for PNG / JPEG / GIF / WebP / SVG. */
export function imageSize(buffer) {
  try {
    if (!buffer || buffer.length < 10) return null;
    // PNG
    if (buffer.length >= 24 && buffer.readUInt32BE(0) === 0x89504e47) {
      return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
    }
    // GIF
    if (buffer.toString('ascii', 0, 4) === 'GIF8') {
      return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) };
    }
    // JPEG
    if (buffer[0] === 0xff && buffer[1] === 0xd8) {
      let offset = 2;
      while (offset + 9 < buffer.length) {
        if (buffer[offset] !== 0xff) {
          offset += 1;
          continue;
        }
        let marker = buffer[offset + 1];
        while (marker === 0xff && offset + 2 < buffer.length) {
          offset += 1;
          marker = buffer[offset + 1];
        }
        offset += 2;
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
        if (offset + 2 > buffer.length) break;
        const length = buffer.readUInt16BE(offset);
        if (
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf)
        ) {
          const height = buffer.readUInt16BE(offset + 3);
          const width = buffer.readUInt16BE(offset + 5);
          return { width, height };
        }
        offset += length;
      }
      return null;
    }
    // WebP
    if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
      const format = buffer.toString('ascii', 12, 16);
      if (format === 'VP8X' && buffer.length >= 30) {
        const width = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
        const height = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
        return { width, height };
      }
      if (format === 'VP8 ' && buffer.length >= 30) {
        return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
      }
      if (format === 'VP8L' && buffer.length >= 25) {
        const bits = buffer.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
      return null;
    }
    // SVG
    const text = buffer.toString('utf8', 0, Math.min(buffer.length, 4096));
    if (/<svg[\s>]/i.test(text)) {
      const widthMatch = /<svg[^>]*\bwidth\s*=\s*["']?\s*([\d.]+)/i.exec(text);
      const heightMatch = /<svg[^>]*\bheight\s*=\s*["']?\s*([\d.]+)/i.exec(text);
      if (widthMatch && heightMatch) {
        return { width: Math.round(Number(widthMatch[1])), height: Math.round(Number(heightMatch[1])) };
      }
      const viewBox = /viewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)/i.exec(text);
      if (viewBox) {
        return { width: Math.round(Number(viewBox[1])), height: Math.round(Number(viewBox[2])) };
      }
    }
  } catch {
    /* dimension parsing is best-effort */
  }
  return null;
}
