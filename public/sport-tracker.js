// Screen wake lock only; no location collection.
export function createSportTracker({ store, isShown, wakeEnabled }) {
  let wake = null;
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
  function stopTracking(){stopWake()}
  return {stopTracking,requestWake};
}
