import {
  insertSport,
  readActiveSport,
  writeActiveSport,
  listSports,
  readSport,
  editSport,
  deleteSport,
  listComposition,
  saveComposition,
  deleteComposition,
} from './sport-repository.js';
import { parsePage } from './profiles.js';
import { json, accountBody, AUTH_BODY } from './http-json.js';

// Called only after cookie authentication, origin checks and admin role guard.
export async function sportRoutes({ pool, req, res, url, user, path, method, limited }) {
  if (path === '/api/sports' && method === 'GET')
    return json(res, 200, {
      userId: user.id,
      ...(await listSports(pool, user.id, {
        page: parsePage(url.searchParams.get('page')),
        from: url.searchParams.get('from'),
        to: url.searchParams.get('to'),
      })),
    });
  if (path === '/api/sports/active' && method === 'GET')
    return json(res,200,{userId:user.id,...await readActiveSport(pool,user.id)});
  if (path === '/api/sports/active' && method === 'PUT') {
    const b=await accountBody(req,user,AUTH_BODY);
    return json(res,200,{userId:user.id,...await writeActiveSport(pool,user.id,b.revision,b.active)});
  }
  if (path === '/api/sports' && method === 'POST') {
    const b = await accountBody(req, user, 512 * 1024);
    const record=await insertSport(pool,user.id,b.record,b.expectedActiveRevision);
    const activeState=await readActiveSport(pool,user.id);
    return json(res,200,{userId:user.id,record,activeState});
  }
  const sportPath = path.match(/^\/api\/sports\/([a-zA-Z0-9_-]{1,80})$/);
  if (sportPath && method === 'GET')
    return json(res, 200, { userId: user.id, record: await readSport(pool, user.id, sportPath[1]) });
  if (sportPath && method === 'PUT') {
    const b = await accountBody(req, user, AUTH_BODY);
    return json(res, 200, {userId:user.id,record:await editSport(pool,user.id,sportPath[1],b.expected,b.patch)});
  }
  if (sportPath && method === 'DELETE') {
    const b = await accountBody(req, user, AUTH_BODY);
    return json(res, 200, { userId: user.id, ...(await deleteSport(pool, user.id, sportPath[1])) });
  }
  if (path === '/api/composition' && method === 'GET')
    return json(res, 200, { userId: user.id, ...(await listComposition(pool, user.id)) });
  if (path === '/api/composition' && method === 'PUT') {
    const b = await accountBody(req, user, AUTH_BODY);
    return json(res, 200, { userId: user.id, record: await saveComposition(pool, user.id, b.record) });
  }
  if (path === '/api/composition' && method === 'DELETE') {
    const b = await accountBody(req, user, AUTH_BODY);
    return json(res, 200, { userId: user.id, ...(await deleteComposition(pool, user.id, b.date)) });
  }
  return json(res, 404, { error: 'Rută necunoscută.' });
}
