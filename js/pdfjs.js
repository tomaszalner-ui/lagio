// pdfjs.js — loads PDF.js (vendor/pdfjs) once, the first time it is needed,
// and opens a PDF with it. Used by the PDF viewer (ui/pdf-view.js) and the
// ticket reader (ticket-scan.js).

const PDFJS_FOLDER = 'vendor/pdfjs/';
const folderUrl = (path) => new URL(PDFJS_FOLDER + path, document.baseURI).href;

let libraryPromise = null;
export function loadPdfjs() {
  if (!libraryPromise) {
    libraryPromise = import('pdfjs').then((lib) => {
      // The "worker" does the heavy reading of the file in the background
      lib.GlobalWorkerOptions.workerSrc = folderUrl('pdf.worker.min.mjs');
      return lib;
    });
    libraryPromise.catch(() => { libraryPromise = null; });
  }
  return libraryPromise;
}

// Starts reading a PDF (bytes in a Uint8Array). Returns PDF.js's loading
// task: `await task.promise` gives the document; task.destroy() stops it.
export async function openPdf(data) {
  const lib = await loadPdfjs();
  return lib.getDocument({
    data,
    cMapUrl: folderUrl('cmaps/'),                     // Asian characters
    cMapPacked: true,
    standardFontDataUrl: folderUrl('standard_fonts/'), // fonts not inside the PDF
    isEvalSupported: false,
    verbosity: 0 // PDF.js reports only real errors in the console
  });
}
