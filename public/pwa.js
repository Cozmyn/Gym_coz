import {$,txt} from './ui.js';

// Keep complete cached releases together. Never force a waiting worker to
// take over while another tab or an active workout might use the old release.
export function registerPwa(notify = () => {}) {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') {
    txt('offlineReadiness', 'Browserul nu permite instalarea offline.');
    return;
  }
  navigator.serviceWorker.register('./sw.js').then(reg => {
    function state() {
      const waiting = !!reg.waiting;
      const notice = 'Actualizare disponibilă · încheie antrenamentele, închide toate filele GYM și redeschide online.';
      $('pwaUpdate').hidden = !waiting;
      txt('pwaUpdate', waiting ? notice : '');
      txt('offlineReadiness', waiting ? notice : navigator.serviceWorker.controller
        ? 'Fișiere offline pregătite.'
        : 'Se pregătesc fișierele offline…');
    }
    function watch() {
      reg.installing?.addEventListener('statechange', state);
      state();
    }
    reg.addEventListener('updatefound', watch);
    watch();
    navigator.serviceWorker.ready.then(state);
    navigator.serviceWorker.addEventListener('controllerchange', state);
  }).catch(() => {
    txt('offlineReadiness', 'Cache offline indisponibil. Verifică HTTPS și spațiul.');
    notify('Cache offline indisponibil.');
  });
}
