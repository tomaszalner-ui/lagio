// tools/make-samples.mjs — makes made-up tickets for testing "Pildyti iš
// bilieto" (step B): boarding passes with real IATA barcodes, hotel
// confirmations, train tickets, a phone screenshot and a PDF with nothing
// useful in it.
//
//   node tools/make-samples.mjs
//
// Everything goes into samples/, which git ignores: sample files are never
// committed, so they never end up on the website. Real tickets (with real
// names and booking codes) may be put in samples/real/ for testing on this
// computer only.
//
// How: each ticket is written as a small HTML page and printed to PDF by
// Microsoft Edge (headless). Barcodes are drawn by zxing-wasm's writer,
// installed once into samples/.deps (needs npm and the internet, only for
// this tool; the app itself only has the reader, in vendor/zxing).
// Also writes samples/expected.json, used by tools/test-tickets.mjs and the
// browser test.

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './app-files.mjs';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const OUT = join(ROOT, 'samples');
const DEPS = join(OUT, '.deps');
const ZXING = '3.1.8'; // same version as vendor/zxing

mkdirSync(join(OUT, 'real'), { recursive: true });
mkdirSync(join(OUT, 'html'), { recursive: true });

// ---------- the barcode writer (only for this tool) ----------
const writerDir = join(DEPS, 'node_modules', 'zxing-wasm');
if (!existsSync(writerDir)) {
  console.log('Installing zxing-wasm ' + ZXING + ' into samples/.deps (once)…');
  mkdirSync(DEPS, { recursive: true });
  writeFileSync(join(DEPS, 'package.json'), '{ "private": true }\n');
  // Run inside the folder: the path has a space ("Stalinis kompiuteris")
  const result = spawnSync('npm install --no-audit --no-fund zxing-wasm@' + ZXING, { cwd: DEPS, stdio: 'inherit', shell: true });
  if (result.status !== 0) throw new Error('npm install failed');
}
const writer = await import(pathToFileURL(join(writerDir, 'dist', 'es', 'writer', 'index.js')).href);
writer.prepareZXingModule({
  overrides: { wasmBinary: readFileSync(join(writerDir, 'dist', 'writer', 'zxing_writer.wasm')).buffer },
  fireImmediately: true
});

async function barcodeSvg(text, format) {
  const result = await writer.writeBarcode(text, { format, scale: 3 });
  if (result.error) throw new Error(`${format}: ${result.error}`);
  return result.svg;
}

// A boarding pass barcode (IATA BCBP): one 37-character part per flight
function bcbp(name, legs) {
  const head = 'M' + legs.length + name.padEnd(20).slice(0, 20) + 'E';
  return head + legs.map((leg) => [
    leg.pnr.padEnd(7), leg.from, leg.to, leg.carrier.padEnd(3), leg.flight.padStart(4, '0').padEnd(5),
    String(leg.day).padStart(3, '0'), 'Y', leg.seat.padStart(4, '0'), String(leg.seq).padStart(4, '0').padEnd(5), '1', '00'
  ].join('')).join('');
}

// ---------- the tickets (all made up) ----------
// near: the trip start the tests use for dates without a year
const NEAR = '2026-12-20';
const SAMPLES = [
  {
    name: 'ryanair-boarding-pass',
    lines: ['Ryanair', 'BOARDING PASS', 'Passenger: MR JONAS JONAITIS', 'Flight FR 2861',
      'Vilnius (VNO) → London Stansted (STN)', 'Date: Sun, 20 Dec 2026', 'Departs 06:25 Arrives 07:40',
      'Seat 17C', 'Booking Ref: K7QW2P', 'Boarding gate closes 05:55', 'Priority & 2 Cabin Bags'],
    barcode: { format: 'PDF417', text: bcbp('JONAITIS/JONAS', [{ pnr: 'K7QW2P', from: 'VNO', to: 'STN', carrier: 'FR', flight: '2861', day: 354, seat: '17C', seq: 12 }]) },
    expect: { type: 'flight', title: 'VNO → STN', startDate: '2026-12-20', startTime: '06:25', endDate: '2026-12-20', endTime: '07:40', provider: 'Ryanair FR 2861', confirmationCode: 'K7QW2P', seat: '17C' }
  },
  {
    name: 'airbaltic-boarding-pass',
    lines: ['airBaltic', 'Boarding pass / Įlaipinimo talonas', 'JONAITIS/JONAS MR', 'From RIGA (RIX)', 'To VILNIUS (VNO)',
      'Flight BT 341', 'Date 22DEC26', 'Departure 14:10', 'Arrival 15:05', 'Seat 3A', 'Booking reference: 5XQ9TR', 'Gate closes 20 minutes before departure'],
    barcode: { format: 'Aztec', text: bcbp('JONAITIS/JONAS', [{ pnr: '5XQ9TR', from: 'RIX', to: 'VNO', carrier: 'BT', flight: '341', day: 356, seat: '3A', seq: 45 }]) },
    expect: { type: 'flight', title: 'RIX → VNO', startDate: '2026-12-22', startTime: '14:10', endDate: '2026-12-22', endTime: '15:05', provider: 'airBaltic BT 341', confirmationCode: '5XQ9TR', seat: '3A' }
  },
  {
    name: 'wizzair-boarding-pass-return',
    lines: ['WIZZ AIR', 'Boarding pass', 'Flight number: W6 4321', 'From: Vilnius (VNO)', 'To: London Luton (LTN)',
      'Departure: 21/12/2026 18:05', 'Arrival: 21/12/2026 19:30', 'Confirmation code: QWE7RT', 'Seat: 12F', 'Return flight on the next page'],
    barcode: { format: 'QRCode', text: bcbp('JONAITIS/JONAS', [
      { pnr: 'QWE7RT', from: 'VNO', to: 'LTN', carrier: 'W6', flight: '4321', day: 355, seat: '12F', seq: 101 },
      { pnr: 'QWE7RT', from: 'LTN', to: 'VNO', carrier: 'W6', flight: '4322', day: 362, seat: '12F', seq: 33 }]) },
    expect: { type: 'flight', title: 'VNO → LTN', startDate: '2026-12-21', startTime: '18:05', endDate: '2026-12-21', endTime: '19:30', provider: 'Wizz Air W6 4321', confirmationCode: 'QWE7RT', seat: '12F', otherLegs: [{ from: 'LTN', to: 'VNO', date: '2026-12-28' }] }
  },
  {
    name: 'booking-com-lt',
    lines: ['Booking.com', 'Jūsų užsakymas Romoje patvirtintas', 'Hotel Roma Centro', 'Adresas: Via Nazionale 12, 00184 Roma, Italija',
      'Atvykimas: 2026 m. gruodžio 20 d., sekmadienis (nuo 14:00)', 'Išvykimas: 2026 m. gruodžio 27 d., sekmadienis (iki 11:00)',
      'Užsakymo numeris: 4321.567.890', 'PIN kodas: 1234', 'Užsakymo data: 2026 m. lapkričio 2 d.',
      'Kaina už naktį: € 116,06', 'Iš viso: € 812,40', 'Mokėsite apgyvendinimo įstaigoje.'],
    expect: { type: 'stay', title: 'Hotel Roma Centro', address: 'Via Nazionale 12, 00184 Roma, Italija', startDate: '2026-12-20', startTime: '14:00', endDate: '2026-12-27', endTime: '11:00', provider: 'Booking.com', confirmationCode: '4321.567.890', price: 81240, currency: 'EUR' }
  },
  {
    name: 'booking-com-en',
    lines: ['Booking.com', 'Booking confirmation', 'Confirmation number: 3456.789.012', 'PIN code: 9876', 'Casa Firenze Apartments',
      'Address: Via dei Neri 5, 50122 Florence, Italy', 'Check-in Tue 22 Dec 2026 (from 15:00 to 22:00)',
      'Check-out Thu 24 Dec 2026 (until 10:00)', 'Booked on: 15 Nov 2026', 'Total price € 1,240.50'],
    expect: { type: 'stay', title: 'Casa Firenze Apartments', address: 'Via dei Neri 5, 50122 Florence, Italy', startDate: '2026-12-22', startTime: '15:00', endDate: '2026-12-24', endTime: '10:00', provider: 'Booking.com', confirmationCode: '3456.789.012', price: 124050, currency: 'EUR' }
  },
  {
    name: 'ltg-link-train',
    lines: ['LTG Link', 'Elektroninis bilietas', 'Vilnius → Kaunas', 'Traukinys 704', 'Išvyksta: 2026-12-20 08:15',
      'Atvyksta: 2026-12-20 09:31', 'Vagonas 3, vieta 42', 'Kaina: 7,50 EUR', 'Bilieto Nr. LT2612200704'],
    expect: { type: 'train', title: 'Vilnius → Kaunas', startDate: '2026-12-20', startTime: '08:15', endDate: '2026-12-20', endTime: '09:31', provider: 'LTG Link 704', confirmationCode: 'LT2612200704', price: 750, currency: 'EUR', carriage: '3', seat: '42' }
  },
  {
    name: 'trenitalia-train',
    lines: ['Trenitalia', 'Ticket', 'Frecciarossa 9531', 'Roma Termini 10:15 → Firenze S.M.N. 11:51', 'Date: 22/12/2026',
      'Coach 5 Seat 8A', 'PNR: TX4KQ9', 'Total amount € 39.90'],
    expect: { type: 'train', title: 'Roma Termini → Firenze S.M.N.', startDate: '2026-12-22', startTime: '10:15', endDate: '2026-12-22', endTime: '11:51', provider: 'Trenitalia 9531', confirmationCode: 'TX4KQ9', price: 3990, currency: 'EUR', carriage: '5', seat: '8A' }
  },
  {
    // The layout of Booking.com's printed confirmation: dates in a table, no
    // year, the booking number only in the file name
    name: 'Confirmation_1234567890',
    logo: 'Booking.com',
    table: [
      ['Casa Azzurra near the Seafront', 'CHECK-IN', 'CHECK-OUT', 'UNITS', 'NIGHTS'],
      ['Address: Triq it-Torri 5, SLM 1600 Sliema, Malta', '19', '27', '1 / 8'],
      ['Phone: +356 2000 0000', 'NOVEMBER', 'NOVEMBER', ''],
      ['', 'Thursday', 'Friday', 'YOUR GROUP'],
      ['', '15:00 - 00:00', '08:00 - 10:00', '2 adults']
    ],
    lines: ['PRICE', '1 apartment € 372.93', '7 % VAT € 26.11', 'Price € 471.04', '(for 2 guests)',
      'Cancellation cost: until 7 October 2026 23:59: € 0', 'from 8 October 2026 00:00: € 399.04'],
    expect: { type: 'stay', title: 'Casa Azzurra near the Seafront', address: 'Triq it-Torri 5, SLM 1600 Sliema, Malta', startDate: '2026-11-19', startTime: '15:00', endDate: '2026-11-27', endTime: '10:00', provider: 'Booking.com', confirmationCode: '1234567890', price: 47104, currency: 'EUR' }
  },
  {
    name: 'leaflet-nothing',
    lines: ['Vatikano muziejai', 'Atidaryta kasdien', 'Daugiau informacijos rasite svetainėje.'],
    expect: { nothing: true }
  },
  {
    name: 'ryanair-screenshot',
    image: true,
    lines: ['Ryanair', 'Mobile boarding pass'],
    barcode: { format: 'QRCode', text: bcbp('JONAITIS/JONAS', [{ pnr: 'Z9PL4M', from: 'STN', to: 'VNO', carrier: 'FR', flight: '2862', day: 362, seat: '21A', seq: 77 }]) },
    expect: { type: 'flight', title: 'STN → VNO', startDate: '2026-12-28', provider: 'Ryanair FR 2862', confirmationCode: 'Z9PL4M', seat: '21A' }
  }
];

// ---------- write them ----------
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const page = async (sample) => `<!doctype html><html><head><meta charset="utf-8"><style>
  body { font: 15px Arial, sans-serif; margin: ${sample.image ? '24px' : '40px'}; color: #222; }
  p { margin: 0 0 8px; } p:first-child { font-size: 24px; font-weight: bold; }
  table { border-collapse: collapse; margin: 0 0 16px; }
  td { padding: 2px 14px 2px 0; text-align: center; white-space: nowrap; } td:first-child { text-align: left; }
  .code svg { width: ${sample.barcode && sample.barcode.format === 'PDF417' ? '320px' : '180px'}; height: auto; margin-top: 16px; }
</style></head><body>
${sample.logo ? `<p>${escape(sample.logo)}</p>` : ''}
${sample.table ? `<table>${sample.table.map((row) => `<tr>${row.map((cell) => `<td>${escape(cell)}</td>`).join('')}</tr>`).join('')}</table>` : ''}
${sample.lines.map((line) => `<p>${escape(line)}</p>`).join('\n')}
${sample.barcode ? `<div class="code">${await barcodeSvg(sample.barcode.text, sample.barcode.format)}</div>` : ''}
</body></html>`;

const profile = join(OUT, '.edge-profile');
for (const sample of SAMPLES) {
  const htmlFile = join(OUT, 'html', sample.name + '.html');
  writeFileSync(htmlFile, await page(sample));
  const target = join(OUT, sample.name + (sample.image ? '.png' : '.pdf'));
  rmSync(target, { force: true });
  const args = ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${profile}`];
  if (sample.image) args.push(`--screenshot=${target}`, '--window-size=390,700', '--hide-scrollbars');
  else args.push(`--print-to-pdf=${target}`, '--no-pdf-header-footer');
  execFileSync(EDGE, [...args, pathToFileURL(htmlFile).href], { stdio: 'ignore' });
  console.log((existsSync(target) ? 'made    ' : 'FAILED  ') + target.slice(ROOT.length + 1));
}

writeFileSync(join(OUT, 'expected.json'), JSON.stringify({
  near: NEAR,
  // The text lines as the PDF gives them: logo, table rows (cells side by side), paragraphs
  samples: SAMPLES.map(({ name, image, logo, table, lines, barcode, expect }) => ({
    file: name + (image ? '.png' : '.pdf'),
    lines: [...(logo ? [logo] : []), ...(table || []).map((row) => row.filter(Boolean).join(' ')), ...lines],
    barcode: barcode ? barcode.text : '',
    expect
  }))
}, null, 2));
console.log('wrote   samples/expected.json');
