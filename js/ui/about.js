// about.js — "Apie Lagio" (#/about) and "Privatumas" (#/privacy).
// Plain pages of text from the language files; the e-mail address and the
// host come from config.js, the exchange-rate source from rates.js.

import { html } from './html.js';
import { t, formatDate } from '../i18n.js';
import { paths } from '../router.js';
import { APP_VERSION } from '../version.js';
import { CONTACT_EMAIL, HOSTING_NAME } from '../config.js';
import { RATES_SOURCE } from '../rates.js';
import { ChevronLeft } from './illustrations.js';

// Change this date whenever the privacy text changes
const PRIVACY_UPDATED = '2026-12-08';

// The feedback link: opens the phone's mail app with the version in the subject
function MailLink() {
  const subject = encodeURIComponent(t('app.version', { version: APP_VERSION }));
  return html`<a href=${'mailto:' + CONTACT_EMAIL + '?subject=' + subject}>${CONTACT_EMAIL}</a>`;
}

function Back({ href, label }) {
  return html`<a class="back-link" href=${href}><${ChevronLeft} /><span>${label}</span></a>`;
}

export function About() {
  return html`
    <section class="screen page-text">
      <${Back} href=${paths.home()} label=${t('home.title')} />
      <h1 class="screen-title screen-head">${t('about.title')}</h1>
      <p>${t('about.intro')}</p>

      <h2 class="page-heading">${t('about.dataTitle')}</h2>
      <p>${t('about.dataText')}</p>
      <p><a href=${paths.privacy()}>${t('privacy.title')}</a></p>

      <h2 class="page-heading">${t('about.backupTitle')}</h2>
      <p>${t('about.backupText')}</p>
      <p><a class="button button-small" href=${paths.settings()}>${t('settings.exportAll')}</a></p>

      <h2 class="page-heading">${t('about.feedbackTitle')}</h2>
      <p>${CONTACT_EMAIL ? html`${t('about.feedbackText')} <${MailLink} />` : t('about.feedbackLater')}</p>

      <h2 class="page-heading">${t('about.versionTitle')}</h2>
      <p>${t('app.version', { version: APP_VERSION })} · <a href=${paths.news()}>${t('news.title')}</a></p>
    </section>`;
}

export function Privacy() {
  const points = [
    t('privacy.noData'),
    t('privacy.onDevice'),
    t('privacy.tickets'),
    t('privacy.rates', { source: RATES_SOURCE.name, host: RATES_SOURCE.host }),
    t('privacy.hosting', { host: HOSTING_NAME }),
    t('privacy.maps'),
    t('privacy.files')
  ];
  return html`
    <section class="screen page-text">
      <${Back} href=${paths.about()} label=${t('about.title')} />
      <h1 class="screen-title screen-head">${t('privacy.title')}</h1>
      <p>${t('privacy.intro')}</p>
      <ul class="page-list">
        ${points.map((text, index) => html`<li key=${index}>${text}</li>`)}
      </ul>
      ${CONTACT_EMAIL && html`<p>${t('privacy.contact')} <${MailLink} /></p>`}
      <p class="page-updated">${t('privacy.updated', { date: formatDate(PRIVACY_UPDATED, 'medium') })}</p>
    </section>`;
}
