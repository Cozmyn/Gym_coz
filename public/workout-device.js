// Browser capabilities, independent of the workout model.
export function createWorkoutDevice({ getPreferences, isLive }) {
  let audio = null,
    wake = null;
  function speak(msg) {
    if (getPreferences().voice && 'speechSynthesis' in window) {
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(msg);
        u.lang = 'ro-RO';
        speechSynthesis.speak(u);
      } catch {}
    }
  }
  function beep() {
    if (!getPreferences().sound || !audio || audio.state !== 'running') return;
    try {
      const o = audio.createOscillator(),
        g = audio.createGain();
      o.type = 'sine';
      o.frequency.value = 740;
      g.gain.value = 0.075;
      o.connect(g).connect(audio.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.18);
      o.stop(audio.currentTime + 0.19);
    } catch {}
  }
  function unlock() {
    try {
      if (!audio) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (C) audio = new C();
      }
      audio?.resume().catch(() => {});
    } catch {}
  }
  async function requestWake() {
    try {
      if (
        getPreferences().wake &&
        isLive() &&
        document.visibilityState === 'visible' &&
        !wake &&
        navigator.wakeLock
      ) {
        const lock = await navigator.wakeLock.request('screen');
        wake = lock;
        lock.addEventListener('release', () => {
          if (wake === lock) wake = null;
        });
      }
    } catch {}
  }
  function releaseWake() {
    wake?.release().catch(() => {});
    wake = null;
  }

  return { speak, beep, unlock, requestWake, releaseWake };
}
