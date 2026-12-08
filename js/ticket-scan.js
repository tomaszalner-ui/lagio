// ticket-scan.js — reads a ticket file on the phone, for "Pildyti iš bilieto":
//   - the text of a PDF, line by line (PDF.js, see pdfjs.js)
//   - barcodes on the first pages of a PDF or in an image (a boarding pass
//     screenshot): the phone's own BarcodeDetector when it has one
//     (Android), else the zxing-wasm reader saved in vendor/zxing (iPhone,
//     computers). Both work offline.
// Nothing leaves the phone. What the text and barcodes mean is decided by
// modules/ticket-read.js.

import { openPdf } from './pdfjs.js';
import { documentKind } from './modules/documents.js';

const TEXT_PAGES = 5;          // tickets put what matters on the first pages
const BARCODE_PAGES = 2;
const RENDER_WIDTH = 2000;     // px: small barcodes need a sharp picture
const MAX_IMAGE_SIDE = 3000;   // px: larger photos are scaled down first

const DETECTOR_FORMATS = ['pdf417', 'aztec', 'qr_code', 'data_matrix'];
const ZXING_FORMATS = ['PDF417', 'Aztec', 'QRCode', 'DataMatrix'];

// ---------- barcodes ----------

// The zxing-wasm reader (about 1 MB), loaded the first time it is needed.
// Its .wasm file comes from our own vendor/zxing folder, never from the web.
let zxingPromise = null;
function loadZxing() {
  if (!zxingPromise) {
    const at = (path) => new URL('vendor/zxing/' + path, document.baseURI).href;
    zxingPromise = import(at('es/reader/index.js')).then((lib) => {
      lib.prepareZXingModule({
        overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? at(path) : prefix + path) }
      });
      return lib;
    });
    zxingPromise.catch(() => { zxingPromise = null; });
  }
  return zxingPromise;
}

async function detectWithPhone(canvas) {
  if (!('BarcodeDetector' in window)) return [];
  try {
    const supported = await window.BarcodeDetector.getSupportedFormats();
    const formats = DETECTOR_FORMATS.filter((format) => supported.includes(format));
    if (!formats.length) return [];
    const found = await new window.BarcodeDetector({ formats }).detect(canvas);
    return found.map((code) => code.rawValue).filter(Boolean);
  } catch (error) {
    console.warn('BarcodeDetector failed, trying zxing', error);
    return [];
  }
}

async function detectWithZxing(canvas) {
  const lib = await loadZxing();
  const image = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const results = await lib.readBarcodes(image, { formats: ZXING_FORMATS, tryHarder: true, maxNumberOfSymbols: 4 });
  return results.filter((result) => result.isValid && result.text).map((result) => result.text);
}

// Texts of the barcodes in a picture ([] if none)
async function findBarcodes(canvas) {
  const found = await detectWithPhone(canvas);
  return found.length ? found : detectWithZxing(canvas);
}

// ---------- PDF ----------

// PDF.js gives pieces of text with their position; put pieces that sit at
// the same height together, left to right, as one line
function textLines(items) {
  const pieces = items
    .filter((item) => item.str && item.str.trim())
    .map((item) => ({ text: item.str, x: item.transform[4], y: item.transform[5], height: Math.abs(item.transform[3]) || 10 }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const piece of pieces) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line.y - piece.y) <= Math.max(2, piece.height * 0.4)) line.pieces.push(piece);
    else lines.push({ y: piece.y, pieces: [piece] });
  }
  return lines.map((line) => line.pieces.sort((a, b) => a.x - b.x).map((piece) => piece.text).join(' ').replace(/\s+/g, ' ').trim());
}

async function scanPdf(file) {
  const task = await openPdf(new Uint8Array(await file.arrayBuffer()));
  try {
    const doc = await task.promise;
    const lines = [];
    for (let number = 1; number <= Math.min(doc.numPages, TEXT_PAGES); number += 1) {
      const page = await doc.getPage(number);
      lines.push(...textLines((await page.getTextContent()).items));
    }
    let barcodes = [];
    for (let number = 1; number <= Math.min(doc.numPages, BARCODE_PAGES) && !barcodes.length; number += 1) {
      const page = await doc.getPage(number);
      const scale = Math.min(4, RENDER_WIDTH / page.getViewport({ scale: 1 }).width);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      // Barcodes need a white background, not a transparent one
      await page.render({ canvas, viewport, background: 'rgb(255,255,255)' }).promise;
      barcodes = await findBarcodes(canvas);
      canvas.width = 0; // frees the memory
    }
    return { lines, barcodes };
  } finally {
    task.destroy();
  }
}

// ---------- images ----------

async function scanImage(file) {
  const bitmap = await createImageBitmap(file);
  const shrink = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * shrink);
  canvas.height = Math.round(bitmap.height * shrink);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const barcodes = await findBarcodes(canvas);
  canvas.width = 0;
  // Text in a picture needs OCR (a later step); only the barcode for now
  return { lines: [], barcodes };
}

// Reads a PDF or an image: { lines: [text], barcodes: [text] }
export async function scanTicket(file) {
  const kind = documentKind({ mimeType: file.type, name: file.name });
  if (kind === 'pdf') return scanPdf(file);
  if (kind === 'image') return scanImage(file);
  return { lines: [], barcodes: [] };
}
