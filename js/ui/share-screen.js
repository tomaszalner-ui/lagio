// share-screen.js — "Gauta į Lagio" (#/share): what was shared from another
// app (see js/share.js), which trip it belongs to, and where to save it:
//   PDF / image -> a new booking (attached when it is saved), an existing
//                  booking, or the trip's other documents
//   Google Maps place -> the trip's plan (the plan item form opens filled in;
//                  a day or "Norimos vietos") or a note
//   other text  -> a note

import { useEffect, useState } from 'preact/hooks';
import { html } from './html.js';
import { useStore, reloadBookings, reloadDocuments, reloadNotes } from '../store.js';
import { t, formatFileSize } from '../i18n.js';
import { navigate, paths } from '../router.js';
import { groupTrips } from '../modules/trips.js';
import { addDocument, isLarge } from '../modules/documents.js';
import { createNote } from '../modules/notes.js';
import {
  loadShare, clearShare, sortFiles, fileKind, sharedText, placeFromShare, noteFromShare, handFilesToBooking, handPlaceToPlan
} from '../share.js';
import { EmptyState } from './empty-state.js';
import { ConfirmDialog } from './dialog.js';
import { showToast } from './toast.js';
import { ChevronLeft, FileIcon, ImageIcon, NoteIcon, PlusIcon, ImportIcon, PinIcon } from './illustrations.js';

// Current and upcoming trips first, then undated, then past; no archived ones
function tripChoices(trips) {
  const groups = groupTrips(trips.filter((trip) => !trip.archived));
  return [...groups.current, ...groups.undated, ...groups.past];
}

function ReceivedFiles({ files, unusable }) {
  return html`
    <ul class="share-files">
      ${files.map((file, index) => html`
        <li key=${'ok-' + index} class="share-file">
          ${fileKind(file) === 'image' ? html`<${ImageIcon} />` : html`<${FileIcon} />`}
          <span class="share-file-name">${file.name || t('documents.untitled')}</span>
          <span class="muted">${formatFileSize(file.size)}</span>
        </li>`)}
      ${unusable.map((file, index) => html`
        <li key=${'no-' + index} class="share-file share-file-skipped">
          <${FileIcon} />
          <span class="share-file-name">${t('share.unsupported', { name: file.name || t('documents.untitled') })}</span>
        </li>`)}
    </ul>`;
}

// Shared text: a Google Maps place as name and address, other text as it is
function Received({ place, text }) {
  if (!place) return html`<p class="share-text">${text}</p>`;
  return html`
    <div class="share-place">
      <${PinIcon} />
      <span>
        <strong class="share-place-name">${place.name || t('share.placeNoName')}</strong>
        ${place.address && html`<span class="muted share-place-address">${place.address}</span>`}
      </span>
    </div>`;
}

export function ShareScreen() {
  const trips = useStore((s) => s.trips);
  const bookings = useStore((s) => s.bookings);
  const [share, setShare] = useState(undefined); // undefined = still reading
  const choices = tripChoices(trips);
  const [tripId, setTripId] = useState(choices[0] ? choices[0].id : '');
  const [target, setTarget] = useState('newBooking'); // newBooking | booking | trip
  const [textTarget, setTextTarget] = useState('plan'); // plan | note (a Maps place)
  const [bookingId, setBookingId] = useState('');
  const [busy, setBusy] = useState(false);
  const [askLarge, setAskLarge] = useState(false);

  useEffect(() => {
    loadShare().then(setShare).catch((error) => {
      console.error(error);
      setShare(null);
    });
  }, []);

  // Trips may load a moment after this screen: then pick the first one
  useEffect(() => {
    if (!tripId && choices[0]) setTripId(choices[0].id);
  }, [trips]);

  // The chosen trip's bookings, for "Esama rezervacija"
  useEffect(() => {
    if (tripId) reloadBookings(tripId).catch((error) => console.error(error));
  }, [tripId]);
  const tripBookings = bookings.tripId === tripId ? bookings.items : [];
  useEffect(() => {
    setBookingId(tripBookings[0] ? tripBookings[0].id : '');
    if (target === 'booking' && tripBookings.length === 0) setTarget('newBooking');
  }, [bookings]);

  const back = html`<a class="back-link" href=${paths.home()}><${ChevronLeft} /><span>${t('home.title')}</span></a>`;

  if (share === undefined) return html`<section class="screen">${back}</section>`;

  const { usable, unusable } = share ? sortFiles(share.files) : { usable: [], unusable: [] };
  const text = share ? sharedText(share) : '';
  const hasFiles = usable.length > 0;
  const place = share && !hasFiles ? placeFromShare(share) : null;
  const toPlan = place && textTarget === 'plan';

  if (!share || (!hasFiles && !text)) {
    return html`
      <section class="screen">
        ${back}
        <${EmptyState} illustration=${html`<${ImportIcon} />`} title=${t('share.emptyTitle')} text=${t('share.emptyText')}>
          <a class="button" href=${paths.home()}>${t('home.title')}</a>
        <//>
      </section>`;
  }

  if (choices.length === 0) {
    return html`
      <section class="screen">
        ${back}
        <h1 class="screen-title screen-head">${t('share.title')}</h1>
        ${hasFiles ? html`<${ReceivedFiles} files=${usable} unusable=${unusable} />` : html`<${Received} place=${place} text=${text} />`}
        <${EmptyState} title=${t('share.noTripsTitle')} text=${t('share.noTripsText')}>
          <a class="button button-primary" href=${paths.tripNew()}><${PlusIcon} /><span>${t('home.createFirst')}</span></a>
        <//>
      </section>`;
  }

  async function discard() {
    await clearShare().catch((error) => console.error(error));
    navigate(paths.home(), { replace: true });
  }

  // Files into the trip's documents or an existing booking
  async function addFiles() {
    const toBooking = target === 'booking' ? bookingId : null;
    let added = 0;
    for (const file of usable) {
      try {
        await addDocument(tripId, file, { bookingId: toBooking });
        added += 1;
      } catch (error) {
        console.error(error);
        showToast({ text: error && error.name === 'QuotaExceededError' ? t('documents.noSpace') : t('documents.addFailed', { name: file.name }) });
      }
    }
    await reloadDocuments(tripId);
    if (added === 0) return setBusy(false);
    await clearShare();
    showToast({ text: t('documents.added', { count: added }) });
    navigate(toBooking ? paths.booking(tripId, toBooking) : paths.tripBookings(tripId), { replace: true });
  }

  async function saveNote() {
    const note = await createNote(tripId, noteFromShare(share));
    await reloadNotes(tripId);
    await clearShare();
    showToast({ text: t('share.noteSaved') });
    navigate(paths.note(tripId, note.id), { replace: true });
  }

  async function go() {
    setBusy(true);
    try {
      if (toPlan) {
        handPlaceToPlan(tripId, place);
        return navigate(paths.tripItinerary(tripId), { replace: true });
      }
      if (!hasFiles) return await saveNote();
      if (target === 'newBooking') {
        handFilesToBooking(tripId, usable);
        return navigate(paths.bookingNew(tripId), { replace: true });
      }
      await addFiles();
    } catch (error) {
      console.error(error);
      showToast({ text: t('common.error') });
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (hasFiles && usable.some(isLarge)) setAskLarge(true); // asked once, before any file is added
    else go();
  }

  const firstLarge = usable.find(isLarge);
  const option = (value, label, hint, disabled = false, [current, choose] = [target, setTarget]) => html`
    <label class=${'share-option' + (disabled ? ' is-disabled' : '')}>
      <input type="radio" name="share-target" value=${value} checked=${current === value} disabled=${disabled || busy}
        onChange=${() => choose(value)} />
      <span><strong>${label}</strong>${hint && html`<span class="muted share-option-hint">${hint}</span>`}</span>
    </label>`;

  return html`
    <section class="screen">
      ${back}
      <h1 class="screen-title screen-head">${t('share.title')}</h1>
      <form class="form" onSubmit=${submit}>
        ${hasFiles
          ? html`<${ReceivedFiles} files=${usable} unusable=${unusable} />`
          : html`<${Received} place=${place} text=${text} />`}

        <div class="field">
          <label class="field-label" for="share-trip">${t('share.trip')}</label>
          <select id="share-trip" class="input" value=${tripId} disabled=${busy} onChange=${(event) => setTripId(event.currentTarget.value)}>
            ${choices.map((trip) => html`<option key=${trip.id} value=${trip.id}>${trip.name}</option>`)}
          </select>
        </div>

        ${hasFiles ? html`
          <fieldset class="field share-options">
            <legend class="field-label">${t('share.whereTitle')}</legend>
            ${option('newBooking', t('share.newBooking'), t('share.newBookingHint'))}
            ${option('booking', t('share.existingBooking'), tripBookings.length ? '' : t('share.noBookings'), tripBookings.length === 0)}
            ${target === 'booking' && tripBookings.length > 0 && html`
              <select id="share-booking" class="input share-booking" aria-label=${t('share.existingBooking')} value=${bookingId}
                disabled=${busy} onChange=${(event) => setBookingId(event.currentTarget.value)}>
                ${tripBookings.map((booking) => html`<option key=${booking.id} value=${booking.id}>${booking.title}</option>`)}
              </select>`}
            ${option('trip', t('documents.otherTitle'), t('share.tripDocumentsHint'))}
          </fieldset>`
        : place ? html`
          <fieldset class="field share-options">
            <legend class="field-label">${t('share.whereTitle')}</legend>
            ${option('plan', t('share.toPlan'), t('share.toPlanHint'), false, [textTarget, setTextTarget])}
            ${option('note', t('share.asNote'), t('share.asNoteHint'), false, [textTarget, setTextTarget])}
          </fieldset>`
        : html`
          <p class="muted share-note-hint"><${NoteIcon} /><span>${t('share.noteHint')}</span></p>`}

        <div class="form-buttons">
          <button type="button" class="button" disabled=${busy} onClick=${discard}>${t('share.discard')}</button>
          <button type="submit" class="button button-primary" disabled=${busy}>
            ${toPlan ? t('share.continue') : !hasFiles ? t('share.saveNote') : target === 'newBooking' ? t('share.continue') : t('share.add')}
          </button>
        </div>
      </form>
      <${ConfirmDialog}
        open=${askLarge}
        title=${t('documents.largeTitle')}
        text=${firstLarge ? t('documents.largeText', { name: firstLarge.name, size: formatFileSize(firstLarge.size) }) : ''}
        confirmLabel=${t('documents.largeConfirm')}
        onCancel=${() => setAskLarge(false)}
        onConfirm=${() => { setAskLarge(false); go(); }}
      />
    </section>`;
}
