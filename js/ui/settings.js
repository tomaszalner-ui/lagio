// settings.js — "Nustatymai" (#/settings), opened with ⚙ in the top bar:
// the backup of all trips (export), the language, the automatic exchange
// rate switch, and links to Apie Lagio, Privatumas and Kas naujo.

import { useEffect, useState } from 'preact/hooks';
import { autoRatesOn, setAutoRates } from '../rates.js';
import { html } from './html.js';
import { useStore } from '../store.js';
import { t, setLanguage } from '../i18n.js';
import { paths } from '../router.js';
import { ExportDialog } from './export-dialog.js';
import { ChevronLeft, ShieldIcon } from './illustrations.js';

const LANGUAGES = [
  { code: 'lt', name: 'language.name.lt' },
  { code: 'en', name: 'language.name.en' }
];

export function Settings() {
  const trips = useStore((s) => s.trips);
  const lang = useStore((s) => s.lang);
  const [exporting, setExporting] = useState(false);
  const [ratesOn, setRatesOn] = useState(true);

  useEffect(() => {
    autoRatesOn().then(setRatesOn).catch((error) => console.error(error));
  }, []);

  function changeRates(on) {
    setRatesOn(on);
    setAutoRates(on).catch((error) => console.error(error));
  }

  return html`
    <section class="screen">
      <a class="back-link" href=${paths.home()}><${ChevronLeft} /><span>${t('home.title')}</span></a>
      <h1 class="screen-title screen-head">${t('settings.title')}</h1>

      <section class="settings-card">
        <h2 class="settings-title"><${ShieldIcon} />${t('settings.backupTitle')}</h2>
        <p class="settings-text">${t('settings.backupText')}</p>
        ${trips.length > 0
          ? html`<button type="button" class="button button-primary" onClick=${() => setExporting(true)}>${t('settings.exportAll')}</button>`
          : html`<p class="settings-text muted">${t('settings.noTrips')}</p>`}
        <p class="settings-text muted">${t('settings.restoreText')}</p>
      </section>

      <section class="settings-card">
        <h2 class="settings-title">${t('settings.languageTitle')}</h2>
        <div class="settings-lang" role="group" aria-label=${t('language.label')}>
          ${LANGUAGES.map(({ code, name }) => html`
            <button type="button" key=${code} lang=${code} class=${'button' + (code === lang ? ' button-primary' : '')}
              aria-pressed=${code === lang} onClick=${() => setLanguage(code).catch((error) => console.error(error))}>
              ${t(name)}
            </button>`)}
        </div>
      </section>

      <section class="settings-card">
        <h2 class="settings-title">${t('settings.ratesTitle')}</h2>
        <label class="switch-row" for="auto-rates">
          <span>${t('settings.ratesLabel')}</span>
          <input id="auto-rates" class="switch" type="checkbox" role="switch" checked=${ratesOn}
            onChange=${(event) => changeRates(event.currentTarget.checked)} />
        </label>
        <p class="settings-text muted">${t(ratesOn ? 'settings.ratesOnText' : 'settings.ratesOffText')}</p>
      </section>

      <nav class="settings-links">
        <a class="settings-link" href=${paths.about()}>${t('about.title')}</a>
        <a class="settings-link" href=${paths.privacy()}>${t('privacy.title')}</a>
        <a class="settings-link" href=${paths.news()}>${t('news.title')}</a>
      </nav>

      ${exporting && html`<${ExportDialog} all=${true} onClose=${() => setExporting(false)} />`}
    </section>`;
}
