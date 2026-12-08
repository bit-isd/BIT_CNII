/**
 * Content-based file validation for event-material uploads. The extension must be on the allow-list AND
 * the file's leading bytes must match that format. Executables, scripts, HTML, SVG and macro-enabled
 * Office documents are rejected regardless of their name.
 */
export const ALLOWED_TYPES: Record<string, { mime: string; family: 'pdf' | 'ole' | 'ooxml'; ooxmlDir?: string }> = {
  pdf: { mime: 'application/pdf', family: 'pdf' },
  doc: { mime: 'application/msword', family: 'ole' },
  xls: { mime: 'application/vnd.ms-excel', family: 'ole' },
  ppt: { mime: 'application/vnd.ms-powerpoint', family: 'ole' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', family: 'ooxml', ooxmlDir: 'word/' },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', family: 'ooxml', ooxmlDir: 'xl/' },
  pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', family: 'ooxml', ooxmlDir: 'ppt/' },
};

const OLE_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const PDF_MAGIC = Buffer.from('%PDF-');

export type ValidationResult = { ok: true; extension: string; mime: string } | { ok: false; reason: string };

export function extensionOf(filename: string): string {
  const m = /\.([A-Za-z0-9]{1,10})$/.exec(filename);
  return m ? m[1].toLowerCase() : '';
}

export function validateUpload(filename: string, buf: Buffer, allowed: string[]): ValidationResult {
  const ext = extensionOf(filename);
  const type = ALLOWED_TYPES[ext];
  if (!type || !allowed.includes(ext)) {
    return { ok: false, reason: `File type ".${ext || '?'}" is not allowed. Allowed: ${allowed.map((a) => '.' + a).join(', ')}.` };
  }
  if (buf.length < 8) return { ok: false, reason: 'The file is empty or corrupted.' };

  switch (type.family) {
    case 'pdf': {
      // Some generators prefix a few bytes; the header must appear within the first 1 KiB.
      if (buf.subarray(0, 1024).indexOf(PDF_MAGIC) === -1) return mismatch(ext);
      break;
    }
    case 'ole':
      if (!buf.subarray(0, 8).equals(OLE_MAGIC)) return mismatch(ext);
      break;
    case 'ooxml': {
      if (!buf.subarray(0, 4).equals(ZIP_MAGIC)) return mismatch(ext);
      // Zip local-file and central-directory entry names are stored uncompressed.
      if (buf.indexOf('[Content_Types].xml') === -1 || buf.indexOf(type.ooxmlDir!) === -1) return mismatch(ext);
      if (buf.indexOf('vbaProject.bin') !== -1) {
        return { ok: false, reason: 'Macro-enabled documents are not allowed. Save the file without macros and try again.' };
      }
      break;
    }
  }
  return { ok: true, extension: ext, mime: type.mime };
}

function mismatch(ext: string): ValidationResult {
  return { ok: false, reason: `The file content does not match the .${ext} format.` };
}

/** Safe Content-Disposition value (ASCII fallback + RFC 5987 UTF-8 name). */
export function contentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}
