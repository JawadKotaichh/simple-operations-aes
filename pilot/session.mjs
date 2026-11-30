const root = '/_matrix/client/v3';

export async function accountRequest(path, { method = 'GET', token, payload } = {}) {
  const headers = new Headers();
  if (token) headers.set('Authorization', 'Bearer ' + token);
  if (payload !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetch(root + path, {
    method, headers, body: payload === undefined ? undefined : JSON.stringify(payload),
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (token && response.status === 401 && data.errcode === 'M_UNKNOWN_TOKEN') {
      window.dispatchEvent(new CustomEvent('hexfield-session-expired', { detail: token }));
    }
    throw Object.assign(new Error('Account request failed. Check the connection and try again.'), { httpStatus: response.status, data });
  }
  return data;
}

export function accountSession({ user_id: user, device_id: device, access_token: token }) {
  const request = (path, method, payload) => accountRequest(path, { method, token, payload });
  return {
    getUserId: () => user,
    getDeviceId: () => device,
    getAccessToken: () => token,
    whoami: () => request('/account/whoami'),
    getDevices: () => request('/devices'),
    logout: () => request('/logout', 'POST', {}),
    deleteDevice: (id, auth) => request('/devices/' + encodeURIComponent(id), 'DELETE', { auth }),
    deleteMultipleDevices: (devices, auth) => request('/delete_devices', 'POST', { devices, auth }),
    setPassword: (auth, newPassword) => request('/account/password', 'POST', { auth, new_password: newPassword, logout_devices: true }),
    deactivateAccount: auth => request('/account/deactivate', 'POST', { auth, erase: true }),
  };
}
