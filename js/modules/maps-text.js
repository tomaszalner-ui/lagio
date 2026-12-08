// modules/maps-text.js — reads a Google Maps place from shared or pasted text.
// Only the text is read: the link is kept so the user can tap it later, but
// Lagio never opens or fetches it. No screen code and no text here.
//
// Google Maps shares a place as a few lines, for example
//   Vilniaus katedra
//   Katedros a. 1, Vilnius, 01143 Vilniaus m. sav.
//   (link) maps.app.goo.gl/AbC123
// and a dropped pin as coordinates plus a link. The exact lines differ by
// app version and language, so every part is optional.

// A Google Maps link (short or long form) anywhere in a text
const MAPS_LINK = /\bmaps\.app\.goo\.gl\/|\bgoo\.gl\/maps\/|\bgoogle\.[a-z.]+\/maps\b|\bmaps\.google\.[a-z.]+\//i;
const ANY_LINK = /https?:\/\/[^\s<>"]+/gi;
// "54.687157, 25.279652" on a line of its own
const COORD_LINE = /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/;

const MAX_NAME = 100;
const MAX_ADDRESS = 200;

export function hasMapsLink(text) {
  return MAPS_LINK.test(String(text || ''));
}

// The link if it is a real Google Maps address on https, else ''.
// Kept on plan items, so it must never be anything else (e.g. "javascript:").
export function safeMapsUrl(value) {
  let url;
  try {
    url = new URL(String(value || '').trim().replace(/^http:\/\//i, 'https://'));
  } catch {
    return '';
  }
  if (url.protocol !== 'https:') return '';
  const host = url.hostname.toLowerCase();
  const path = url.pathname;
  // google.com, google.lt, google.co.uk, google.com.au — not google.com.evil.net
  const ok = host === 'maps.app.goo.gl'
    || (host === 'goo.gl' && path.startsWith('/maps'))
    || /^maps\.google\.(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host)
    || (/^(?:www\.)?google\.(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host) && path.startsWith('/maps'));
  return ok ? url.href : '';
}

// Both numbers in range, or null
function coords(lat, lng) {
  const a = Number(lat);
  const b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 90 || Math.abs(b) > 180) return null;
  return { lat: a, lng: b };
}

// Coordinates written in a long Maps link: the place's pin (!3d…!4d…),
// a search (?q=54.68,25.27) or the map's centre (@54.68,25.27,15z)
function coordsFromLink(link) {
  const text = decodeSafe(link);
  const pin = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pin) return coords(pin[1], pin[2]);
  const query = text.match(/[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)(?:[&#]|$)/);
  if (query) return coords(query[1], query[2]);
  const centre = text.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (centre) return coords(centre[1], centre[2]);
  return null;
}

// The place's name inside a long link: …/maps/place/Vilniaus+katedra/@…
function nameFromLink(link) {
  const match = link.match(/\/maps\/place\/([^/?#@]+)/);
  if (!match) return '';
  return decodeSafe(match[1].replace(/\+/g, ' ')).trim();
}

function decodeSafe(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// Reads { name, address, mapsUrl, lat, lng } from the parts of a share
// (title, text, link) or from one pasted text. null if there is no Maps link.
export function parseMapsText(...parts) {
  const all = parts.map((part) => String(part || '')).join('\n').replace(/\r\n?/g, '\n');
  const link = (all.match(ANY_LINK) || [])
    .map((found) => found.replace(/[).,;!?]+$/, ''))
    .find((found) => MAPS_LINK.test(found) && safeMapsUrl(found));
  if (!link) return null;

  const title = String(parts.length > 1 ? parts[0] || '' : '').trim().replace(ANY_LINK, '').trim();
  const seen = new Set();
  let lines = all.split('\n')
    .map((line) => line.replace(ANY_LINK, '').replace(/\s+/g, ' ').trim().replace(/^[,;:–-]\s*|\s*[,;:–-]$/g, ''))
    .filter((line) => {
      const key = line.toLowerCase();
      if (!line || seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  let place = coordsFromLink(link);
  lines = lines.filter((line) => {
    const match = line.match(COORD_LINE);
    if (!match) return true;
    place = place || coords(match[1], match[2]);
    return false;
  });

  // The shared title is the name; otherwise the first line is
  let name = '';
  if (title && !COORD_LINE.test(title)) {
    name = title;
    lines = lines.filter((line) => line.toLowerCase() !== title.toLowerCase());
  } else {
    name = lines.shift() || '';
  }
  // "Name, street, city" on one line: the part before the first comma
  if (!title && lines.length === 0 && name.split(',').length >= 3) {
    const [first, ...rest] = name.split(',');
    name = first.trim();
    lines = [rest.join(',').trim()];
  }
  name = name || nameFromLink(link) || (place ? `${place.lat}, ${place.lng}` : '');

  return {
    name: name.slice(0, MAX_NAME),
    address: lines.join(', ').slice(0, MAX_ADDRESS),
    mapsUrl: safeMapsUrl(link),
    lat: place ? place.lat : null,
    lng: place ? place.lng : null
  };
}
