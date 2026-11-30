import { byId, button, click, date, download, element, fail, field, status, submit } from './ui.mjs';

export function setupAccount(getClient, storage, onDelete) {
  let refreshId = 0;

  async function refresh() {
    const client = getClient();
    if (!client) return;
    const currentRefresh = ++refreshId;
    const sessions = await client.sessions();
    if (client !== getClient() || currentRefresh !== refreshId) return;
    byId('devices').replaceChildren(...sessions.map(session => {
      const current = session.id === client.getSessionId();
      const row = element('li', undefined, 'connected-row');
      const label = element('div');
      label.append(element('strong', current ? 'This browser' : 'Other session'), element('div', date(session.created), 'muted'));
      row.append(label);
      if (!current) row.append(button('Revoke', async () => {
        if (client !== getClient() || !confirm('Revoke this session?')) return;
        await client.revoke(session.id);
        await refresh();
      }));
      return row;
    }));
    byId('revoke-others').hidden = sessions.length < 2;
  }

  click('revoke-others', async () => {
    const client = getClient();
    if (!confirm('Sign out of all other sessions?')) return;
    await client.revoke('others');
    await refresh();
  });
  click('export-account', async () => {
    const client = getClient();
    const data = await storage.exportMetadata();
    if (client !== getClient()) return;
    download(JSON.stringify({ username: client.getLogin(), ...data }, null, 2), 'hexfield-account.json');
    status('Account metadata exported.');
  });
  submit('delete-account', async form => {
    const client = getClient();
    if (field(form, 'confirmation').value.trim() !== client.getLogin()) fail('Enter your GitHub username.');
    if (!confirm('Permanently delete your HEXFIELD account and all hosted data?')) return;
    await client.deleteAccount();
    await onDelete(client.getUserId());
  });
  return {
    refresh,
    clear() {
      refreshId += 1;
      byId('devices').replaceChildren();
      byId('revoke-others').hidden = true;
      byId('delete-account').reset();
    },
  };
}
