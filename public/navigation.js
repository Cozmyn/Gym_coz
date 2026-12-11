// Hash routes work on the existing web host and cached PWA shell, without
// rewrite rules or duplicated pages. Only allowlisted screens and safe IDs.
const paths = {
  home: 'acasa', account: 'cont', live: 'live', done: 'finalizat',
  journal: 'jurnal', library: 'exercitii', programs: 'programe',
  programEditor: 'programe/editare', analytics: 'progres',
  sports: 'sporturi', competitions: 'competitii', later: 'in-curand',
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

export function createNavigation({ member, restore, place = location, stack = history, events = window }) {
  let restoring = false, current = null;
  const url = hash => place.pathname + place.search + hash;
  function go(route, replace = false) {
    const hash = routeHash(route, member);
    if (restoring) return;
    if (place.hash !== hash) stack[replace ? 'replaceState' : 'pushState'](null, '', url(hash));
    current = hash;
  }
  function apply(route) {
    restoring = true;
    try {
      const actual = restore(route) || route;
      const hash = routeHash(actual, member);
      if (place.hash !== hash) stack.replaceState(null, '', url(hash));
      current = hash;
    } finally { restoring = false; }
  }
  function changed() {
    if (place.hash !== current) apply(parseRoute(place.hash, member));
  }
  function start(fallback) {
    apply(place.hash ? parseRoute(place.hash, member) : fallback);
    events.addEventListener('popstate', changed);
    events.addEventListener('hashchange', changed);
  }
  return { go, start };
}
