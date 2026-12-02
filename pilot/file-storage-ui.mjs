import { buildPackage, MAX_FILE_BYTES, openPackage, validateAccessSecret } from '../src/aesx-draft.js';
import { byId, button, click, date, download, element, fail, field, submit } from './ui.mjs';

async function fileSecret(accountId, password) {
  validateAccessSecret('password', password);
  const input = new TextEncoder().encode(JSON.stringify(['hexfield-file-storage-v1', accountId, password]));
  try {
    // AESX uses this account-bound input with its per-file random salt and PBKDF2.
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
    const secret = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
    digest.fill(0);
    return secret;
  } finally {
    input.fill(0);
  }
}

export function setupFileStorage(getClient, api) {
  const dialog = byId('file-unlock');
  const list = byId('stored-files');
  const empty = byId('files-empty');
  const status = byId('file-status');
  const unlockStatus = byId('file-unlock-status');
  let scope = new AbortController();
  let selection;
  let refreshVersion = 0;
  const request = (client, path, options) => api(path, client.getSessionId(), options);

  function closeUnlock() {
    selection?.controller.abort();
    selection = undefined;
    dialog.close();
    byId('file-download').reset();
    byId('file-unlock-name').textContent = '';
    unlockStatus.textContent = '';
  }
  click('cancel-file-download', closeUnlock);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeUnlock();
  });
  window.addEventListener('hexfield:navigation', ({ detail }) => {
    if (dialog.open && (detail.path !== '/connected' || detail.hash.startsWith('#share='))) closeUnlock();
  });

  function renderFile(file, client) {
    const row = element('li', undefined, 'connected-row');
    const label = element('div');
    label.append(element('strong', file.name), element('div', date(file.updated), 'muted'));
    const unlock = button('Download', () => {
      selection = { file, client, controller: new AbortController() };
      byId('file-unlock-name').textContent = file.name;
      dialog.showModal();
    });
    unlock.setAttribute('aria-label', 'Download ' + file.name);
    const remove = button('Delete', async () => {
      if (client !== getClient() || !confirm('Delete “' + file.name + '”?')) return;
      await request(client, 'files/' + file.id, { method: 'DELETE' });
      if (client === getClient()) await refresh();
    });
    remove.className = 'text-button danger-text file-delete';
    remove.setAttribute('aria-label', 'Delete ' + file.name);
    const actions = element('div', undefined, 'actions');
    actions.append(unlock, remove);
    row.append(label, actions);
    return row;
  }

  async function refresh() {
    const client = getClient();
    if (!client) return;
    const version = ++refreshVersion;
    const { signal } = scope;
    const current = () => version === refreshVersion && !signal.aborted && client === getClient();
    try {
      const files = await request(client, 'files', { signal });
      if (!current()) return;
      list.replaceChildren(...files.map(file => renderFile(file, client)));
      empty.textContent = files.length ? '' : 'No files yet.';
    } catch {
      if (current()) empty.textContent = 'Could not load your files. Try Refresh.';
    }
  }
  click('refresh-files', refresh);

  submit('file-upload', async form => {
    const client = getClient();
    const { signal } = scope;
    if (!client) return;
    const input = field(form, 'file');
    const file = input.files[0];
    const password = field(form, 'password');
    const current = () => !signal.aborted && client === getClient();
    try {
      if (!file || file.size > MAX_FILE_BYTES) fail('Choose a file up to 25 MiB.');
      if (password.value.length < 12) fail('Use a file password with at least 12 characters.');
      status.textContent = 'Encrypting…';
      const unlockSecret = fileSecret(client.getUserId(), password.value);
      password.value = '';
      const body = await buildPackage([{ name: file.name, type: 'file', bytes: file, mime: file.type }],
        { mode: 'password', secret: await unlockSecret }, { signal });
      if (!current()) return;
      status.textContent = 'Uploading…';
      await request(client, 'files', { method: 'POST', body, fileName: file.name, signal });
      if (!current()) return;
      if (input.files[0] === file) input.value = '';
      status.textContent = 'File stored.';
      await refresh();
    } catch (error) {
      if (current()) status.textContent = error.message;
    }
  });

  submit('file-download', async form => {
    if (!selection) return;
    const { file, client, controller: { signal } } = selection;
    const current = () => !signal.aborted && client === getClient();
    if (!current()) return;
    const password = field(form, 'password');
    let entries;
    try {
      unlockStatus.textContent = 'Unlocking…';
      const unlockSecret = fileSecret(client.getUserId(), password.value);
      password.value = '';
      const secret = await unlockSecret;
      signal.throwIfAborted();
      const bytes = await request(client, 'files/' + file.id, { binary: true, signal });
      try {
        // AESX authenticates the ciphertext before returning any entries.
        entries = await openPackage(new TextDecoder().decode(bytes), secret, signal);
      } catch {
        fail('Could not unlock this file. Check your file password.');
      }
      if (entries.length !== 1 || entries[0].type !== 'file') fail('Invalid stored file.');
      if (!current()) return;
      download(entries[0].bytes, entries[0].name);
      closeUnlock();
      status.textContent = '';
    } catch (error) {
      if (current()) {
        unlockStatus.textContent = error.message;
        password.focus();
      }
    } finally {
      entries?.forEach(entry => entry.bytes.fill(0));
    }
  });

  return {
    refresh,
    clear() {
      scope.abort();
      scope = new AbortController();
      closeUnlock();
      byId('file-upload').reset();
      list.replaceChildren();
      empty.textContent = 'Loading files…';
      status.textContent = '';
    },
  };
}
