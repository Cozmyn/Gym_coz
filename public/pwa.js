import {$,txt} from './ui.js';

// Keep complete cached releases together. Never force a waiting worker to
// take over while another tab or an active workout might use the old release.
export function registerPwa(notify = () => {}) {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') {
    txt('offlineReadiness', 'Browserul nu permite instalarea aplicației.');
    return;
  }
  navigator.serviceWorker.register('./sw.js').then(reg => {
    function state() {
      const waiting = !!reg.waiting;
      const notice = 'Actualizare disponibilă · încheie antrenamentele, închide toate filele GYM și redeschide online.';
      $('pwaUpdate').hidden = !waiting;
      txt('pwaUpdate', waiting ? notice : '');
      txt('offlineReadiness', waiting ? notice : navigator.serviceWorker.controller
        ? 'Aplicația este instalabilă. Datele necesită conexiune.'
        : 'Se pregătesc fișierele aplicației…');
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
    txt('offlineReadiness', 'Fișierele aplicației nu au putut fi pregătite. Verifică HTTPS și spațiul.');
    notify('Fișierele aplicației nu au putut fi pregătite.');
  });
}
