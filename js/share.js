// share.js — things shared into Lagio from another app (Android's Share menu).
//
// How it works: manifest.json declares a "share target", so an installed
// Lagio shows up in the Share menu. The phone then sends the shared files and
// text to ./share-target. sw.js catches that, keeps everything for a moment
// in the 'lagio-share' cache (a browser store for responses, not IndexedDB)
// and opens #/share. This module reads it back, sorts it and clears it.
// No screen code and no text here.

import { documentKind } from './modules/documents.js';
import { parseMapsText } from './modules/maps-text.js';

const SHARE_CACHE = 'lagio-share';
const META_PATH = 'share-inbox/meta'; // same address as in sw.js

// A share nobody handled is dropped after a day
export const SHARE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const metaUrl = () => new URL(META_PATH, location.href).href;

// Reads the waiting share, or null. Returns
// { receivedAt, title, text, url, files: [File] }
export async function loadShare({ now = Date.now() } = {}) {
  // caches.open() would create an empty cache, so look first
  if (!('caches' in window) || !(await caches.has(SHARE_CACHE))) return null;
  const cache = await caches.open(SHARE_CACHE);
  const response = await cache.match(metaUrl());
  if (!response) return null;
  const meta = await response.json();
  if (!(now - Date.parse(meta.receivedAt) <= SHARE_MAX_AGE_MS)) {
    await clearShare();
    return null;
  }
  const files = [];
  for (const item of meta.files || []) {
    const stored = await cache.match(new URL(item.key, location.href).href);
    if (!stored) continue;
    const blob = await stored.blob();
    files.push(new File([blob], item.name || '', { type: item.type || blob.type }));
  }
  return { receivedAt: meta.receivedAt, title: lines(meta.title), text: lines(meta.text), url: lines(meta.url), files };
}

// Shared text may come with Windows line breaks (\r\n); keep plain \n
const lines = (value) => String(value || '').replace(/\r\n?/g, '\n');

// Is something waiting? (for the strip on Home)
export async function hasShare() {
  return (await loadShare()) !== null;
}

// Forgets the share (after it was saved somewhere, or discarded)
export async function clearShare() {
  bookingHandoff = null;
  placeHandoff = null;
  if ('caches' in window) await caches.delete(SHARE_CACHE);
}

// 'pdf', 'image' or 'other' — only PDFs and images can become documents
export function fileKind(file) {
  return documentKind({ mimeType: file.type, name: file.name });
}

// Splits the files into the ones Lagio can keep and the rest
export function sortFiles(files) {
  const usable = files.filter((file) => fileKind(file) !== 'other');
  const unusable = files.filter((file) => fileKind(file) === 'other');
  return { usable, unusable };
}

// Title, text and link as one text, without repeating the link
export function sharedText({ title = '', text = '', url = '' }) {
  const parts = [];
  const body = String(text).trim();
  const link = String(url).trim();
  const head = String(title).trim();
  if (head && !body.startsWith(head)) parts.push(head);
  if (body) parts.push(body);
  if (link && !body.includes(link)) parts.push(link);
  return parts.join('\n');
}

// A Google Maps place read from the shared text (see maps-text.js):
// { name, address, mapsUrl, lat, lng }, or null when there is no Maps link
export function placeFromShare(share) {
  return parseMapsText(share.title, share.text, share.url);
}

// The note made from shared text: a shared title becomes the note's title,
// everything else stays in the body (where phone numbers and links can be
// tapped; the notes list shows the body's first line when there is no title).
export function noteFromShare(share) {
  const title = String(share.title || '').trim();
  const all = sharedText({ text: share.text, url: share.url });
  if (title && all.startsWith(title)) return { title, body: all.slice(title.length).trim() };
  return { title, body: all };
}

// ---------- shared files → a new booking ----------
// The share screen hands the files to the booking form, which attaches them
// when the booking is saved. Kept in memory only: the share itself stays in
// the cache until then, so nothing is lost if the form is left.
let bookingHandoff = null;

export function handFilesToBooking(tripId, files) {
  bookingHandoff = { tripId, files };
}

// The files waiting for a new booking of this trip ([] if none)
export function filesForNewBooking(tripId) {
  return bookingHandoff && bookingHandoff.tripId === tripId ? bookingHandoff.files : [];
}

// ---------- a shared Google Maps place → the trip's plan ----------
// Same idea: the plan screen opens its form filled with the place. Taken
// once, so the form does not open again each time the plan is shown.
let placeHandoff = null;

export function handPlaceToPlan(tripId, place) {
  placeHandoff = { tripId, place };
}

export function takePlaceForPlan(tripId) {
  if (!placeHandoff || placeHandoff.tripId !== tripId) return null;
  const { place } = placeHandoff;
  placeHandoff = null;
  return place;
}
