import { createSpotify } from './spotify.js';
import { $, txt } from './ui.js';

// Owns the Spotify controls and configuration lifecycle; the OAuth client is separate.
export function createSpotifyUI({ profile, canConnect, hasSession, notify, openDialog }) {
  let spotifyView = {
    status: 'loading',
    connected: false,
    busy: false,
    playing: null,
    feedback: '',
    error: false,
  };
  function updateSpotifyUI(state) {
    spotifyView = state;
    const b = $('spotifyControl'),
      n = $('spotifyNext');
    b.textContent = state.connected ? (state.busy ? '…' : state.playing === true ? 'Ⅱ' : '▶') : '♫';
    b.classList.toggle('connected', state.connected);
    b.disabled = state.busy;
    b.setAttribute('aria-label', state.connected ? 'Spotify Play/Pauză' : 'Conectare Spotify');
    b.title = state.connected ? 'Spotify Play/Pauză' : 'Spotify';
    n.disabled = !state.connected || state.busy;
    n.classList.toggle('connected', state.connected);
    $('homeSpotify').textContent = state.connected ? '♫ Spotify conectat' : '♫ Conectează Spotify';
    if ($('homeSpotifyStatus'))
      txt(
        'homeSpotifyStatus',
        state.feedback ||
          (state.connected
            ? 'Cont Spotify autorizat'
            : state.status === 'configured'
              ? 'Cont Spotify neconectat'
              : state.status === 'loading'
                ? 'Se verifică integrarea Spotify…'
                : state.status === 'unavailable'
                  ? 'Spotify: configurație indisponibilă offline'
                  : state.status === 'invalid'
                    ? 'Spotify: Client ID invalid pe server'
                    : 'Spotify: neconfigurat pe server'),
      );
    renderSpotifyDialog();
  }
  function renderSpotifyDialog() {
    if (!$('spotifyConnect')) return;
    const v = spotifyView,
      ready = v.status === 'configured',
      connected = v.connected;
    $('spotifyConnect').hidden = connected;
    $('spotifyConnect').disabled = !ready || v.busy;
    $('spotifyConnect').textContent = v.busy ? 'Se conectează…' : 'Conectează contul Spotify';
    $('spotifyToggle').hidden = !connected;
    $('spotifyNextDialog').hidden = !connected;
    $('spotifyDisconnect').hidden = !connected;
    for (const id of ['spotifyToggle', 'spotifyNextDialog', 'spotifyDisconnect'])
      $(id).disabled = v.busy || !connected;
    $('spotifyRetry').hidden = ready || v.status === 'loading';
    $('spotifyRetry').disabled = v.busy;
    $('spotifySetup').hidden = ready || v.status === 'loading';
    txt(
      'spotifyState',
      connected
        ? v.playing === true
          ? 'Conectat · Redare'
          : v.playing === false
            ? 'Conectat · Pauză'
            : 'Conectat'
        : ready
          ? 'Pregătit pentru autorizare'
          : v.status === 'loading'
            ? 'Se verifică integrarea…'
            : v.status === 'unavailable'
              ? 'Configurația nu poate fi citită. Verifică internetul.'
              : v.status === 'invalid'
                ? 'Client ID invalid pe server.'
                : 'Spotify nu este configurat pe server.',
    );
    txt('spotifyFeedback', v.feedback || '');
    $('spotifyFeedback').classList.toggle('danger', v.error);
  }
  const spotify = createSpotify({ profile, canConnect, notify, update: updateSpotifyUI });
  let spotifyLoading = null;
  function loadSpotifyConfig() {
    if (spotifyLoading) return spotifyLoading;
    spotifyLoading = (async () => {
      try {
        // A transient failure at startup must not strand an open Spotify dialog.
        // Retry only this read-only configuration GET, never OAuth or playback.
        let configuration;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const response = await fetch('./api/spotify-config', {
              cache: 'no-store',
              signal: AbortSignal.timeout(8000),
            });
            if (!response.ok) throw Error('Config indisponibilă');
            configuration = await response.json();
            break;
          } catch (e) {
            if (attempt === 1 || !navigator.onLine) throw e;
            await new Promise((resolve) => setTimeout(resolve, 300));
          }
        }
        spotify.configure(configuration);
        if (spotify.status === 'configured') {
          if (
            new URL(location.href).searchParams.has('code') ||
            new URL(location.href).searchParams.has('error')
          ) {
            await spotify.handleCallback();
            if (profile) spotifySettings(false);
          } else await spotify.refresh();
        }
      } catch {
        spotify.configure({ status: 'unavailable' });
      } finally {
        spotifyLoading = null;
      }
    })();
    return spotifyLoading;
  }
  function spotifySettings(refresh = true) {
    openDialog(
      'Spotify',
      '<p id="spotifyState" class="accent" role="status"></p><p class="menu-caption">Conectează contul personal Spotify. Ai nevoie de Spotify Premium și de internet. GYM controlează doar redarea pe dispozitivul Spotify activ.</p><button id="spotifyConnect" type="button" class="primary full">Conectează contul Spotify</button><div id="spotifySetup" hidden><p class="menu-caption">Administrator: adaugă SPOTIFY_CLIENT_ID în fișierul .env al aplicației și repornește serverul. Redirect URI: <strong id="spotifyRedirect"></strong>. Nu introduce Client Secret aici.</p></div><div class="menu-list"><button id="spotifyRetry" type="button">Verifică din nou configurația</button><button id="spotifyOpen" type="button">Deschide Spotify</button><button id="spotifyToggle" type="button" class="secondary">▶ / Ⅱ Play / Pauză</button><button id="spotifyNextDialog" type="button" class="secondary">⏭ Următoarea melodie</button><button id="spotifyDisconnect" type="button">Deconectează Spotify</button></div><p id="spotifyFeedback" class="menu-caption" role="status"></p>',
    );
    txt('spotifyRedirect', location.origin + '/');
    $('spotifyOpen').onclick = () =>
      window.open('https://open.spotify.com/', '_blank', 'noopener,noreferrer');
    $('spotifyRetry').onclick = () => loadSpotifyConfig();
    $('spotifyToggle').onclick = () => spotify.toggle();
    $('spotifyNextDialog').onclick = () => spotify.next();
    $('spotifyDisconnect').onclick = () => spotify.disconnect();
    $('spotifyConnect').onclick = async () => {
      if (
        hasSession() &&
        !confirm(
          'Autorizarea deschide Spotify în această filă. Timerul activ poate continua. Recomand să conectezi Spotify înainte de antrenament. Continui?',
        )
      )
        return;
      try {
        await spotify.connect();
      } catch (e) {
        txt('spotifyFeedback', e.message);
        $('spotifyFeedback').classList.add('danger');
      }
    };
    renderSpotifyDialog();
    if (refresh) {
      if (spotify.status !== 'configured') void loadSpotifyConfig();
      else void spotify.refresh();
    }
  }
  $('homeSpotify').onclick = () => spotifySettings();
  $('spotifyControl').onclick = () => (spotify.connected ? spotify.toggle() : spotifySettings());
  $('spotifyNext').onclick = () => spotify.next();
  loadSpotifyConfig();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (spotify.status === 'unavailable') loadSpotifyConfig();
      else spotify.refresh();
    }
  });
  window.addEventListener('online', () => {
    if (spotify.status === 'unavailable') loadSpotifyConfig();
  });
  return { open: spotifySettings, disconnect: () => spotify.disconnect() };
}
