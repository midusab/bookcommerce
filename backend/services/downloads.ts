import crypto from 'node:crypto';
import process from 'node:process';
import { getServerBookById, type ServerBook, type ServerBookFormat } from './catalog.ts';
import {
  findAnyActiveBookEntitlement,
  getOrderById,
  hasPdfExportEntitlement,
} from './ledger.ts';

const RUNTIME_DOWNLOAD_SECRET = crypto.randomBytes(32).toString('hex');
const DOWNLOAD_TOKEN_TTL_MS = 5 * 60 * 1000;

function getSigningSecret(): string {
  return process.env.DOWNLOAD_TOKEN_SECRET?.trim() || RUNTIME_DOWNLOAD_SECRET;
}

export interface SignedDownloadPayload {
  uid: string;
  orderId: string;
  bookId: string;
  format: ServerBookFormat;
  exp: number;
}

export function issueSignedDownloadToken(params: {
  uid: string;
  bookId: string;
  format: ServerBookFormat;
}): { token: string; expiresAtMs: number; entitlementOrderId: string } {
  const entitlement = findAnyActiveBookEntitlement(params.uid, params.bookId);
  if (!entitlement) {
    throw new Error('NO_ENTITLEMENT');
  }

  if (!hasPdfExportEntitlement(params.uid, params.bookId)) {
    throw new Error('PDF_EXPORT_UPGRADE_REQUIRED');
  }

  const expiresAtMs = Date.now() + DOWNLOAD_TOKEN_TTL_MS;
  const payload: SignedDownloadPayload = {
    uid: params.uid,
    orderId: entitlement.orderId,
    bookId: params.bookId,
    format: 'pdf',
    exp: expiresAtMs,
  };

  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  return {
    token: `${encoded}.${sig}`,
    expiresAtMs,
    entitlementOrderId: entitlement.orderId,
  };
}

export function verifySignedDownloadToken(token: string): SignedDownloadPayload {
  const parts = token.split('.');
  if (parts.length !== 2) {
    throw new Error('Invalid download token format.');
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    throw new Error('Invalid download token signature.');
  }

  const payload = JSON.parse(
    Buffer.from(encoded, 'base64url').toString('utf8')
  ) as SignedDownloadPayload;

  if (!payload.uid || !payload.bookId || !payload.format || !payload.exp) {
    throw new Error('Incomplete download token.');
  }
  if (Date.now() > payload.exp) {
    throw new Error('Download link expired. Request a new download from My Library.');
  }

  if (!hasPdfExportEntitlement(payload.uid, payload.bookId)) {
    throw new Error('External PDF export license is not active for this title.');
  }

  return payload;
}

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, (ch) => {
      if (ch === '—' || ch === '–') return '-';
      if (ch === '“' || ch === '”') return '"';
      if (ch === '‘' || ch === '’') return "'";
      return ' ';
    })
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapLines(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function buildPdfBuffer(book: ServerBook, orderNumber: string, buyerEmail: string): Buffer {
  const isbn = book.editions.pdf.isbn;
  const commands: string[] = [
    'BT',
    '/F1 10 Tf',
    '56 760 Td',
    `(MELIBRARY PRESS  -  VERIFIED DIGITAL PDF EDITION) Tj`,
    '0 -28 Td',
    '/F2 22 Tf',
    `(${escapePdfText(book.title)}) Tj`,
    '0 -20 Td',
    '/F1 12 Tf',
    `(${escapePdfText(`${book.subtitle}  |  By ${book.author}`)}) Tj`,
    '0 -18 Td',
    '/F1 10 Tf',
    `(ISBN-13: ${escapePdfText(isbn)}  |  Order: ${escapePdfText(orderNumber)}  |  Licensed to: ${escapePdfText(buyerEmail)}) Tj`,
    '0 -28 Td',
    '/F2 13 Tf',
    '(Synopsis) Tj',
    '0 -16 Td',
    '/F1 10 Tf',
  ];

  for (const line of wrapLines(book.description, 84)) {
    commands.push(`(${escapePdfText(line)}) Tj`, '0 -14 Td');
  }

  commands.push('0 -14 Td', '/F2 13 Tf', '(Table of Contents) Tj', '0 -16 Td', '/F1 10 Tf');
  for (const ch of book.tableOfContents) {
    commands.push(`(${escapePdfText(ch)}) Tj`, '0 -14 Td');
  }

  commands.push('0 -14 Td', '/F2 13 Tf', '(Opening Passage) Tj', '0 -16 Td', '/F1 10 Tf');
  for (const line of wrapLines(book.excerpt, 84)) {
    commands.push(`(${escapePdfText(line)}) Tj`, '0 -14 Td');
  }

  commands.push('ET');
  const streamContent = commands.join('\n');
  const streamBytes = Buffer.from(streamContent, 'utf8');

  const chunks: Buffer[] = [];
  const offsets: number[] = [0];
  let byteCount = 0;

  const pushStr = (str: string) => {
    const buf = Buffer.from(str, 'utf8');
    chunks.push(buf);
    byteCount += buf.length;
  };

  pushStr('%PDF-1.4\n');
  const addObj = (id: number, body: string) => {
    offsets[id] = byteCount;
    pushStr(`${id} 0 obj\n${body}\nendobj\n`);
  };

  addObj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  addObj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  addObj(
    3,
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>'
  );
  addObj(
    4,
    `<< /Length ${streamBytes.length} >>\nstream\n${streamContent}\nendstream`
  );
  addObj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  addObj(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>');

  const xrefOffset = byteCount;
  pushStr('xref\n0 7\n0000000000 65535 f \n');
  for (let i = 1; i <= 6; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  return Buffer.concat(chunks);
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function buildStoredZip(files: { path: string; content: string }[]): Buffer {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.path);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  return Buffer.concat([...localParts, ...centralParts, eocd].map((u) => Buffer.from(u)));
}

function buildEpubBuffer(book: ServerBook, orderNumber: string, buyerEmail: string): Buffer {
  const isbn = book.editions.epub.isbn;
  const tocItems = book.tableOfContents.map((ch) => `<li>${escapeXml(ch)}</li>`).join('\n');

  const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;

  const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${escapeXml(isbn)}</dc:identifier>
    <dc:title>${escapeXml(book.title)}</dc:title>
    <dc:creator>${escapeXml(book.author)}</dc:creator>
    <dc:publisher>MeLibrary Press</dc:publisher>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">2026-12-06T00:00:00Z</meta>
  </metadata>
  <manifest>
    <item id="book" href="book.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="book"/>
  </spine>
</package>`;

  const bookXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en">
  <head>
    <title>${escapeXml(book.title)}</title>
  </head>
  <body>
    <p><strong>MeLibrary Press — Verified DRM-Free EPUB Edition</strong></p>
    <h1>${escapeXml(book.title)}</h1>
    <p><em>${escapeXml(book.subtitle)}</em></p>
    <p>By ${escapeXml(book.author)}</p>
    <p>ISBN-13: ${escapeXml(isbn)} · Order ${escapeXml(orderNumber)} · Licensed to ${escapeXml(buyerEmail)}</p>
    <h2>Synopsis</h2>
    <p>${escapeXml(book.description)}</p>
    <h2>Contents</h2><ul>${tocItems}</ul>
    <h2>Opening Excerpt</h2>
    <blockquote><p>${escapeXml(book.excerpt)}</p></blockquote>
  </body>
</html>`;

  return buildStoredZip([
    { path: 'mimetype', content: 'application/epub+zip' },
    { path: 'META-INF/container.xml', content: containerXml },
    { path: 'OEBPS/content.opf', content: contentOpf },
    { path: 'OEBPS/book.xhtml', content: bookXhtml },
  ]);
}

export function buildVerifiedDownloadArtifact(payload: SignedDownloadPayload): {
  filename: string;
  mimeType: string;
  buffer: Buffer;
} {
  const book = getServerBookById(payload.bookId);
  if (!book) {
    throw new Error('Book not found in catalog.');
  }
  const order = getOrderById(payload.orderId);
  const orderNumber = order?.orderNumber || payload.orderId;
  const buyerEmail = order?.customerEmail || 'reader@melibrary';

  if (payload.format === 'pdf') {
    return {
      filename: `${book.id}-melibrary.pdf`,
      mimeType: 'application/pdf',
      buffer: buildPdfBuffer(book, orderNumber, buyerEmail),
    };
  }

  return {
    filename: `${book.id}-melibrary.epub`,
    mimeType: 'application/epub+zip',
    buffer: buildEpubBuffer(book, orderNumber, buyerEmail),
  };
}
