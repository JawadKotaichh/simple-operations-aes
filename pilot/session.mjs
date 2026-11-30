import { api } from './storage-ui.mjs';

export function accountSession({ id, accountId, login }) {
  return {
    getUserId: () => accountId,
    getLogin: () => login,
    getSessionId: () => id,
    sessions: () => api('sessions', id),
    logout: () => api('session', id, { method: 'DELETE' }),
    revoke: selected => api('sessions/' + selected, id, { method: 'DELETE' }),
    deleteAccount: () => api('account', id, { method: 'DELETE' }),
  };
}
