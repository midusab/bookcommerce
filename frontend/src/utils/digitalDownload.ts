import { getBookById } from '../data/books';
import type { BookFormat } from '../types/bookstore';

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

function buildPdfBlob(bookId: string, title: string, author: string): Blob {
  const book = getBookById(bookId);
  const isbn = book?.editions.pdf.isbn || '';
  const subtitle = book?.subtitle || '';
  const toc = book?.tableOfContents || [];
  const description = book?.description || '';
  const excerpt = book?.excerpt || '';

  const commands: string[] = [
    'BT',
    '/F1 10 Tf',
    '56 760 Td',
    `(MELIBRARY PRESS  -  DIGITAL PDF EDITION) Tj`,
    '0 -28 Td',
    '/F2 22 Tf',
    `(${escapePdfText(title)}) Tj`,
    '0 -20 Td',
    '/F1 12 Tf',
    `(${escapePdfText(subtitle ? `${subtitle}  |  By ${author}` : `By ${author}`)}) Tj`,
  ];

  if (isbn) {
    commands.push('0 -18 Td', '/F1 10 Tf', `(ISBN-13: ${escapePdfText(isbn)}) Tj`);
  }

  commands.push('0 -28 Td', '/F2 13 Tf', '(Synopsis) Tj', '0 -16 Td', '/F1 10 Tf');
  for (const line of wrapLines(description, 84)) {
    commands.push(`(${escapePdfText(line)}) Tj`, '0 -14 Td');
  }

  if (toc.length > 0) {
    commands.push('0 -14 Td', '/F2 13 Tf', '(Table of Contents) Tj', '0 -16 Td', '/F1 10 Tf');
    for (const ch of toc) {
      commands.push(`(${escapePdfText(ch)}) Tj`, '0 -14 Td');
    }
  }

  if (excerpt) {
    commands.push('0 -14 Td', '/F2 13 Tf', '(Opening Passage) Tj', '0 -16 Td', '/F1 10 Tf');
    for (const line of wrapLines(excerpt, 84)) {
      commands.push(`(${escapePdfText(line)}) Tj`, '0 -14 Td');
    }
  }

  commands.push('ET');
  const streamContent = commands.join('\n');

  const encoder = new TextEncoder();
  const parts: string[] = [];
  const offsets: number[] = [0];
  let byteCount = 0;

  const pushChunk = (str: string) => {
    parts.push(str);
    byteCount += encoder.encode(str).length;
  };

  pushChunk('%PDF-1.4\n');

  const addObj = (id: number, body: string) => {
    offsets[id] = byteCount;
    pushChunk(`${id} 0 obj\n${body}\nendobj\n`);
  };

  addObj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  addObj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  addObj(
    3,
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>'
  );
  addObj(
    4,
    `<< /Length ${encoder.encode(streamContent).length} >>\nstream\n${streamContent}\nendstream`
  );
  addObj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  addObj(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>');

  const xrefOffset = byteCount;
  pushChunk('xref\n0 7\n0000000000 65535 f \n');
  for (let i = 1; i <= 6; i++) {
    pushChunk(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushChunk(`trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  return new Blob(parts, { type: 'application/pdf' });
}

function escapeXml(value: string): string {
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

function buildStoredZip(files: { path: string; content: string }[]): Uint8Array {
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
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLength = offset + centralSize + eocd.length;
  const archive = new Uint8Array(totalLength);
  let cursor = 0;
  for (const part of localParts) {
    archive.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    archive.set(part, cursor);
    cursor += part.length;
  }
  archive.set(eocd, cursor);
  return archive;
}

function buildEpubBlob(bookId: string, title: string, author: string): Blob {
  const book = getBookById(bookId);
  const isbn = book?.editions.epub.isbn || bookId;
  const subtitle = book?.subtitle || '';
  const tocItems = (book?.tableOfContents || [])
    .map((ch) => `<li>${escapeXml(ch)}</li>`)
    .join('\n');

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
    <dc:title>${escapeXml(title)}</dc:title>
    <dc:creator>${escapeXml(author)}</dc:creator>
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
    <title>${escapeXml(title)}</title>
  </head>
  <body>
    <p><strong>MeLibrary Press — DRM-Free EPUB Edition</strong></p>
    <h1>${escapeXml(title)}</h1>
    ${subtitle ? `<p><em>${escapeXml(subtitle)}</em></p>` : ''}
    <p>By ${escapeXml(author)}</p>
    <p>ISBN-13: ${escapeXml(isbn)}</p>
    <h2>Synopsis</h2>
    <p>${escapeXml(book?.description || '')}</p>
    ${tocItems ? `<h2>Contents</h2><ul>${tocItems}</ul>` : ''}
    <h2>Opening Excerpt</h2>
    <blockquote><p>${escapeXml(book?.excerpt || '')}</p></blockquote>
  </body>
</html>`;

  const zipBytes = buildStoredZip([
    { path: 'mimetype', content: 'application/epub+zip' },
    { path: 'META-INF/container.xml', content: containerXml },
    { path: 'OEBPS/content.opf', content: contentOpf },
    { path: 'OEBPS/book.xhtml', content: bookXhtml },
  ]);

  const buffer = new ArrayBuffer(zipBytes.byteLength);
  new Uint8Array(buffer).set(zipBytes);
  return new Blob([buffer], { type: 'application/epub+zip' });
}

export function downloadDigitalEdition(
  bookId: string,
  format: BookFormat,
  title: string,
  author: string
): void {
  const safeFormat: BookFormat = format === 'pdf' ? 'pdf' : 'epub';
  const blob =
    safeFormat === 'pdf'
      ? buildPdfBlob(bookId, title, author)
      : buildEpubBlob(bookId, title, author);

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${bookId}-melibrary.${safeFormat}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
