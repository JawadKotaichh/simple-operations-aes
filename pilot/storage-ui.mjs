import { inspectPackage, MAX_PACKAGE_BYTES } from '../src/aesx-draft.js';
import { setupFileStorage } from './file-storage-ui.mjs';
import { byId, button, click, date, element, fail, field, status, submit } from './ui.mjs';

export async function api(path, sessionId, { method = 'GET', body, revision, binary = false, signal, fileName } = {}) {
  const headers = new Headers();
  if (sessionId) headers.set('X-HEXFIELD-SESSION', sessionId);
  if (body !== undefined) headers.set('Content-Type', 'application/octet-stream');
  if (revision !== undefined) headers.set('If-Match', String(revision));
  if (fileName !== undefined) headers.set('X-File-Name', encodeURIComponent(fileName));
  const reply = await fetch('/api/' + path, { method, headers, body, cache: 'no-store', redirect: 'error', signal });
  if (!reply.ok) {
    if (reply.status === 401 && sessionId) window.dispatchEvent(new CustomEvent('hexfield-session-expired', { detail: sessionId }));
    const message = (await reply.json().catch(() => ({}))).error;
    const error = new Error(message ?? 'Pilot request failed.');
    error.status = reply.status;
    throw error;
  }
  if (reply.status !== 204) return binary ? reply.arrayBuffer() : reply.json();
}

async function aesxFile(file) {
  if (!file || file.size < 1 || file.size > MAX_PACKAGE_BYTES) fail('Choose a supported AESX package.');
  const text = await file.text();
  inspectPackage(text);
  return text;
}

export function setupStorage(getClient) {
  const files = setupFileStorage(getClient, api);
  let generation = 0;
  let lastCreatedLink;
  const shareForm = byId('link-create');
  const upload = field(shareForm, 'file');

  function clearShareResult() {
    lastCreatedLink = undefined;
    byId('share-url').value = '';
    byId('copy-share-status').textContent = '';
    byId('share-result').hidden = true;
  }

  async function refreshLinks() {
    const client = getClient();
    if (!client) return;
    const version = generation;
    const current = () => version === generation && client === getClient();
    const empty = byId('links-empty');
    try {
      const links = await api('links', client.getSessionId());
      if (!current()) return;
      empty.textContent = links.length ? '' : 'No links yet.';
      byId('links').replaceChildren(...links.map(link => {
        const row = element('li', undefined, 'connected-row');
        const active = link.revoked === null && link.expires > Date.now() &&
          (link.maxRequests === null || link.requests < link.maxRequests);
        const label = link.revoked !== null ? 'Revoked' : link.expires <= Date.now() ? 'Expired' :
          active ? 'Active' : 'Limit reached';
        const info = element('div');
        info.append(element('strong', label), element('div', 'Expires ' + date(link.expires), 'muted'));
        row.append(info);
        if (active) row.append(button('Revoke', async () => {
          if (!current() || !confirm('Revoke this link?')) return;
          await api('links/' + link.id, client.getSessionId(), { method: 'DELETE' });
          if (!current()) return;
          if (lastCreatedLink === link.id) clearShareResult();
          await refreshLinks();
        }));
        return row;
      }));
    } catch {
      if (current()) empty.textContent = 'Could not load links. Try Refresh.';
    }
  }

  async function createLink(client, body) {
    if (client !== getClient()) return;
    const version = generation;
    const result = await api('links', client.getSessionId(), { method: 'POST', body });
    if (client !== getClient() || version !== generation) return;
    lastCreatedLink = result.id;
    upload.value = '';
    byId('share-url').value = location.origin + '/connected#share=' + result.token;
    byId('copy-share-status').textContent = '';
    byId('share-result').hidden = false;
    status('');
    if (!byId('shares').hidden && byId('connected').classList.contains('active-page')) byId('copy-share-link').focus();
    await refreshLinks();
  }
  submit('link-create', async () => {
    const client = getClient();
    if (client) await createLink(client, await aesxFile(upload.files[0]));
  });
  click('copy-share-link', async () => {
    const input = byId('share-url');
    try {
      await navigator.clipboard.writeText(input.value);
      byId('copy-share-status').textContent = 'Link copied.';
    } catch {
      input.focus();
      input.select();
      byId('copy-share-status').textContent = 'Link selected. Copy it from the field.';
    }
  });
  click('refresh-links', refreshLinks);

  return {
    createLink,
    refreshLinks,
    refreshFiles: files.refresh,
    clear() {
      generation += 1;
      files.clear();
      byId('links-empty').textContent = 'Loading links…';
      byId('links').replaceChildren();
      clearShareResult();
      shareForm.reset();
    },
  };
}
