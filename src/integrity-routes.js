import {
  recordEvents,
  saveLocation,
  clearLocations,
  ownReport,
  adminReport,
  listForAdmin,
  reviewActivity,
  bodyReport,
} from './integrity-repository.js';
import { parsePage } from './profiles.js';
import { digest, cookie } from './security.js';
import { json, accountBody, AUTH_BODY } from './http-json.js';

// Called only after cookie authentication, origin checks and admin role guard.
export async function integrityRoutes({ pool, req, res, url, user, path, method, limited }) {
  if (path === '/api/integrity/body' && method === 'GET')
    return json(res, 200, await bodyReport(pool, user.id));
  if (path === '/api/integrity' && method === 'GET')
    return json(
      res,
      200,
      await ownReport(pool, user.id, url.searchParams.get('kind'), url.searchParams.get('id')),
    );
  if (path === '/api/integrity/events' && method === 'POST') {
    if (await limited(res, 'integrity:' + user.id, 600, 3600000)) return;
    const b = await accountBody(req, user, 32 * 1024);
    return json(res, 200, {
      userId: user.id,
      ...(await recordEvents(pool, user.id, digest('integrity:' + cookie(req)), b.events)),
    });
  }
  if (path === '/api/integrity/location' && (method === 'POST' || method === 'DELETE')) {
    const b = await accountBody(req, user, AUTH_BODY);
    if (method === 'DELETE')
      return json(res, 200, { userId: user.id, ...(await clearLocations(pool, user.id)) });
    if (await limited(res, 'integrity-location:' + user.id, 120, 3600000)) return;
    return json(res, 200, { userId: user.id, ...(await saveLocation(pool, user.id, b.location)) });
  }
  if (method === 'GET' && path === '/api/admin/integrity')
    return json(res, 200, {
      userId: user.id,
      ...(await listForAdmin(
        pool,
        user.id,
        parsePage(url.searchParams.get('page')),
        url.searchParams.get('participant'),
      )),
    });
  if (method === 'GET' && path === '/api/admin/integrity/report')
    return json(res, 200, {
      actorId: user.id,
      ...(await adminReport(
        pool,
        user.id,
        url.searchParams.get('participant'),
        url.searchParams.get('kind'),
        url.searchParams.get('id'),
      )),
    });
  if (path === '/api/admin/integrity/review' && method === 'POST') {
    const b = await accountBody(req, user);
    if (path === '/api/admin/integrity/review' && method === 'POST')
      return json(res, 200, { actorId: user.id, ...(await reviewActivity(pool, user.id, b.review)) });
  }
  return json(res, 404, { error: 'Rută necunoscută.' });
}
