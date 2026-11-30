import { byId, button, click, date, download, element, fail, field, status, submit } from './ui.mjs';

const auth = (client, password, session) => ({
  type: 'm.login.password',
  identifier: { type: 'm.id.user', user: client.getUserId() },
  password,
  ...(session ? { session } : {}),
});

export function setupAccount(getClient, storage, policy, onDelete) {
  let revokeId;
  let refreshId = 0;
  let pendingAuth;

  function ssoChallenge(client, session, operation) {
    if (pendingAuth) fail('Finish the current identity verification first.');
    const panel = byId('account-reauth');
    return new Promise((resolve, reject) => {
      function close() {
        panel.hidden = true;
        panel.replaceChildren();
        pendingAuth = undefined;
      }
      pendingAuth = () => {
        close();
        reject(new Error('Identity verification was cancelled.'));
      };
      const verify = element('a', 'Verify your identity with the passkey provider');
      verify.href = '/_matrix/client/v3/auth/m.login.sso/fallback/web?' + new URLSearchParams({ session });
      verify.target = '_blank';
      verify.rel = 'noopener';
      panel.hidden = false;
      panel.replaceChildren(element('p', 'Reauthenticate with your identity provider, then return to finish this action.'),
        verify, button('Finish after verification', async () => {
          if (getClient() !== client) return;
          const result = await operation({ session });
          close();
          resolve(result);
        }), button('Cancel identity verification', pendingAuth));
      verify.focus();
    });
  }

  async function authenticate(client, password, operation) {
    try {
      return await operation();
    } catch (error) {
      if (error.httpStatus !== 401 || !error.data?.session) throw error;
      const supports = stage => error.data.flows?.some(flow => flow.stages?.includes(stage));
      if (!password && policy.passkeyProvider && supports('m.login.sso')) {
        return ssoChallenge(client, error.data.session, operation);
      }
      if (!password || !supports('m.login.password')) {
        fail('Enter the local account password to authorize this action.');
      }
      return operation(auth(client, password, error.data.session));
    }
  }

  async function refresh() {
    const client = getClient();
    if (!client) return;
    const id = ++refreshId;
    const { devices } = await client.getDevices();
    if (client !== getClient() || id !== refreshId) return;
    byId('identity').textContent = client.getUserId();
    byId('devices').replaceChildren(...devices.map(device => {
      const current = client.getDeviceId();
      const row = element('li', (device.display_name ?? device.device_id) + ' · ' + device.device_id +
        (device.device_id === current ? ' · This browser' : '') +
        (device.last_seen_ts ? ' · Last active ' + date(device.last_seen_ts) : ''));
      if (device.device_id !== current) row.append(' ', button('Select for revocation', () => {
        revokeId = device.device_id;
        byId('revoke-target').textContent = 'Selected device: ' + (device.display_name ?? revokeId);
        byId('revoke-device').hidden = false;
        byId('revoke-device').closest('details').open = true;
        field(byId('revoke-device'), 'password').focus();
      }));
      return row;
    }));
  }

  click('refresh-devices', refresh);
  for (const id of ['revoke-device', 'revoke-others']) {
    submit(id, async form => {
      const client = getClient();
      const password = field(form, 'password').value;
      field(form, 'password').value = '';
      const selected = revokeId;
      if (id === 'revoke-device' && !selected) return;
      if (!confirm('Revoke access from the selected session or sessions?')) return;
      if (id === 'revoke-device') {
        await authenticate(client, password, data => client.deleteDevice(selected, data));
        revokeId = undefined;
        byId('revoke-device').hidden = true;
      } else {
        const list = (await client.getDevices()).devices.map(device => device.device_id).filter(value => value !== client.getDeviceId());
        if (list.length) await authenticate(client, password, data => client.deleteMultipleDevices(list, data));
      }
      status('Device revocation accepted.');
      await refresh();
    });
  }
  click('export-account', async () => {
    const client = getClient();
    const data = await storage.exportMetadata();
    if (client !== getClient()) return;
    download(JSON.stringify({ userId: client.getUserId(), ...data }, null, 2), 'hexfield-pilot-metadata.json');
    status('Account metadata exported.');
  });
  submit('change-password', async form => {
    const client = getClient();
    const password = field(form, 'current').value;
    const next = field(form, 'next').value;
    if (next !== field(form, 'confirmation').value) fail('The new passwords must match.');
    form.reset();
    await authenticate(client, password, data => client.setPassword(data ?? {}, next));
    status('Matrix password changed and other sessions revoked.');
    await refresh();
  });
  submit('delete-account', async form => {
    const client = getClient();
    const user = client.getUserId();
    if (field(form, 'confirmation').value.trim() !== user) fail('Enter your complete Matrix account ID.');
    if (!confirm('Permanently delete ' + user + ' and revoke its sessions?')) return;
    const password = field(form, 'password').value;
    field(form, 'password').value = '';
    await authenticate(client, password, data => client.deactivateAccount(data));
    await onDelete(user);
  });
  return {
    refresh,
    clear() {
      refreshId += 1;
      pendingAuth?.();
      revokeId = undefined;
      byId('revoke-device').hidden = true;
      for (const id of ['identity', 'revoke-target', 'devices']) byId(id).replaceChildren();
      for (const id of ['revoke-device', 'revoke-others', 'delete-account', 'change-password']) byId(id).reset();
    },
  };
}
