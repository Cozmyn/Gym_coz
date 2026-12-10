import { ACTIVITY_MAP } from './activity-met.js';
import { acceptPoint, positionPoint, MAX_GAP_MS } from './gps.js';

// Browser tracking only; no form rendering, scoring, or saving activity records.
export function createSportTracker({ store, isShown, wakeEnabled, message, renderLive, onSetting }) {
  let watch = null,
    wake = null,
    generation = 0,
    gpsMessage = '';
  const settingKey = store.scope ? 'gym-sports-gps:' + store.scope : null;
  const gpsEnabled = () => {
    try {
      return !!settingKey && localStorage.getItem(settingKey) === '1';
    } catch {
      return false;
    }
  };
  function stopWake() {
    const w = wake;
    wake = null;
    if (w) w.release().catch(() => {});
  }
  async function requestWake() {
    if (
      wake ||
      !wakeEnabled() ||
      !navigator.wakeLock ||
      !isShown() ||
      document.hidden ||
      store.active?.runningSince == null
    )
      return;
    try {
      const w = await navigator.wakeLock.request('screen');
      if (!isShown() || document.hidden || store.active?.runningSince == null) {
        await w.release();
        return;
      }
      wake = w;
      w.addEventListener('release', () => {
        if (wake === w) wake = null;
      });
    } catch {}
  }
  function stopGps(markGap = false) {
    generation++;
    if (watch !== null) {
      try {
        navigator.geolocation?.clearWatch(watch);
      } catch {}
      watch = null;
    }
    stopWake();
    const s = store.active;
    if (markGap && s?.runningSince != null && s.gpsRequested) {
      void store
        .patchActive(s.id, (n) => {
          n.breakNext = true;
          n.gpsGap = true;
        })
        .catch((e) => message(e.message));
    }
  }
  function setGpsEnabled(enabled) {
    if (!settingKey) return;
    try {
      if (enabled) localStorage.setItem(settingKey, '1');
      else localStorage.removeItem(settingKey);
    } catch {
      message('Setarea GPS nu poate fi salvată.');
      enabled = false;
    }
    if (!enabled) {
      stopGps(true);
      gpsMessage = 'GPS dezactivat. Poți introduce distanța manual.';
    } else if (store.active?.stage === 'running' && ACTIVITY_MAP[store.active.activity].gps) {
      const s = store.active;
      void store
        .patchActive(s.id, (n) => {
          if (!n.gpsRequested) n.gpsGap = true;
          n.gpsRequested = true;
          n.gpsDenied = false;
          n.breakNext = true;
        })
        .then(() => startGps())
        .catch((e) => message(e.message));
    }
    onSetting(gpsEnabled());
    renderLive();
  }
  function canTrack() {
    const s = store.active;
    return !!(
      s &&
      s.stage === 'running' &&
      s.runningSince != null &&
      s.gpsRequested &&
      !s.gpsDenied &&
      gpsEnabled() &&
      ACTIVITY_MAP[s.activity].gps &&
      isShown() &&
      !document.hidden &&
      !store.blocked
    );
  }
  function startGps() {
    if (!canTrack() || watch !== null) return;
    const s = store.active,
      g = ++generation;
    if (!navigator.geolocation || !globalThis.isSecureContext) {
      gpsMessage = 'GPS indisponibil. Folosește introducerea manuală.';
      renderLive();
      return;
    }
    gpsMessage = 'Se caută semnal GPS…';
    renderLive();
    try {
      watch = navigator.geolocation.watchPosition(
        (pos) => {
          if (g !== generation || !canTrack() || store.active?.id !== s.id) return;
          const point = positionPoint(pos);
          if (Math.abs(Date.now() - point.t) > 30000) return;
          const current = store.active,
            pre = acceptPoint(current.route, point, ACTIVITY_MAP[current.activity].maxKmh, current.breakNext);
          if (!pre.accepted && ['interval', 'jitter', 'order'].includes(pre.reason)) return;
          if (!pre.accepted && current.breakNext && current.gpsGap) return;
          void store
            .patchActive(s.id, (n) => {
              if (n.runningSince == null || n.stage !== 'running' || g !== generation) return;
              const accepted = acceptPoint(n.route, point, ACTIVITY_MAP[n.activity].maxKmh, n.breakNext);
              if (accepted.accepted) {
                const last = n.route.at(-1),
                  unexpectedGap = last && !n.breakNext && point.t - last.t > MAX_GAP_MS;
                n.route.push(accepted.point);
                n.breakNext = false;
                if (unexpectedGap) n.gpsGap = true;
                gpsMessage = 'GPS activ · ' + Math.round(point.accuracy) + ' m precizie';
              } else if (accepted.reason === 'limit') {
                n.gpsGap = true;
                gpsMessage = 'Limita traseului atinsă. Completează distanța manual.';
              } else if (accepted.reason === 'accuracy' || accepted.reason === 'speed') {
                n.breakNext = true;
                n.gpsGap = true;
                gpsMessage = 'Semnal GPS imprecis; punct omis.';
              }
            })
            .then(() => renderLive())
            .catch((e) => {
              stopGps();
              message(e.message);
            });
        },
        (err) => {
          if (g !== generation) return;
          gpsMessage =
            err.code === 1
              ? 'Permisiune GPS refuzată. Introdu distanța manual.'
              : 'Semnal GPS indisponibil. Cronometrul continuă.';
          void store
            .patchActive(s.id, (n) => {
              n.breakNext = true;
              n.gpsGap = true;
              if (err.code === 1) n.gpsDenied = true;
            })
            .catch(() => {});
          if (err.code === 1) stopGps();
          renderLive();
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
      );
    } catch {
      gpsMessage = 'GPS indisponibil. Folosește introducerea manuală.';
      renderLive();
    }
  }
  return {
    gpsEnabled,
    setGpsEnabled,
    startGps,
    stopGps,
    requestWake,
    get message() {
      return gpsMessage;
    },
    resetMessage() {
      gpsMessage = '';
    },
  };
}
