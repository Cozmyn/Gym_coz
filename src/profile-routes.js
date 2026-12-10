import { BadInput } from './validate.js';
import {
  accessFor,
  getProfile,
  saveProfile,
  listUsers,
  setSuspended,
  createInvitation,
  listInvitations,
  revokeInvitation,
  parsePage,
} from './profiles.js';
import { json, accountBody, AUTH_BODY } from './http-json.js';

// Called only after cookie authentication, origin checks and admin role guard.
export async function profileRoutes({ pool, req, res, url, user, path, method, limited }) {
  if (path === '/api/profile' && method === 'GET') return json(res, 200, await getProfile(pool, user.id));
  if (path === '/api/profile' && method === 'PUT') {
    const b = await accountBody(req, user, AUTH_BODY);
    if (!b.profile || typeof b.profile !== 'object' || Array.isArray(b.profile))
      throw new BadInput('Profil invalid.');
    return json(res, 200, await saveProfile(pool, user.id, b.profile));
  }
  if (method === 'GET' && path === '/api/admin/users')
    return json(res, 200, {
      userId: user.id,
      ...(await listUsers(pool, parsePage(url.searchParams.get('page')))),
    });
  if (method === 'GET' && path === '/api/admin/invitations')
    return json(res, 200, {
      userId: user.id,
      ...(await listInvitations(pool, parsePage(url.searchParams.get('page')))),
    });
  if (path.startsWith('/api/admin/') && (method === 'POST' || method === 'PUT')) {
    const b = await accountBody(req, user);
    if (path === '/api/admin/invitations' && method === 'POST')
      return json(res, 201, { userId: user.id, ...(await createInvitation(pool, user.id, b)) });
    const status = path.match(/^\/api\/admin\/users\/([^/]+)\/status$/);
    if (status && method === 'PUT')
      return json(res, 200, {
        userId: user.id,
        ...(await setSuspended(pool, user.id, status[1], b.suspended)),
      });
    const revoke = path.match(/^\/api\/admin\/invitations\/([^/]+)\/revoke$/);
    if (revoke && method === 'POST')
      return json(res, 200, { userId: user.id, ...(await revokeInvitation(pool, user.id, revoke[1])) });
  }
  return json(res, 404, { error: 'Rută necunoscută.' });
}
