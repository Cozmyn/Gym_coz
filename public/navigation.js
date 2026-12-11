// Hash routes work on the existing web host and cached PWA shell, without
// rewrite rules or duplicated pages. Only allowlisted screens and safe IDs.
const paths = {
  home: 'acasa', account: 'cont', live: 'live', done: 'finalizat',
  journal: 'jurnal', library: 'exercitii', programs: 'programe',
  programEditor: 'programe/editare', analytics: 'progres',
  sports: 'activitate-rapida', competitions: 'competitii', later: 'in-curand',
};
const tabs = new Set(['overview', 'exercise', 'body', 'export']);
const safeId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);

export function routeHash(route, member = true) {
  if (!member) return '#/autentificare';
  const screen = Object.hasOwn(paths, route.screen) ? route.screen : 'home';
  let path = paths[screen];
  if (screen === 'competitions' && route.admin) path = 'administrare/competitii';
  if (screen === 'library' && route.picker) path += '/selectare';
  if (screen === 'analytics' && tabs.has(route.detail) && route.detail !== 'overview') path += '/' + route.detail;
  else if (['journal', 'library', 'programEditor', 'competitions'].includes(screen) && safeId(route.detail))
    path += '/' + route.detail;
  return '#/' + path;
}

export function parseRoute(hash, member = true) {
  if (!member) return { screen: 'account' };
  const path = String(hash || '').replace(/^#\/?/, '').replace(/\/$/, '');
  if (path === 'sporturi') return {screen:'sports'};
  const parts = path.split('/');
  const [first, second, third, fourth] = parts;
  const detail = value => safeId(value) ? value : null;
  if (first === 'jurnal' && parts.length <= 2) return { screen: 'journal', detail: detail(second) };
  if (first === 'exercitii' && parts.length <= 3) {
    const picker = second === 'selectare';
    return { screen: 'library', picker, detail: detail(picker ? third : second) };
  }
  if (first === 'programe' && second === 'editare' && parts.length <= 3)
    return { screen: 'programEditor', detail: detail(third) };
  if (first === 'progres' && parts.length <= 2)
    return { screen: 'analytics', detail: tabs.has(second) ? second : 'overview' };
  if (first === 'competitii' && parts.length <= 2)
    return { screen: 'competitions', admin: false, detail: detail(second) };
  if (first === 'administrare' && second === 'competitii' && !fourth)
    return { screen: 'competitions', admin: true, detail: detail(third) };
  if (parts.length === 1) {
    for (const [screen, name] of Object.entries(paths))
      if (name === first) return { screen };
  }
  return { screen: 'home' };
}

export function createNavigation({
  member, restore, dismissOverlay = () => {},
  place = location, stack = history, events = window,
}) {
  let restoring = false, current = null, overlay = false;
  let closing = false, deferredRoute = null, deferredOverlay = false;
  const url = hash => place.pathname + place.search + hash;
  function go(route, replace = false) {
    if (restoring) return;
    if (closing) { deferredRoute = {route, replace}; return; }
    const hash = routeHash(route, member);
    if (place.hash !== hash) {
      // Navigation out of a dialog replaces that overlay entry, not its
      // underlying screen; Back can still return to the previous page.
      stack[replace || overlay ? 'replaceState' : 'pushState'](null, '', url(hash));
      overlay = false;
    }
    current = hash;
  }
  function openOverlay() {
    if (restoring || !member || !current) return;
    if (closing) { deferredOverlay = true; return; }
    if (overlay) return;
    stack.pushState({gymOverlay:true}, '', url(current));
    overlay = true;
  }
  function closeOverlay() {
    deferredOverlay = false;
    if (restoring || !overlay || closing) return;
    closing = true;
    stack.back();
  }
  function apply(route) {
    restoring = true;
    try {
      overlay = false;
      const actual = restore(route) || route;
      const hash = routeHash(actual, member);
      if (place.hash !== hash || stack.state?.gymOverlay)
        stack.replaceState(null, '', url(hash));
      current = hash;
    } finally { restoring = false; }
  }
  function changed() {
    const targetOverlay = !!stack.state?.gymOverlay;
    if (closing) {
      closing = false; overlay = false;
      if (deferredRoute) {
        const next = deferredRoute;
        deferredRoute = null;
        current = place.hash;
        go(next.route, next.replace);
        if (deferredOverlay) { deferredOverlay = false; openOverlay(); }
        return;
      }
      if (deferredOverlay) {
        deferredOverlay = false;
        current = place.hash;
        openOverlay();
        return;
      }
    }
    if (place.hash !== current) {
      apply(parseRoute(place.hash, member));
      return;
    }
    if (overlay && !targetOverlay) {
      overlay = false;
      dismissOverlay();
    } else if (!overlay && targetOverlay) {
      // Dialog content may be stale or contain unsaved inputs. Forward or
      // reload restores the page, not an old dialog or a destructive action.
      stack.replaceState(null, '', url(current));
    }
  }
  function start(fallback) {
    if ('scrollRestoration' in stack) stack.scrollRestoration = 'manual';
    apply(place.hash ? parseRoute(place.hash, member) : fallback);
    events.addEventListener('popstate', changed);
    events.addEventListener('hashchange', changed);
  }
  return { go, start, openOverlay, closeOverlay };
}

export function observeDialogs(navigation, dialogs) {
  const update = () => {
    if (dialogs.some(dialog => dialog.open)) navigation.openOverlay();
    else navigation.closeOverlay();
  };
  const observer = new MutationObserver(update);
  for (const dialog of dialogs) observer.observe(dialog, {attributes:true, attributeFilter:['open']});
  update();
}
