import { BadInput } from './validate.js';
export const MAX_BODY = 4 * 1024 * 1024;
export const AUTH_BODY = 16 * 1024;

export function json(res, status, body) {
  if (res.destroyed || res.headersSent) return;
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    Pragma: 'no-cache',
  });
  res.end(JSON.stringify(body));
}

export async function body(req, max = MAX_BODY) {
  const chunks = [];
  let total = 0;
  const declared = Number(req.headers['content-length'] || 0);
  if (declared > max) {
    req.resume();
    throw new BadInput('Date prea mari.', 413);
  }
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    total += chunk.length;
    if (total > max) {
      req.resume();
      throw new BadInput('Date prea mari.', 413);
    }
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error();
    return value;
  } catch {
    throw new BadInput('JSON invalid.');
  }
}

export async function accountBody(req, user, max = AUTH_BODY) {
  const input = await body(req, max);
  if (input.userId !== user.id) throw new BadInput('Identitatea contului diferă.', 403);
  return input;
}
