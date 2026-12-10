import {
  createCompetition,
  rotateCompetitionCode,
  previewCompetition,
  joinCompetition,
  leaveCompetition,
  bodySharing,
  listCompetitions,
  finalizeCompetition,
  competitionBoard,
} from './competition-repository.js';
import { parsePage } from './profiles.js';
import { json, accountBody, AUTH_BODY } from './http-json.js';

// Called only after cookie authentication, origin checks and admin role guard.
export async function competitionRoutes({ pool, req, res, url, user, path, method, limited }) {
  if (path === '/api/competitions' && method === 'GET')
    return json(res, 200, {
      userId: user.id,
      ...(await listCompetitions(pool, user.id, false, parsePage(url.searchParams.get('page')))),
    });
  if (
    (path === '/api/competitions/preview' && method === 'POST') ||
    (path === '/api/competitions/join' && method === 'POST')
  ) {
    if (await limited(res, 'competition-join:' + user.id, 30, 3600000)) return;
    const b = await accountBody(req, user, AUTH_BODY);
    return json(res, 200, {
      userId: user.id,
      ...(await (path.endsWith('/preview')
        ? previewCompetition(pool, user.id, b.code)
        : joinCompetition(pool, user.id, b.membership))),
    });
  }
  const compPath = path.match(/^\/api\/competitions\/([^/]+)\/(board|leave|body)$/);
  if (compPath && compPath[2] === 'board' && method === 'GET') {
    if (await limited(res, 'competition-board:' + user.id, 30, 60000)) return;
    return json(res, 200, {
      userId: user.id,
      ...(await competitionBoard(pool, user.id, compPath[1], {
        window: url.searchParams.get('window') || 'all',
        metric: url.searchParams.get('metric') || 'points',
        discipline: url.searchParams.get('discipline'),
        includeBody: url.searchParams.get('body') === '1',
      })),
    });
  }
  if (compPath && method === 'POST' && ['leave', 'body'].includes(compPath[2])) {
    const b = await accountBody(req, user, AUTH_BODY);
    return json(res, 200, {
      userId: user.id,
      ...(await (compPath[2] === 'leave'
        ? leaveCompetition(pool, user.id, compPath[1])
        : bodySharing(pool, user.id, compPath[1], b.shareBody))),
    });
  }
  if (method === 'GET' && path === '/api/admin/competitions')
    return json(res, 200, {
      userId: user.id,
      ...(await listCompetitions(pool, user.id, true, parsePage(url.searchParams.get('page')))),
    });
  const adminComp = path.match(/^\/api\/admin\/competitions\/([^/]+)\/(board|rotate|finalize)$/);
  if (adminComp && adminComp[2] === 'board' && method === 'GET') {
    if (await limited(res, 'competition-board:' + user.id, 30, 60000)) return;
    return json(res, 200, {
      userId: user.id,
      ...(await competitionBoard(pool, user.id, adminComp[1], {
        admin: true,
        window: url.searchParams.get('window') || 'all',
        metric: url.searchParams.get('metric') || 'points',
        discipline: url.searchParams.get('discipline'),
      })),
    });
  }
  if (path.startsWith('/api/admin/') && method === 'POST') {
    const b = await accountBody(req, user);
    if (path === '/api/admin/competitions' && method === 'POST')
      return json(res, 201, { userId: user.id, ...(await createCompetition(pool, user.id, b.competition)) });
    if (adminComp && method === 'POST' && ['rotate', 'finalize'].includes(adminComp[2]))
      return json(res, 200, {
        userId: user.id,
        ...(await (adminComp[2] === 'rotate'
          ? rotateCompetitionCode(pool, user.id, adminComp[1])
          : finalizeCompetition(pool, user.id, adminComp[1]))),
      });
  }
  return json(res, 404, { error: 'Rută necunoscută.' });
}
