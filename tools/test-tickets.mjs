// tools/test-tickets.mjs — checks the ticket reading rules
// (js/modules/ticket-read.js and bcbp.js) without a browser:
//
//   node tools/test-tickets.mjs
//
// 1. small made-up cases written below
// 2. the made-up tickets from tools/make-samples.mjs (samples/expected.json:
//    their text lines and barcodes), if they have been made
// The full path (PDF -> text and barcode -> form) is tested in the browser.
// Exits with code 1 if anything differs.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './app-files.mjs';
import { readTicket, findDates, findMoney } from '../js/modules/ticket-read.js';
import { parseBcbp, dateFromDayOfYear } from '../js/modules/bcbp.js';

let failed = 0;
let passed = 0;
function same(label, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    passed += 1;
  } else {
    failed += 1;
    console.log(`FAIL  ${label}\n      got      ${a}\n      expected ${e}`);
  }
}

// ---------- 1. small cases ----------
const near = '2026-12-20';
const dates = (text) => findDates(text, near).map((d) => d.iso);
same('ISO date', dates('Išvyksta: 2026-12-20 08:15'), ['2026-12-20']);
same('LT long date', dates('2026 m. gruodžio 20 d., sekmadienis'), ['2026-12-20']);
same('LT date without year', dates('gruodžio 3 d.'), ['2026-12-03']);
same('dotted date', dates('20.12.2026'), ['2026-12-20']);
same('slash date', dates('21/12/2026 18:05'), ['2026-12-21']);
same('airline date', dates('22DEC26'), ['2026-12-22']);
same('airline date, no year (January after a December trip)', dates('05JAN'), ['2027-01-05']);
same('English date', dates('Sun, 20 Dec 2026'), ['2026-12-20']);
same('American order', dates('December 20, 2026'), ['2026-12-20']);
same('no date in times', dates('Departs 06:25 Arrives 07:40'), []);
same('impossible date', dates('31.11.2026'), []);
same('money € before', findMoney('€ 812,40'), { minor: 81240, currency: 'EUR' });
same('money thousands', findMoney('Total price € 1,240.50'), { minor: 124050, currency: 'EUR' });
same('money code after', findMoney('7,50 EUR'), { minor: 750, currency: 'EUR' });
same('money spaces', findMoney('1 234,56 €'), { minor: 123456, currency: 'EUR' });
same('money pounds', findMoney('£45.99'), { minor: 4599, currency: 'GBP' });
same('money yen', findMoney('JPY 12,000'), { minor: 12000, currency: 'JPY' });
same('not money', findMoney('Gate 12'), null);
const pass = parseBcbp('M1JONAITIS/JONAS      EABC123 VNOSTNFR 2861 354Y017C0012 100');
same('BCBP one flight', pass && pass.legs[0], { pnr: 'ABC123', from: 'VNO', to: 'STN', carrier: 'FR', flightNumber: '2861', dayOfYear: 354, seat: '17C' });
same('BCBP not a boarding pass', parseBcbp('https://example.com/ticket'), null);
same('day of year near a date', dateFromDayOfYear(354, '2026-11-01'), '2026-12-20');
same('day of year across new year', dateFromDayOfYear(5, '2026-12-20'), '2027-01-05');
same('leap year day 366', dateFromDayOfYear(366, '2028-06-01'), '2028-12-31');
same('nothing at all', readTicket({ lines: [], barcodes: [] }, { near }).values, {});
same('purchase date is not the trip date',
  readTicket({ lines: ['Ticket', 'Purchase date: 01.11.2026', 'Date: 22.12.2026'] }, { near }).values.startDate, '2026-12-22');

// ---------- 2. the made-up tickets ----------
const expectedFile = join(ROOT, 'samples', 'expected.json');
if (existsSync(expectedFile)) {
  const { near: sampleNear, samples } = JSON.parse(readFileSync(expectedFile, 'utf8'));
  for (const sample of samples) {
    // A screenshot gives no text (that needs OCR, step D): only the barcode
    const lines = sample.file.endsWith('.png') ? [] : sample.lines;
    const result = readTicket({ lines, barcodes: sample.barcode ? [sample.barcode] : [], fileName: sample.file }, { near: sampleNear });
    if (sample.expect.nothing) {
      same(sample.file + ': nothing found', result.values, {}); // a guessed type alone does not count
      continue;
    }
    const { type, seat, carriage, otherLegs, ...values } = sample.expect;
    same(sample.file + ': type', result.type, type);
    for (const [field, value] of Object.entries(values)) same(`${sample.file}: ${field}`, result.values[field], value);
    if (seat) same(sample.file + ': seat', result.seat, seat);
    if (carriage) same(sample.file + ': carriage', result.carriage, carriage);
    same(sample.file + ': other flights', result.otherLegs, otherLegs || []);
  }
} else {
  console.log('(samples/expected.json not found: run node tools/make-samples.mjs to test the sample tickets too)');
}

console.log(failed ? `\n${failed} failed, ${passed} passed.` : `\nAll ${passed} ticket checks passed.`);
process.exit(failed ? 1 : 0);
