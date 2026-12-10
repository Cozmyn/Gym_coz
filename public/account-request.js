// Shared account-scoped transport for feature modules, not login/bootstrap.
export const SELECTION_KEY = 'gym-selected-v2';

export function isSelectedAccount(userId, storage = globalThis.localStorage) {
  try {
    const selected = JSON.parse(storage.getItem(SELECTION_KEY));
    return !!userId && selected?.kind === 'account' && selected.id === userId;
  } catch {
    return false;
  }
}

function failure(message, status = 0) {
  const error = Error(message);
  error.status = status;
  return error;
}

export function createAccountRequest(account, {
  timeout = 15000,
  identity = payload => payload.userId,
  prefix = '',
  fetcher = (...args) => fetch(...args),
  selected = isSelectedAccount,
} = {}) {
  const userId = account.member ? account.selection?.id : null;
  const matches = () => !!userId && account.selection?.id === userId && selected(userId);
  return async function request(path, method = 'GET', body) {
    if (!matches()) throw failure('Identitatea contului diferă. Reconectează-te.');
    const response = await fetcher('./api/' + prefix + path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(timeout),
      headers: {'Content-Type': 'application/json', 'X-Gym-Request': '1'},
      ...(body === undefined ? {} : {body: JSON.stringify({...body, userId})}),
    });
    let payload;
    try { payload = await response.json(); }
    catch { throw failure('Server indisponibil.', response.status); }
    if (!response.ok) throw failure(payload?.error || 'Cerere nereușită.', response.status);
    if (!matches() || identity(payload) !== userId) throw failure('Identitatea contului diferă. Reconectează-te.');
    return payload;
  };
}
