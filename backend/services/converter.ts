import zlib from 'node:zlib';
import { buildStoredZip, escapeXml } from './downloads.ts';

function decodePdfLiteralString(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/[^\x20-\x7E\n]/g, ' ');
}

function extractTextOperators(content: string): string[] {
  const lines: string[] = [];
  const tjMatches = content.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g);
  for (const m of tjMatches) {
    const decoded = decodePdfLiteralString(m[1]).trim();
    if (decoded) lines.push(decoded);
  }

  const tjArrayMatches = content.matchAll(/\[([^\]]+)\]\s*TJ/g);
  for (const m of tjArrayMatches) {
    const parts: string[] = [];
    const inner = m[1].matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g);
    for (const p of inner) {
      parts.push(decodePdfLiteralString(p[1]));
    }
    const joined = parts.join('').trim();
    if (joined) lines.push(joined);
  }
  return lines;
}

export function extractPdfParagraphs(pdfBuffer: Buffer): string[] {
  const rawLatin = pdfBuffer.toString('latin1');
  const extractedLines: string[] = [];

  extractedLines.push(...extractTextOperators(rawLatin));

  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(rawLatin)) !== null) {
    const streamSlice = Buffer.from(match[1], 'latin1');
    try {
      const inflated = zlib.inflateSync(streamSlice).toString('latin1');
      extractedLines.push(...extractTextOperators(inflated));
    } catch {
      // Non-deflate or image/font stream; skip safely
    }
    if (extractedLines.length > 5000) break;
  }

  return extractedLines
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 3);
}

/**
 * Extracts readable text from PDF streams (uncompressed or FlateDecode)
 * and packages a clean DRM-free EPUB 3.0 archive.
 */
export function convertPdfToEpub(params: {
  pdfBuffer: Buffer;
  title: string;
  author: string;
  isbn?: string;
  description?: string;
}): { epubBuffer: Buffer; extractedParagraphs: number } {
  const paragraphs = extractPdfParagraphs(params.pdfBuffer);

  const safeTitle = params.title.trim() || 'Untitled Edition';
  const safeAuthor = params.author.trim() || 'MeLibrary Author';
  const safeIsbn = params.isbn?.trim() || `ML-${Date.now()}`;
  const bodyParagraphs =
    paragraphs.length > 0
      ? paragraphs.map((p) => `    <p>${escapeXml(p)}</p>`).join('\n')
      : `    <p>${escapeXml(params.description?.trim() || `${safeTitle} by ${safeAuthor}.`)}</p>`;

  const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;

  const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${escapeXml(safeIsbn)}</dc:identifier>
    <dc:title>${escapeXml(safeTitle)}</dc:title>
    <dc:creator>${escapeXml(safeAuthor)}</dc:creator>
    <dc:publisher>MeLibrary Press</dc:publisher>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta>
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
    <title>${escapeXml(safeTitle)}</title>
  </head>
  <body>
    <p><strong>MeLibrary Press — DRM-Free EPUB Edition</strong></p>
    <h1>${escapeXml(safeTitle)}</h1>
    <p>By ${escapeXml(safeAuthor)}</p>
    <hr/>
${bodyParagraphs}
  </body>
</html>`;

  const epubBuffer = buildStoredZip([
    { path: 'mimetype', content: 'application/epub+zip' },
    { path: 'META-INF/container.xml', content: containerXml },
    { path: 'OEBPS/content.opf', content: contentOpf },
    { path: 'OEBPS/book.xhtml', content: bookXhtml },
  ]);

  return { epubBuffer, extractedParagraphs: paragraphs.length };
}
