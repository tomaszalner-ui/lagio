// modules/ticket-read.js — turns what was read from a ticket (its text
// lines and any barcodes, see ticket-scan.js) into booking form values.
// Everything happens on the phone; nothing is sent anywhere.
// No screen code and no text here: words for the note (seat…) are added by
// the screen.
//
// readTicket({ lines, barcodes, fileName }, { near }) returns
//   {
//     type: 'flight' | 'train' | … | null,
//     values: { title, startDate, startTime, endDate, endTime, provider,
//               confirmationCode, address, price (minor units), currency }
//             (only what was found),
//     seat: '17C' | '', carriage: '3' | '',
//     otherLegs: [{ from, to, date }]  (more flights in the same barcode)
//   }
// `near` ('2026-12-20', the trip's start or today) decides the year when a
// ticket writes a date without one.

import { parseBcbp, dateFromDayOfYear, AIRLINES } from './bcbp.js';

// ---------- dates and times ----------

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5,
  jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
  sausio: 1, vasario: 2, kovo: 3, balandžio: 4, gegužės: 5, birželio: 6, liepos: 7,
  rugpjūčio: 8, rugsėjo: 9, spalio: 10, lapkričio: 11, gruodžio: 12,
  sausis: 1, vasaris: 2, kovas: 3, balandis: 4, gegužė: 5, birželis: 6, liepa: 7,
  rugpjūtis: 8, rugsėjis: 9, spalis: 10, lapkritis: 11, gruodis: 12,
  saus: 1, vas: 2, bal: 4, geg: 5, birž: 6, liep: 7, rugp: 8, rugs: 9, spal: 10, lapkr: 11, gruod: 12
};
const WORD = '[A-Za-zĄČĘĖĮŠŲŪŽąčęėįšųūž]';

// Day of the week (0 = Sunday, as in JavaScript)
const WEEKDAYS = {
  sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, wednesday: 3, wed: 3, thursday: 4, thu: 4,
  friday: 5, fri: 5, saturday: 6, sat: 6,
  sekmadienis: 0, pirmadienis: 1, antradienis: 2, trečiadienis: 3, ketvirtadienis: 4, penktadienis: 5, šeštadienis: 6
};
const weekdayNumber = (word) => WEEKDAYS[String(word).toLowerCase().replace(/[.,]$/, '')];

const pad = (n) => String(n).padStart(2, '0');

function isoDate(year, month, day) {
  if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1) return ''; // e.g. 31 November
  return `${year}-${pad(month)}-${pad(day)}`;
}

// A date written without a year: the year that puts it closest to `near`
// (and, when the day of the week is written too, a year where it matches)
function nearestYear(month, day, near, weekday) {
  const year = Number(near.slice(0, 4));
  let best = '';
  for (const candidate of [year - 1, year, year + 1, year + 2]) {
    const iso = isoDate(candidate, month, day);
    if (iso && weekday !== undefined && new Date(iso + 'T00:00:00Z').getUTCDay() !== weekday) continue;
    if (iso && (!best || Math.abs(Date.parse(iso) - Date.parse(near)) < Math.abs(Date.parse(best) - Date.parse(near)))) best = iso;
  }
  return best;
}

const fullYear = (value) => (value.length === 2 ? 2000 + Number(value) : Number(value));
const monthNumber = (word) => MONTHS[String(word).toLowerCase().replace(/\.$/, '')];

// Every date in one line of text, in order: [{ iso, index, end }]
const DATE_PATTERNS = [
  // 2026-12-20
  { re: /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g, read: (m) => isoDate(+m[1], +m[2], +m[3]) },
  // 2026 m. gruodžio 20 d.
  { re: new RegExp(`\\b(20\\d{2})\\s*m\\.?\\s+(${WORD}+)\\s+(\\d{1,2})\\s*d\\b`, 'g'), read: (m) => monthNumber(m[2]) ? isoDate(+m[1], monthNumber(m[2]), +m[3]) : '' },
  // 20.12.2026, 20/12/2026, 20.12.26
  { re: /\b(\d{1,2})[./](\d{1,2})[./](20\d{2}|\d{2})\b/g, read: (m) => isoDate(fullYear(m[3]), +m[2], +m[1]) },
  // 20DEC26, 20DEC (airline style, capitals)
  { re: /\b(\d{1,2})(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)(\d{2})?\b/g, read: (m, near) => (m[3] ? isoDate(fullYear(m[3]), monthNumber(m[2]), +m[1]) : nearestYear(monthNumber(m[2]), +m[1], near)) },
  // 20 December 2026, Sat 20 Dec, 20 gruodžio
  { re: new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\.?\\s+(${WORD}{3,})\\.?,?(?:\\s+(20\\d{2}))?`, 'g'), read: (m, near) => {
    const month = monthNumber(m[2]);
    if (!month) return '';
    return m[3] ? isoDate(+m[3], month, +m[1]) : nearestYear(month, +m[1], near);
  } },
  // December 20, 2026; gruodžio 20 d.
  { re: new RegExp(`\\b(${WORD}{3,})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*d\\.)?(?:,?\\s+(20\\d{2}))?\\b`, 'g'), read: (m, near) => {
    const month = monthNumber(m[1]);
    if (!month) return '';
    return m[3] ? isoDate(+m[3], month, +m[2]) : nearestYear(month, +m[2], near);
  } }
];

export function findDates(line, near) {
  const found = [];
  for (const { re, read } of DATE_PATTERNS) {
    for (const match of line.matchAll(re)) {
      const start = match.index;
      const end = start + match[0].length;
      if (found.some((other) => start < other.end && end > other.index)) continue; // already part of a date
      const iso = read(match, near);
      if (iso) found.push({ iso, index: start, end });
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

// Every time ('06:25') in one line, in order
export function findTimes(line) {
  return [...line.matchAll(/(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/g)]
    .map((match) => ({ time: `${pad(match[1])}:${match[2]}`, index: match.index }));
}

// ---------- money ----------

const SYMBOLS = { '€': 'EUR', '£': 'GBP', '$': 'USD', 'zł': 'PLN', 'kč': 'CZK', 'ft': 'HUF', '¥': 'JPY', 'chf': 'CHF' };
const CODES = ['EUR', 'USD', 'GBP', 'PLN', 'CHF', 'CZK', 'SEK', 'NOK', 'DKK', 'HUF', 'TRY', 'JPY'];
const AMOUNT = '(\\d{1,3}(?:[ \\u00a0.,]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)';
const CURRENCY = `(€|£|\\$|zł|Kč|Ft|¥|CHF|${CODES.join('|')})`;

function currencyDigits(currency) {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
}

// '1 234,56' / '1,234.56' / '812.40' -> 1234.56
function amountNumber(text) {
  let clean = text.replace(/[  ]/g, '');
  const lastSep = Math.max(clean.lastIndexOf(','), clean.lastIndexOf('.'));
  if (lastSep >= 0 && clean.length - lastSep - 1 <= 2) {
    clean = clean.slice(0, lastSep).replace(/[.,]/g, '') + '.' + clean.slice(lastSep + 1);
  } else {
    clean = clean.replace(/[.,]/g, '');
  }
  return Number(clean);
}

// The first sum of money in a text: { minor, currency } or null
export function findMoney(text) {
  const before = new RegExp(`${CURRENCY}\\s?${AMOUNT}`, 'i');
  const after = new RegExp(`${AMOUNT}\\s?${CURRENCY}(?![A-Za-z])`, 'i');
  const candidates = [];
  const symbolFirst = text.match(before);
  if (symbolFirst) candidates.push({ amount: symbolFirst[2], symbol: symbolFirst[1], index: symbolFirst.index });
  const amountFirst = text.match(after);
  if (amountFirst) candidates.push({ amount: amountFirst[1], symbol: amountFirst[2], index: amountFirst.index });
  candidates.sort((a, b) => a.index - b.index);
  for (const { amount, symbol } of candidates) {
    const currency = SYMBOLS[symbol.toLowerCase()] || symbol.toUpperCase();
    if (!CODES.includes(currency)) continue;
    const value = amountNumber(amount);
    if (!(value > 0)) continue;
    return { minor: Math.round(value * 10 ** currencyDigits(currency)), currency };
  }
  return null;
}

// ---------- labels ----------

// Lines that start with (or contain) a label: the text after the label on
// that line, and the next line (some tickets put the value below the label)
function afterLabel(lines, label) {
  const results = [];
  lines.forEach((line, index) => {
    const match = line.match(label);
    if (!match) return;
    const rest = line.slice(match.index + match[0].length).replace(/^[\s:#.–-]+/, '');
    results.push({ rest, next: lines[index + 1] || '', index });
  });
  return results;
}

// A date and time after a label, e.g. "Departure: 20 Dec 2026 06:25" or
// "Check-out Sun 27 Dec 2026 (until 11:00)". `lastTime` takes the last time
// on the line ("from 07:00 until 11:00" -> 11:00).
function whenAfter(lines, label, near, { lastTime = false } = {}) {
  for (const { rest, next } of afterLabel(lines, label)) {
    let date = (findDates(rest, near)[0] || {}).iso || '';
    let times = findTimes(rest);
    if (!date && !times.length) {
      date = (findDates(next, near)[0] || {}).iso || '';
      times = findTimes(next);
    } else if (!date) {
      date = (findDates(next, near)[0] || {}).iso || '';
    }
    const time = times.length ? times[lastTime ? times.length - 1 : 0].time : '';
    if (date || time) return { date, time, rest };
  }
  return { date: '', time: '', rest: '' };
}

// JavaScript's \b does not count Lithuanian letters (š, į, ė…) as letters,
// so labels use these edges instead
const EDGE_BEFORE = '(?<![\\p{L}\\d])';
const EDGE_AFTER = '(?![\\p{L}\\d])';
// A label: any of the words, as whole words; `then` is what must follow
const label = (words, then = '') => new RegExp(`${EDGE_BEFORE}(?:${words})${EDGE_AFTER}${then}`, 'iu');

// Booking.com's printed confirmation puts the dates in a table:
//   Name           CHECK-IN       CHECK-OUT      UNITS NIGHTS
//   Address: …     19             27             1 / 8
//                  NOVEMBER       NOVEMBER
//                  Thursday       Friday
//                  15:00 - 00:00  08:00 - 10:00
// Returns { start: { date, time }, end: { date, time }, head } or null.
function tableDates(lines, labels, near) {
  const head = lines.findIndex((line) => labels.start.test(line) && labels.end.test(line));
  if (head < 0) return null;
  const below = lines.slice(head, head + 8);
  const words = (line) => line.match(/\p{L}+/gu) || [];
  const monthLine = below.findIndex((line) => words(line).filter((word) => monthNumber(word)).length >= 2);
  if (monthLine < 0) return null;
  const months = words(below[monthLine]).map(monthNumber).filter(Boolean);
  // The day numbers: the run of small numbers at the end of a line above the months
  let days = null;
  for (let index = monthLine - 1; index >= 0 && !days; index -= 1) {
    const run = below[index].match(/((?:\s+|^)\d{1,2}(?:\s*\/\s*\d{1,2})?)+\s*$/);
    const numbers = run ? (run[0].match(/\d{1,2}/g) || []).map(Number) : [];
    if (numbers.length >= 2 && numbers[0] <= 31 && numbers[1] <= 31) days = numbers;
  }
  if (!days) return null;
  const weekdays = below.map((line) => words(line).map(weekdayNumber).filter((day) => day !== undefined)).find((list) => list.length >= 2) || [];
  const timeLine = below.slice(monthLine).map(findTimes).find((times) => times.length >= 2) || [];
  const startDate = nearestYear(months[0], days[0], near, weekdays[0]);
  let endDate = nearestYear(months[1], days[1], startDate || near, weekdays[1]);
  if (startDate && endDate && endDate < startDate) endDate = nearestYear(months[1], days[1], startDate.replace(/^\d{4}/, (y) => String(+y + 1)), weekdays[1]);
  if (!startDate) return null;
  return {
    head: lines[head],
    start: { date: startDate, time: timeLine.length ? timeLine[0].time : '' },
    end: { date: endDate, time: timeLine.length ? timeLine[timeLine.length - 1].time : '' }
  };
}

// "…, Malta 19 27 1 / 8": numbers from the table next to the address
const stripTableNumbers = (text) => text.replace(/(?:\s+\d{1,2}(?:\s*\/\s*\d{1,2})?){2,}\s*$/, '').trim();

// Booking.com names its file "Confirmation_6285765292.pdf"
function codeFromFileName(name) {
  const match = String(name || '').match(/(?:confirmation|booking|reservation|ticket|bilietas|uzsakymas|užsakymas)[_\s-]*([A-Z0-9]{6,})/i);
  return match && /\d/.test(match[1]) ? match[1].toUpperCase() : '';
}

const LABELS = {
  code: label('booking reference|booking ref\\.?|reservation (?:code|number|no\\.?)|confirmation (?:code|number|no\\.?)|booking (?:number|code|no\\.?)|PNR|record locator|užsakymo (?:numeris|nr\\.?|kodas)|rezervacijos (?:kodas|numeris|nr\\.?)|patvirtinimo (?:numeris|kodas)|bilieto (?:numeris|nr\\.?)|ticket (?:number|no\\.?)|order (?:number|no\\.?)'),
  total: label('total price|total amount|grand total|amount paid|total paid|total|iš viso|bendra (?:kaina|suma)|mokėtina suma|galutinė kaina|apmokėta|sumokėta'),
  price: label('price|kaina|fare|bilieto kaina|amount|suma'),
  address: label('address|adresas|location'),
  // Only with a colon: "Hotel Roma Centro" is a name, "Hotel: Roma Centro" a label
  stayName: label('property|hotel|accommodation|apgyvendinimo įstaiga|apgyvendinimas|viešbutis|nakvynės vieta', '\\s*:'),
  date: label('flight date|date of travel|travel date|skrydžio data|kelionės data|date|data'),
  seat: label('seat|vieta|sėdynė', '\\s*:?\\s*(\\d{1,3}[A-K]?)(?![\\p{L}\\d])'),
  carriage: label('carriage|coach|wagon|vagonas', '\\s*:?\\s*(\\d{1,3})(?!\\d)'),
  flight: label('flight(?: number| no\\.?)?|skrydis|skrydžio (?:nr\\.?|numeris)', '\\s*:?\\s*([A-Z0-9]{2})\\s?(\\d{1,4}[A-Z]?)(?![\\p{L}\\d])'),
  service: label('train|traukinys|traukinio nr\\.?|frecciarossa|frecciargento|frecciabianca|intercity|ICE|IC|regionale|bus|autobusas|reisas', '\\s*(?:no\\.?|nr\\.?|number)?\\s*:?\\s*(\\d{2,5})(?!\\d)'),
  from: new RegExp(`^(?:from|iš|departure station|išvykimo stotis|origin)${EDGE_AFTER}\\s*:?\\s*`, 'iu'),
  to: new RegExp(`^(?:to|į|arrival station|atvykimo stotis|destination)${EDGE_AFTER}\\s*:?\\s*`, 'iu')
};

// Dates that are not the trip's (when it was bought or paid)
const NOT_TRAVEL_DATES = /(booking|purchase|issue|order|payment)\s*date|issued|užsakymo data|pirkimo data|išrašymo data|apmokėjimo data|išrašyta/i;

// Start and end labels per kind of booking. LT "Atvykimas" means arrival
// for a flight but check-in for a stay, so they differ by type.
const WHEN_LABELS = {
  flight: {
    start: label('departure|departs|depart|išvykimas|išskrenda|išskridimas|išvyksta'),
    end: label('arrival|arrives|arrive|atvykimas|atskrenda|atskridimas|atvyksta')
  },
  travel: {
    start: label('departure|departs|depart|išvykimas|išvyksta|išvykimo laikas'),
    end: label('arrival|arrives|arrive|atvykimas|atvyksta|atvykimo laikas')
  },
  stay: {
    start: label('check-?in|atvykimas|registracija|įsiregistravimas|įsiregistruoti'),
    end: label('check-?out|išvykimas|išsiregistravimas|išsiregistruoti')
  },
  other: {
    start: label('start|starts|begins|pradžia|prasideda|pick-?up|paėmimas'),
    end: label('end|ends|finish|pabaiga|baigiasi|drop-?off|grąžinimas')
  }
};

// ---------- what kind of booking ----------

const BRANDS = [
  { re: /ryanair/i, name: 'Ryanair', type: 'flight' },
  { re: /\bwizz ?air\b|wizzair|\bwizz\b/i, name: 'Wizz Air', type: 'flight' },
  { re: /air ?baltic/i, name: 'airBaltic', type: 'flight' },
  { re: /booking\.com/i, name: 'Booking.com', type: 'stay' },
  { re: /airbnb/i, name: 'Airbnb', type: 'stay' },
  { re: /hotels\.com/i, name: 'Hotels.com', type: 'stay' },
  { re: /ltg ?link|lietuvos geležinkeliai/i, name: 'LTG Link', type: 'train' },
  { re: /trenitalia|frecciarossa|frecciargento/i, name: 'Trenitalia', type: 'train' },
  { re: /italo/i, name: 'Italo', type: 'train' },
  { re: /deutsche bahn|\bDB Fernverkehr/i, name: 'Deutsche Bahn', type: 'train' },
  { re: /\bsncf\b/i, name: 'SNCF', type: 'train' },
  { re: /\bpkp\b|intercity\.pl/i, name: 'PKP Intercity', type: 'train' },
  { re: /flixbus/i, name: 'FlixBus', type: 'bus' },
  { re: /lux ?express/i, name: 'Lux Express', type: 'bus' },
  { re: /ecolines/i, name: 'Ecolines', type: 'bus' },
  { re: /tallink|silja/i, name: 'Tallink', type: 'ferry' },
  { re: /viking line/i, name: 'Viking Line', type: 'ferry' },
  { re: /\bdfds\b/i, name: 'DFDS', type: 'ferry' },
  { re: /stena ?line/i, name: 'Stena Line', type: 'ferry' },
  { re: /finnlines/i, name: 'Finnlines', type: 'ferry' }
];

const TYPE_WORDS = {
  flight: /boarding pass|įlaipinimo|\bflight\b|skryd|\bgate\b|vartai|airport|oro uost/gi,
  stay: /check-?in|check-?out|registracija|išsiregistr|viešbut|\bhotel\b|apartament|\bnights?\b|naktys|nakv|\bguests?\b|svečiai/gi,
  train: /\btrain\b|traukin|\bcarriage\b|vagonas|\bplatform\b|peronas|\brail/gi,
  bus: /\bbus\b|autobus|\bcoach\b/gi,
  ferry: /\bferry\b|kelt|\bcabin\b|kajut|\bdeck\b/gi,
  car: /car rental|automobilio nuoma|nuomos automobil|\bpick-?up\b|\bdrop-?off\b|vairuotoj|\bdriver\b/gi,
  event: /\bconcert\b|koncert|muziej|\bmuseum\b|\bevent\b|renginys|\bentry\b|bilietas į|\badmission\b/gi
};

function guessType(text, brand) {
  if (brand) return brand.type;
  let best = null;
  let bestScore = 0;
  for (const [type, re] of Object.entries(TYPE_WORDS)) {
    const score = (text.match(re) || []).length;
    if (score > bestScore) { best = type; bestScore = score; }
  }
  return best;
}

// ---------- places ----------

const NOT_AIRPORTS = new Set([...CODES, 'PNR', 'VAT', 'PVM', 'ETA', 'ETD', 'GMT', 'UTC', 'THE', 'AND', 'FOR', 'YOU', 'SEQ', 'REF',
  'NON', 'DEP', 'ARR', 'MRS', 'BAG', 'AIR', 'FLY', 'VIP', 'PDF', 'APP', 'WEB', 'NOT', 'ALL', 'ONE', 'TWO', 'DAY', 'SEAT', 'NEW']);
const airportCodes = (text) => [...text.matchAll(/\b([A-Z]{3})\b/g)].map((m) => m[1]).filter((code) => !NOT_AIRPORTS.has(code));

// "Vilnius (VNO) → London Stansted (STN)", "VNO - STN", labelled lines
function findAirports(lines, whenLines) {
  const depart = airportCodes(whenLines.start)[0] || '';
  const arrive = airportCodes(whenLines.end)[0] || '';
  if (depart && arrive && depart !== arrive) return [depart, arrive];
  const text = lines.join('\n');
  const inBrackets = [...text.matchAll(/\(([A-Z]{3})\)/g)].map((m) => m[1]).filter((code) => !NOT_AIRPORTS.has(code));
  const unique = [...new Set(inBrackets)];
  if (unique.length >= 2) return unique.slice(0, 2);
  const pair = text.match(/\b([A-Z]{3})\s*(?:→|->|⇒|–|—|-|\/|to)\s*([A-Z]{3})\b/);
  if (pair && !NOT_AIRPORTS.has(pair[1]) && !NOT_AIRPORTS.has(pair[2]) && pair[1] !== pair[2]) return [pair[1], pair[2]];
  return [depart, arrive];
}

// Removes dates, times and leftovers from a place name: "Roma Termini 10:15" -> "Roma Termini"
function placeName(text, near) {
  let clean = text;
  for (const { index, end } of findDates(clean, near).reverse()) clean = clean.slice(0, index) + clean.slice(end);
  return clean.replace(/(?<![\d:])([01]?\d|2[0-3]):[0-5]\d(?![\d:])/g, '').replace(/\s{2,}/g, ' ').replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '').trim();
}

// Station or stop names for trains, buses and ferries
function findRoute(lines, near) {
  const from = afterLabel(lines, LABELS.from)[0];
  const to = afterLabel(lines, LABELS.to)[0];
  if (from && to && placeName(from.rest, near) && placeName(to.rest, near)) {
    return { from: placeName(from.rest, near), to: placeName(to.rest, near), fromText: from.rest, toText: to.rest };
  }
  for (const line of lines) {
    const match = line.match(/^(.{2,60}?)\s*(?:→|->|⇒|—|–)\s*(.{2,60})$/);
    if (!match) continue;
    const a = placeName(match[1], near);
    const b = placeName(match[2], near);
    if (a && b && /[A-Za-zĄ-ž]/.test(a) && /[A-Za-zĄ-ž]/.test(b)) return { from: a, to: b, fromText: match[1], toText: match[2] };
  }
  return null;
}

// ---------- codes and prices ----------

function findCode(lines) {
  for (const { rest, next } of afterLabel(lines, LABELS.code)) {
    for (const text of [rest, next]) {
      const match = text.match(/^([A-Z0-9](?:[A-Z0-9.\-/]{3,28})[A-Z0-9])\b/);
      if (!match) continue;
      const code = match[1];
      if (/\d/.test(code) || /^[A-Z]{6}$/.test(code)) return code;
    }
  }
  return '';
}

function findPrice(lines) {
  // Totals first (the largest one: a total is never smaller than a part of it)
  let best = null;
  for (const { rest, next } of afterLabel(lines, LABELS.total)) {
    const money = findMoney(rest) || (rest.trim() ? null : findMoney(next));
    if (money && (!best || money.minor > best.minor)) best = money;
  }
  if (best) return best;
  // Then prices written on the label's own line (the largest), and only then
  // a heading like "PRICE" with the amount on the next line
  let below = null;
  for (const { rest, next } of afterLabel(lines, LABELS.price)) {
    const money = findMoney(rest);
    if (money && (!best || money.minor > best.minor)) best = money;
    if (!money && !rest.trim() && !below) below = findMoney(next);
  }
  return best || below;
}

// ---------- the whole ticket ----------

function cleanLines(lines) {
  return lines.map((line) => String(line).replace(/\s+/g, ' ').trim()).filter(Boolean);
}

// The type's set of start/end labels
const whenKind = (type) => (type === 'flight' ? 'flight' : ['train', 'bus', 'ferry'].includes(type) ? 'travel' : type === 'stay' ? 'stay' : 'other');

function readText(lines, near, fileName) {
  const text = lines.join('\n');
  const brand = BRANDS.find((item) => item.re.test(text)) || null;
  const type = guessType(text, brand);
  const values = {};
  const result = { type, values, seat: '', carriage: '', flight: null, airports: ['', ''] };
  if (!lines.length) return result;

  // When
  const labels = WHEN_LABELS[whenKind(type)];
  const table = type === 'stay' ? tableDates(lines, labels, near) : null;
  const start = table ? { ...table.start, rest: '' } : whenAfter(lines, labels.start, near);
  const end = table ? { ...table.end, rest: '' } : whenAfter(lines, labels.end, near, { lastTime: type === 'stay' });
  const travelLines = lines.filter((line) => !NOT_TRAVEL_DATES.test(line));
  const anyDate = (whenAfter(travelLines, LABELS.date, near).date) || (travelLines.map((line) => findDates(line, near)[0]).find(Boolean) || {}).iso || '';
  const startDate = start.date || (start.time ? anyDate : '');
  if (startDate) values.startDate = startDate;
  if (startDate && start.time) values.startTime = start.time;
  const endDate = end.date || (end.time && type !== 'stay' ? startDate : '');
  if (endDate && endDate >= (startDate || endDate)) {
    values.endDate = endDate;
    if (end.time) values.endTime = end.time;
  }
  if (!values.startDate && anyDate) values.startDate = anyDate;

  // Who and what
  const code = findCode(lines) || codeFromFileName(fileName);
  if (code) values.confirmationCode = code;
  const money = findPrice(lines);
  if (money) {
    values.price = money.minor;
    values.currency = money.currency;
  }

  if (type === 'flight') {
    const flight = text.match(LABELS.flight) || text.match(new RegExp(`\\b(${Object.keys(AIRLINES).join('|')}) ?(\\d{1,4})\\b`));
    if (flight) result.flight = { carrier: flight[1].toUpperCase(), number: flight[2] };
    result.airports = findAirports(lines, { start: start.rest, end: end.rest });
    const [from, to] = result.airports;
    if (from && to) values.title = `${from} → ${to}`;
    const airline = brand ? brand.name : result.flight ? AIRLINES[result.flight.carrier] || '' : '';
    const number = result.flight ? `${result.flight.carrier} ${result.flight.number}` : '';
    if (airline || number) values.provider = [airline, number].filter(Boolean).join(' ');
    const seat = text.match(LABELS.seat);
    if (seat && /^\d{1,2}[A-K]$/i.test(seat[1])) result.seat = seat[1].toUpperCase();
  } else if (whenKind(type) === 'travel') {
    const route = findRoute(lines, near);
    if (route) {
      values.title = `${route.from} → ${route.to}`;
      // "Roma Termini 10:15 → Firenze S.M.N. 11:51"
      const startTime = findTimes(route.fromText)[0];
      const endTime = findTimes(route.toText)[0];
      if (values.startDate && !values.startTime && startTime) values.startTime = startTime.time;
      if (values.startDate && !values.endDate && endTime) {
        values.endDate = values.startDate;
        values.endTime = endTime.time;
      }
    }
    const service = text.match(LABELS.service);
    const name = brand ? brand.name : '';
    if (name || service) values.provider = [name, service ? service[1] : ''].filter(Boolean).join(' ');
    const carriage = text.match(LABELS.carriage);
    if (carriage) result.carriage = carriage[1];
    const seat = text.match(LABELS.seat);
    if (seat) result.seat = seat[1].toUpperCase();
  } else {
    // Stays, events, car rentals, other: a name and an address
    const address = afterLabel(lines, LABELS.address)[0];
    if (address) {
      const value = address.rest || address.next;
      if (value && !LABELS.address.test(value)) values.address = stripTableNumbers(value).slice(0, 200);
    }
    const named = afterLabel(lines, LABELS.stayName).find((item) => item.rest && item.rest.length <= 80);
    if (named) values.title = named.rest;
    else if (table && table.head.match(labels.start).index > 2) {
      values.title = table.head.slice(0, table.head.match(labels.start).index).trim(); // "Name  CHECK-IN …"
    } else if (address && address.index > 0) {
      const before = lines[address.index - 1];
      if (before.length >= 3 && before.length <= 80 && !findDates(before, near).length && !/[:]/.test(before)) values.title = before;
    }
    if (brand) values.provider = brand.name;
  }
  return result;
}

// Merges barcode data (it wins) into what the text gave
function addBoardingPass(result, pass, near) {
  const [leg, ...others] = pass.legs;
  const values = result.values;
  result.type = 'flight';
  values.title = `${leg.from} → ${leg.to}`;
  values.confirmationCode = leg.pnr;
  const number = leg.flightNumber ? `${leg.carrier} ${leg.flightNumber}` : '';
  values.provider = [AIRLINES[leg.carrier] || '', number].filter(Boolean).join(' ');
  const date = dateFromDayOfYear(leg.dayOfYear, values.startDate || near);
  if (values.startDate !== date) {
    // The text's day was another flight (or misread): keep only the barcode's day
    delete values.startTime;
    if (values.endDate && values.endDate < date) {
      delete values.endDate;
      delete values.endTime;
    }
  }
  values.startDate = date;
  if (leg.seat) result.seat = leg.seat;
  result.otherLegs = others.map((other) => ({ from: other.from, to: other.to, date: dateFromDayOfYear(other.dayOfYear, date) }));
}

export function readTicket({ lines = [], barcodes = [], fileName = '' } = {}, { near }) {
  const result = readText(cleanLines(lines), near, fileName);
  result.otherLegs = [];
  const pass = barcodes.map(parseBcbp).find(Boolean);
  if (pass) addBoardingPass(result, pass, near);
  return {
    type: result.type,
    values: result.values,
    seat: result.seat,
    carriage: result.carriage,
    otherLegs: result.otherLegs
  };
}
