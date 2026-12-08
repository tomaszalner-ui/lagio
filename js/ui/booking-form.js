// booking-form.js — add a booking (#/trip/:id/bookings/new) or edit one
// (#/trip/:id/bookings/:bookingId/edit).
// BookingForm waits until the trip's bookings are loaded, then shows
// BookingFormFields, which keeps the typed values in local state.
// A new booking can be filled in from a ticket ("Pildyti iš bilieto", or a
// file shared into Lagio): the file is read on the phone (ticket-scan.js,
// modules/ticket-read.js), only empty fields are filled, they are
// highlighted until edited, nothing is saved by itself, and the file is
// attached when the booking is saved.

import { useEffect, useRef, useState } from 'preact/hooks';
import { html } from './html.js';
import { useStore, reloadBookings, reloadDocuments } from '../store.js';
import { addDocument, isLarge } from '../modules/documents.js';
import { filesForNewBooking, clearShare, fileKind } from '../share.js';
import { scanTicket } from '../ticket-scan.js';
import { readTicket } from '../modules/ticket-read.js';
import { todayIso } from '../modules/trips.js';
import { PaperclipIcon, TicketIcon } from './illustrations.js';
import { ConfirmDialog } from './dialog.js';
import { t, currencyName, parseAmount, amountForInput, formatDate, formatFileSize } from '../i18n.js';
import { navigate, paths } from '../router.js';
import { CURRENCIES } from '../modules/trips.js';
import {
  BOOKING_TYPES, validateBooking, bookingNotices, createBooking, updateBooking,
  joinDateTime, splitDateTime, timeLabelKind
} from '../modules/bookings.js';
import { Field } from './field.js';
import { NotFound } from './not-found.js';
import { showToast } from './toast.js';
import { TYPE_INFO, TypeIcon, timeLabels } from './booking-parts.js';

// Error code from validateBooking() -> text key. The date errors use the
// same words as the fields ("Atvykimas… išvykimą"), so they depend on the
// kind of booking: travel, stay, car or other.
const ERROR_TEXT = {
  title: { required: 'bookingForm.error.titleRequired' },
  startAt: {
    requiredWithEnd: {
      travel: 'bookingForm.error.startRequired.travel',
      stay: 'bookingForm.error.startRequired.stay',
      car: 'bookingForm.error.startRequired.car',
      other: 'bookingForm.error.startRequired.other'
    }
  },
  endAt: {
    beforeStart: {
      travel: 'bookingForm.error.endBeforeStart.travel',
      stay: 'bookingForm.error.endBeforeStart.stay',
      car: 'bookingForm.error.endBeforeStart.car',
      other: 'bookingForm.error.endBeforeStart.other'
    }
  },
  price: { invalid: 'bookingForm.error.priceInvalid' }
};

// Notice code from bookingNotices() -> text key
const NOTICE_TEXT = {
  arrivalBeforeDeparture: 'bookingForm.notice.arrivalBeforeDeparture'
};

// Reading a ticket: status -> text key
const TICKET_STATUS_TEXT = { reading: 'ticket.reading', filled: 'ticket.filled', already: 'ticket.already', nothing: 'ticket.nothing' };

// Which input to focus for each error, in screen order
const ERROR_FOCUS = [['title', 'booking-title'], ['startAt', 'booking-startDate'], ['endAt', 'booking-endDate'], ['price', 'booking-price']];

function initialValues(booking, trip) {
  if (!booking) {
    return {
      type: 'flight', title: '', startDate: '', startTime: '', endDate: '', endTime: '',
      provider: '', confirmationCode: '', address: '', priceText: '', currency: trip.currency, note: ''
    };
  }
  const [startDate, startTime] = splitDateTime(booking.startAt);
  const [endDate, endTime] = splitDateTime(booking.endAt);
  return {
    type: booking.type,
    title: booking.title,
    startDate, startTime, endDate, endTime,
    provider: booking.provider,
    confirmationCode: booking.confirmationCode,
    address: booking.address,
    priceText: amountForInput(booking.price, booking.currency),
    currency: booking.currency,
    note: booking.note
  };
}

// Form values -> the shape bookings.js expects
function toBooking(values) {
  return {
    type: values.type,
    title: values.title,
    startAt: joinDateTime(values.startDate, values.startTime),
    endAt: joinDateTime(values.endDate, values.endTime),
    provider: values.provider,
    confirmationCode: values.confirmationCode,
    address: values.address,
    price: parseAmount(values.priceText, values.currency),
    currency: values.currency,
    note: values.note
  };
}

function BookingFormFields({ trip, booking }) {
  const [values, setValues] = useState(() => initialValues(booking, trip));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const latest = useRef(values); // newest values right away (see trip-form.js)
  // Files for this new booking: shared into Lagio (share-screen.js) or
  // picked with "Pildyti iš bilieto"; attached when it is saved
  const [files, setFiles] = useState(() => (booking ? [] : filesForNewBooking(trip.id)));
  const fromShare = useRef(files.length > 0).current;
  // Reading a ticket: '' | 'reading' | 'filled' | 'already' (found, but those
  // fields were filled in already) | 'nothing'; otherLegs = more flights
  const [ticket, setTicket] = useState({ status: '', otherLegs: [] });
  const [filled, setFilled] = useState(() => new Set()); // fields filled from the ticket
  const touched = useRef(new Set()); // fields the user changed (never overwritten)
  const alive = useRef(true);
  const [askLarge, setAskLarge] = useState(null); // a picked file over 20 MB

  useEffect(() => {
    // A shared ticket is read right away
    const first = files.find((file) => fileKind(file) === 'pdf') || files.find((file) => fileKind(file) === 'image');
    if (!booking && first) fillFromTicket(first);
    return () => { alive.current = false; };
  }, []);

  const labels = timeLabels(values.type);
  const kind = timeLabelKind(values.type);
  const isTravel = kind === 'travel';
  const notices = bookingNotices(toBooking(values)); // shown while typing; never block saving
  const backTo = booking ? paths.booking(trip.id, booking.id) : paths.tripBookings(trip.id);

  function set(field, value) {
    latest.current = { ...latest.current, [field]: value };
    setValues(latest.current);
    touched.current.add(field);
    if (filled.has(field)) setFilled((current) => new Set([...current].filter((name) => name !== field)));
    const errorField = { startDate: 'startAt', endDate: 'endAt', priceText: 'price' }[field] || field;
    if (errors[errorField]) setErrors((current) => ({ ...current, [errorField]: undefined }));
  }

  // Reads the ticket and fills in the fields that are still empty
  async function fillFromTicket(file) {
    setTicket({ status: 'reading', otherLegs: [] });
    let result = null;
    try {
      result = readTicket({ ...(await scanTicket(file)), fileName: file.name }, { near: trip.startDate || todayIso() });
    } catch (error) {
      console.error(error); // an unreadable file: the user fills in by hand
    }
    if (!alive.current) return;
    const found = result ? result.values : {};
    const now = latest.current;
    const next = { ...now };
    const marks = new Set(filled);
    const free = (field) => !touched.current.has(field) && !String(now[field] || '').trim();
    const put = (field, value) => {
      if (!value || !free(field)) return;
      next[field] = value;
      marks.add(field);
    };
    put('title', found.title);
    put('startDate', found.startDate);
    if (next.startDate) put('startTime', found.startTime);
    put('endDate', found.endDate);
    if (next.endDate) put('endTime', found.endTime);
    put('provider', found.provider);
    put('confirmationCode', found.confirmationCode);
    put('address', found.address);
    if (found.price && free('priceText') && !touched.current.has('currency')) {
      next.currency = found.currency;
      next.priceText = amountForInput(found.price, found.currency);
      marks.add('priceText');
      marks.add('currency');
    }
    if (result && (result.seat || result.carriage)) {
      put('note', result.carriage && result.seat
        ? t('ticket.carriageSeat', { carriage: result.carriage, seat: result.seat })
        : t('ticket.seat', { seat: result.seat || result.carriage }));
    }
    const anything = marks.size > filled.size;
    if (anything && result.type && !touched.current.has('type') && !filled.has('type')) {
      next.type = result.type;
      marks.add('type');
    }
    latest.current = next;
    setValues(next);
    setFilled(marks);
    const status = anything ? 'filled' : Object.keys(found).length ? 'already' : 'nothing';
    setTicket({ status, otherLegs: (result && result.otherLegs) || [] });
  }

  // "Pildyti iš bilieto": the picked file is read and will be attached
  function pickTicket(event) {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = ''; // the same file can be picked again
    if (!file) return;
    if (isLarge(file)) setAskLarge(file);
    else takeTicket(file);
  }

  function takeTicket(file) {
    setFiles((current) => (current.some((other) => other.name === file.name && other.size === file.size) ? current : [...current, file]));
    fillFromTicket(file);
  }

  function errorText(field) {
    const code = errors[field];
    if (!code) return '';
    const key = ERROR_TEXT[field][code];
    return t(typeof key === 'string' ? key : key[kind]);
  }

  async function save(event) {
    event.preventDefault();
    const input = toBooking(latest.current);
    const found = validateBooking(input);
    setErrors(found);
    const first = ERROR_FOCUS.find(([field]) => found[field]);
    if (first) {
      document.getElementById(first[1])?.focus();
      return;
    }
    setSaving(true);
    try {
      const saved = booking ? await updateBooking(booking.id, input) : await createBooking(trip.id, input);
      await reloadBookings(trip.id);
      if (files.length) await attachFiles(saved.id);
      navigate(paths.booking(trip.id, saved.id), { replace: true });
    } catch (error) {
      console.error(error);
      showToast({ text: t('common.error') });
      setSaving(false);
    }
  }

  // The booking is already saved: a file that fails only gets a message,
  // so saving again cannot make a second booking
  async function attachFiles(bookingId) {
    for (const file of files) {
      try {
        await addDocument(trip.id, file, { bookingId });
      } catch (error) {
        console.error(error);
        showToast({ text: error && error.name === 'QuotaExceededError' ? t('documents.noSpace') : t('documents.addFailed', { name: file.name }) });
      }
    }
    if (fromShare) await clearShare().catch((error) => console.error(error));
    await reloadDocuments(trip.id);
  }

  // A date + time pair (start or end)
  function DateTimeRow({ which, label }) {
    const dateField = which + 'Date';
    const timeField = which + 'Time';
    const errorField = which + 'At';
    return html`
      <fieldset class="field date-time">
        <legend class="field-label">${label}</legend>
        <div class="field-row">
          <input
            id=${'booking-' + dateField}
            class=${'input' + (filled.has(dateField) ? ' is-filled' : '')}
            type="date"
            aria-label=${t('bookingForm.date')}
            value=${values[dateField]}
            min=${which === 'end' && !isTravel ? values.startDate || undefined : undefined}
            aria-invalid=${!!errors[errorField]}
            onInput=${(event) => set(dateField, event.currentTarget.value)}
          />
          <input
            id=${'booking-' + timeField}
            class=${'input' + (filled.has(timeField) ? ' is-filled' : '')}
            type="time"
            aria-label=${t('bookingForm.time')}
            value=${values[timeField]}
            disabled=${!values[dateField]}
            onInput=${(event) => set(timeField, event.currentTarget.value)}
          />
        </div>
        ${errors[errorField] && html`<p class="field-error" role="alert">${errorText(errorField)}</p>`}
        ${!errors[errorField] && notices[errorField] && html`
          <p class="field-note" role="status">${t(NOTICE_TEXT[notices[errorField]])}</p>`}
      </fieldset>`;
  }

  return html`
    <section class="screen">
      <h1 class="screen-title screen-head">
        ${booking ? t('bookingForm.editTitle') : t('bookingForm.newTitle')}
      </h1>
      ${!booking && html`
        <div class="ticket-fill">
          <label class=${'button ticket-fill-button' + (ticket.status === 'reading' ? ' is-disabled' : '')}>
            <${TicketIcon} /><span>${t('ticket.fill')}</span>
            <input type="file" class="visually-hidden" accept="application/pdf,.pdf,image/*"
              disabled=${ticket.status === 'reading'} onChange=${pickTicket} />
          </label>
          ${!ticket.status && html`<p class="muted ticket-fill-hint">${t('ticket.fillHint')}</p>`}
          ${ticket.status && html`
            <p class=${'ticket-status is-' + ticket.status} role="status">
              ${ticket.status === 'reading' && html`<span class="spinner" aria-hidden="true"></span>`}
              <span>${t(TICKET_STATUS_TEXT[ticket.status])}</span>
            </p>`}
          ${ticket.otherLegs.length > 0 && html`
            <p class="ticket-status is-other" role="status">
              ${t('ticket.otherFlights', { flights: ticket.otherLegs.map((leg) => `${leg.from} → ${leg.to}, ${formatDate(leg.date, 'short')}`).join('; ') })}
            </p>`}
        </div>`}
      ${files.length > 0 && html`
        <p class="share-attach" role="status">
          <${PaperclipIcon} />
          <span>${t('bookingForm.sharedFiles', { names: files.map((file) => file.name || t('documents.untitled')).join(', ') })}</span>
        </p>`}

      <form class="form" onSubmit=${save} noValidate>
        <div class="field">
          <span class="field-label" id="booking-type-label">${t('bookingForm.type')}</span>
          <div class="type-picker" role="radiogroup" aria-labelledby="booking-type-label">
            ${BOOKING_TYPES.map((type) => html`
              <button
                type="button"
                key=${type}
                role="radio"
                class=${'type-option' + (values.type === type && filled.has('type') ? ' is-filled' : '')}
                aria-checked=${values.type === type}
                onClick=${() => set('type', type)}
              >
                <${TypeIcon} type=${type} />
                <span>${t(TYPE_INFO[type].key)}</span>
              </button>`)}
          </div>
        </div>

        <${Field} id="booking-title" label=${t('bookingForm.title')} error=${errorText('title')}>
          <input
            id="booking-title"
            class=${'input' + (filled.has('title') ? ' is-filled' : '')}
            type="text"
            value=${values.title}
            placeholder=${t('bookingForm.titlePlaceholder')}
            maxLength="120"
            autocomplete="off"
            aria-invalid=${!!errors.title}
            onInput=${(event) => set('title', event.currentTarget.value)}
          />
        <//>

        ${DateTimeRow({ which: 'start', label: t(labels.start) })}
        ${DateTimeRow({ which: 'end', label: t(labels.end) })}

        <${Field} id="booking-provider" label=${t('bookingForm.provider')}>
          <input
            id="booking-provider"
            class=${'input' + (filled.has('provider') ? ' is-filled' : '')}
            type="text"
            value=${values.provider}
            placeholder=${t('bookingForm.providerPlaceholder')}
            autocomplete="off"
            onInput=${(event) => set('provider', event.currentTarget.value)}
          />
        <//>

        <${Field} id="booking-code" label=${t('bookingForm.code')}>
          <input
            id="booking-code"
            class=${'input input-code' + (filled.has('confirmationCode') ? ' is-filled' : '')}
            type="text"
            value=${values.confirmationCode}
            placeholder=${t('bookingForm.codePlaceholder')}
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
            onInput=${(event) => set('confirmationCode', event.currentTarget.value)}
          />
        <//>

        <${Field} id="booking-address" label=${t('bookingForm.address')}>
          <input
            id="booking-address"
            class=${'input' + (filled.has('address') ? ' is-filled' : '')}
            type="text"
            value=${values.address}
            placeholder=${t('bookingForm.addressPlaceholder')}
            autocomplete="off"
            onInput=${(event) => set('address', event.currentTarget.value)}
          />
        <//>

        <div class="field-row">
          <${Field} id="booking-price" label=${t('bookingForm.price')} error=${errorText('price')}>
            <input
              id="booking-price"
              class=${'input' + (filled.has('priceText') ? ' is-filled' : '')}
              type="text"
              inputmode="decimal"
              value=${values.priceText}
              placeholder=${amountForInput(0, values.currency)}
              aria-invalid=${!!errors.price}
              onInput=${(event) => set('priceText', event.currentTarget.value)}
            />
          <//>
          <${Field} id="booking-currency" label=${t('bookingForm.currency')}>
            <select
              id="booking-currency"
              class=${'input' + (filled.has('currency') ? ' is-filled' : '')}
              value=${values.currency}
              onChange=${(event) => set('currency', event.currentTarget.value)}
            >
              ${CURRENCIES.map((code) => html`
                <option key=${code} value=${code}>${code} · ${currencyName(code)}</option>`)}
            </select>
          <//>
        </div>

        <${Field} id="booking-note" label=${t('bookingForm.note')}>
          <textarea
            id="booking-note"
            class=${'input textarea' + (filled.has('note') ? ' is-filled' : '')}
            rows="3"
            value=${values.note}
            onInput=${(event) => set('note', event.currentTarget.value)}
          ></textarea>
        <//>

        <div class="form-buttons">
          <a class="button" href=${backTo} onClick=${(event) => {
            event.preventDefault();
            navigate(backTo, { replace: true });
          }}>${t('common.cancel')}</a>
          <button type="submit" class="button button-primary" disabled=${saving}>
            ${booking ? t('common.save') : t('bookingForm.create')}
          </button>
        </div>
      </form>
      <${ConfirmDialog}
        open=${!!askLarge}
        title=${t('documents.largeTitle')}
        text=${askLarge ? t('documents.largeText', { name: askLarge.name, size: formatFileSize(askLarge.size) }) : ''}
        confirmLabel=${t('documents.largeConfirm')}
        onCancel=${() => setAskLarge(null)}
        onConfirm=${() => { const file = askLarge; setAskLarge(null); takeTicket(file); }}
      />
    </section>`;
}

export function BookingForm({ tripId, bookingId }) {
  const trips = useStore((s) => s.trips);
  const bookings = useStore((s) => s.bookings);

  useEffect(() => {
    if (bookings.tripId !== tripId) reloadBookings(tripId).catch((error) => console.error(error));
  }, [tripId]);

  const trip = trips.find((item) => item.id === tripId);
  if (!trip) return html`<${NotFound} />`;
  if (bookings.tripId !== tripId) return null; // still loading (a moment)

  if (!bookingId) return html`<${BookingFormFields} trip=${trip} booking=${null} />`;
  const booking = bookings.items.find((item) => item.id === bookingId);
  if (!booking) {
    return html`<${NotFound}
      title=${t('booking.notFoundTitle')}
      text=${t('trips.notFoundText')}
      backHref=${paths.tripBookings(tripId)}
      backLabel=${t('dashboard.tiles.bookings')}
    />`;
  }
  return html`<${BookingFormFields} trip=${trip} booking=${booking} />`;
}
