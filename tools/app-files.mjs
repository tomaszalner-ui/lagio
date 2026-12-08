// tools/app-files.mjs — the list of files the app needs to work offline.
// Shared by update-sw.mjs (writes the list into sw.js) and check.mjs
// (checks that sw.js lists exactly these files).

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

function filesIn(dir) {
  const out = [];
  for (const name of readdirSync(join(ROOT, dir)).sort()) {
    const full = join(ROOT, dir, name);
    const path = relative(ROOT, full).split('\\').join('/');
    if (statSync(full).isDirectory()) out.push(...filesIn(path));
    else out.push(path);
  }
  return out;
}

// Licences and notes in vendor/ are for people, not for the app
const NOT_FOR_THE_APP = /(^|\/)(README\.md|LICENSE[^/]*)$/;

// PDF.js files live in their own cache (see sw.js)
export function isPdfjsFile(path) {
  return path.startsWith('vendor/pdfjs/');
}

// The PDF.js version, read from the library itself ('6.5.438')
export function pdfjsVersion() {
  const source = readFileSync(join(ROOT, 'vendor', 'pdfjs', 'pdf.min.mjs'), 'utf8');
  const match = source.match(/apiVersion:"(\d+\.\d+\.\d+)"/);
  if (!match) throw new Error('PDF.js version not found in vendor/pdfjs/pdf.min.mjs');
  return match[1];
}

// The barcode reader (zxing-wasm) also has its own cache
export function isZxingFile(path) {
  return path.startsWith('vendor/zxing/');
}

// Files that live in a library cache instead of the app's own cache
export function isLibraryFile(path) {
  return isPdfjsFile(path) || isZxingFile(path);
}

// The zxing-wasm version, read from the library itself ('3.1.8')
export function zxingVersion() {
  const source = readFileSync(join(ROOT, 'vendor', 'zxing', 'es', 'share.js'), 'utf8');
  const match = source.match(/var \w+ = "(\d+\.\d+\.\d+)", \w+ = "[0-9a-f]{40}"/);
  if (!match) throw new Error('zxing-wasm version not found in vendor/zxing/es/share.js');
  return match[1];
}

export function appFiles() {
  return [
    './',
    'index.html',
    'manifest.json',
    ...filesIn('css'),
    ...filesIn('js').filter((f) => f.endsWith('.js')),
    ...filesIn('lang'),
    ...filesIn('icons'),
    ...filesIn('vendor').filter((f) => !NOT_FOR_THE_APP.test(f))
  ];
}
