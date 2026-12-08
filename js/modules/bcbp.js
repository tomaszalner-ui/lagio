// modules/bcbp.js — reads the barcode on a boarding pass (IATA "BCBP",
// Resolution 792). Every airline uses the same layout of fixed-width parts:
//
//   M1JONAITIS/JONAS      EABC123 VNOSTNFR 2861 354Y017C0012 100
//   │││                   ││      │  │  │  │    │  ││   │    │└ size of the
//   │││                   ││      │  │  │  │    │  ││   │    │  optional part
//   │││                   ││      │  │  │  │    │  ││   │    └ passenger status
//   │││                   ││      │  │  │  │    │  ││   └ check-in number
//   │││                   ││      │  │  │  │    │  │└ seat
//   │││                   ││      │  │  │  │    │  └ cabin class
//   │││                   ││      │  │  │  │    └ day of the year (354 = 20 Dec)
//   │││                   ││      │  │  │  └ flight number
//   │││                   ││      │  │  └ airline
//   │││                   ││      │  └ to
//   │││                   ││      └ from
//   │││                   │└ booking code (PNR)
//   │││                   └ e-ticket mark
//   ││└ passenger name (20 characters)
//   │└ number of flights in this barcode
//   └ format
// No screen code and no text here.

// Airline names by their two-letter code (the ones Lithuanian travellers
// meet most; others show just the code)
export const AIRLINES = {
  FR: 'Ryanair', RK: 'Ryanair', W6: 'Wizz Air', W4: 'Wizz Air', W9: 'Wizz Air', BT: 'airBaltic',
  LO: 'LOT', LH: 'Lufthansa', SK: 'SAS', AY: 'Finnair', KL: 'KLM', AF: 'Air France',
  BA: 'British Airways', U2: 'easyJet', EC: 'easyJet', DS: 'easyJet', TK: 'Turkish Airlines',
  DY: 'Norwegian', D8: 'Norwegian', VY: 'Vueling', IB: 'Iberia', AZ: 'ITA Airways',
  OS: 'Austrian', LX: 'Swiss', A3: 'Aegean', EW: 'Eurowings', TP: 'TAP Air Portugal',
  EI: 'Aer Lingus', QR: 'Qatar Airways', EK: 'Emirates', PS: 'UIA', PC: 'Pegasus',
  HV: 'Transavia', TO: 'Transavia', SN: 'Brussels Airlines', FI: 'Icelandair', V7: 'Volotea',
  OU: 'Croatia Airlines', JU: 'Air Serbia', RO: 'TAROM', LG: 'Luxair', KM: 'KM Malta Airlines',
  BJ: 'Nouvelair', FZ: 'flydubai', W2: 'FlexFlight', '6H': 'Israir', LY: 'El Al'
};

// '0341 ' -> '341', '2861A' -> '2861A'
function cleanFlightNumber(value) {
  const match = String(value).trim().match(/^0*(\d{1,4}[A-Z]?)$/);
  return match ? match[1] : '';
}

// '017C' -> '17C'; 'INF ' or '    ' -> ''
function cleanSeat(value) {
  const match = String(value).trim().match(/^0*(\d{1,3}[A-Z])$/);
  return match ? match[1] : '';
}

// The barcode text -> { passenger, legs: [{ pnr, from, to, carrier,
// flightNumber, dayOfYear, seat }] }, or null if it is not a boarding pass
export function parseBcbp(raw) {
  const text = String(raw || '');
  if (!/^M[1-9]/.test(text) || text.length < 60) return null;
  const count = Number(text[1]);
  const passenger = text.slice(2, 22).trim();
  const legs = [];
  let at = 23;
  for (let index = 0; index < count && text.length >= at + 37; index += 1) {
    const part = (from, length) => text.slice(at + from, at + from + length);
    const leg = {
      pnr: part(0, 7).trim(),
      from: part(7, 3).trim(),
      to: part(10, 3).trim(),
      carrier: part(13, 3).trim(),
      flightNumber: cleanFlightNumber(part(16, 5)),
      dayOfYear: Number(part(21, 3)),
      seat: cleanSeat(part(25, 4))
    };
    const optional = parseInt(part(35, 2), 16);
    const valid = /^[A-Z]{3}$/.test(leg.from) && /^[A-Z]{3}$/.test(leg.to) && /^[A-Z0-9]{2,3}$/.test(leg.carrier)
      && /^[A-Z0-9]{5,7}$/.test(leg.pnr) && leg.dayOfYear >= 1 && leg.dayOfYear <= 366;
    if (!valid || !Number.isFinite(optional)) break;
    legs.push(leg);
    at += 37 + optional;
  }
  return legs.length ? { passenger, legs } : null;
}

// Day of the year (no year is written) -> '2026-12-20': the year that puts
// it closest to `nearIso` (the trip's start, or today)
export function dateFromDayOfYear(dayOfYear, nearIso) {
  const [y, m, d] = nearIso.split('-').map(Number);
  const near = Date.UTC(y, m - 1, d);
  let best = null;
  for (const year of [y - 1, y, y + 1]) {
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    if (dayOfYear > (isLeap ? 366 : 365)) continue;
    const time = Date.UTC(year, 0, dayOfYear);
    if (!best || Math.abs(time - near) < Math.abs(best - near)) best = time;
  }
  return best === null ? '' : new Date(best).toISOString().slice(0, 10);
}
