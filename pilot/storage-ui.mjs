import { buildPackage, inspectPackage, MAX_PACKAGE_BYTES, MAX_FILE_BYTES } from '../src/aesx-draft.js';
import { setupFileStorage } from './file-storage-ui.mjs';
import { byId, button, click, date, download, element, fail, field, status, submit } from './ui.mjs';

const vaultNames = {
  package: 'AESX package', experiment: 'Experiment export', progress: 'Lesson export',
  'workshop-experiment': 'Experiment sync', 'workshop-progress': 'Lesson sync', 'workshop-preferences': 'Appearance sync',
};
const mebibytes = bytes => (bytes / 1024 ** 2).toLocaleString(undefined, { maximumFractionDigits: 1 });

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

export function setupStorage(getClient, policy, preferences, notice) {
  const files = setupFileStorage(getClient, api);
  let records = [];
  let conflict;
  let generation = 0;
  let stagedLink;
  const linkRequests = new Map();
  const auth = (path, options) => {
    const client = getClient();
    if (!client) fail('Sign in to continue.');
    return api(path, client.getSessionId(), options);
  };
  const loadVersion = async (record, revision = record.revision) =>
    download(await auth('vault/' + record.id + '?revision=' + revision, { binary: true }), 'hexfield-v' + revision + '.aesx');
  function clearConflict() {
    conflict = undefined;
    byId('conflict').hidden = true;
    byId('conflict').replaceChildren();
  }
  function updateVaultForm() {
    const form = byId('vault-upload');
    const select = field(form, 'record');
    const kind = field(form, 'kind').value;
    const password = field(form, 'password');
    const needsPassword = kind !== 'package';
    const allowed = Boolean(preferences().sync[kind]);
    byId('vault-password-field').hidden = !needsPassword;
    password.disabled = !needsPassword;
    password.required = needsPassword;
    if (!needsPassword) password.value = '';
    field(form, 'file').accept = needsPassword ? '' : '.aesx,application/octet-stream';
    byId('vault-upload-permission').hidden = allowed;
    form.querySelector('button[type=submit]').hidden = !allowed;
    const old = select.value;
    const current = records.filter(record => record.kind === kind);
    byId('vault-revision-field').hidden = !current.length;
    select.replaceChildren(new Option('New record', ''), ...current.map(record => new Option(record.id.slice(0, 8) + ' · revision ' + record.revision, record.id)));
    if (current.some(record => record.id === old)) select.value = old;
  }
  async function refreshVault() {
    const currentGeneration = generation;
    const empty = byId('records-empty');
    const data = await auth('vault').catch(() => {
      if (generation === currentGeneration) empty.textContent = 'Could not load Vault records. Try Refresh.';
    });
    if (!data) return;
    if (generation !== currentGeneration) return;
    records = data.records;
    updateVaultForm();
    empty.textContent = records.length ? '' : 'No Vault records yet.';
    const meter = byId('vault-meter');
    meter.max = policy.quotaBytes;
    meter.value = data.bytes;
    byId('storage').textContent = mebibytes(data.bytes) + ' / ' + mebibytes(policy.quotaBytes) + ' MiB';
    byId('vault-usage').hidden = false;
    byId('records').replaceChildren(...records.map(record => {
      const versions = element('ul');
      const row = element('li');
      const actions = element('div', undefined, 'actions');
      const details = element('details');
      details.append(element('summary', 'Revision history'), versions);
      details.addEventListener('toggle', async () => {
        if (!details.open) return;
        try {
          const history = await auth('vault/' + record.id + '/versions');
          versions.replaceChildren(...history.map(item => {
            const version = element('li');
            version.append(button('Download revision ' + item.revision, () => loadVersion(record, item.revision)));
            return version;
          }));
        } catch {
          versions.replaceChildren(element('li', 'Could not load revision history.'));
        }
      });
      actions.append(
        button('Download', () => loadVersion(record)),
        button('Delete', async () => {
          if (!confirm('Delete this hosted Vault record and all its revisions?')) return;
          await auth('vault/' + record.id, { method: 'DELETE', revision: record.revision });
          status('Hosted record deleted.');
          await refreshVault();
        }),
      );
      row.append(element('strong', vaultNames[record.kind] ?? record.kind),
        element('div', record.id.slice(0, 8) + ' · Rev. ' + record.revision + ' · ' + date(record.updated), 'muted'),
        actions, details);
      return row;
    }));
  }
  async function save(kind, payload, record) {
    const suffix = '?kind=' + kind;
    await auth(record ? 'vault/' + record.id + suffix : 'vault' + suffix, {
      method: record ? 'PUT' : 'POST', body: payload, revision: record?.revision,
    });
  }
  function showConflict(kind, payload, record) {
    const panel = byId('conflict');
    panel.hidden = false;
    conflict = { kind, payload, record };
    notice('sync', 'A Vault revision conflict needs review.');
    panel.replaceChildren(element('p', 'The cloud record changed. Keep both to preserve your upload and the current cloud revision.'),
      button('Keep both', async () => {
        if (!conflict) return;
        await save(conflict.kind, conflict.payload);
        clearConflict();
        status('Separate encrypted copy saved.');
        await refreshVault();
      }),
      button('Use cloud', async () => {
        clearConflict();
        await refreshVault();
        status('Cloud revision kept.');
      }),
      button('Review cloud revision', async () => {
        await refreshVault();
        const current = records.find(item => item.id === record.id);
        if (current) await loadVersion(current);
      }),
      button('Use my upload as the next revision', async () => {
        if (!conflict || !confirm('Replace the current cloud revision and retain it in revision history?')) return;
        const cloud = records.find(item => item.id === record.id);
        if (!cloud) fail('Refresh records and choose Keep both if the cloud record is gone.');
        await save(conflict.kind, conflict.payload, cloud);
        clearConflict();
        status('New encrypted revision saved.');
        await refreshVault();
      }));
  }
  submit('vault-upload', async form => {
    const client = getClient();
    const uploadGeneration = generation;
    if (conflict) fail('Resolve the current revision conflict before uploading another record.');
    const kind = field(form, 'kind').value;
    if (!preferences().sync[kind]) fail('Enable this category in Account before uploading.');
    const file = field(form, 'file').files[0];
    const record = records.find(item => item.id === field(form, 'record').value);
    const password = field(form, 'password').value;
    if (!file) return;
    field(form, 'password').value = '';
    status('Preparing encrypted upload…');
    let payload;
    if (kind === 'package') payload = await aesxFile(file);
    else {
      if (file.size > MAX_FILE_BYTES) fail('The file exceeds the AESX input limit.');
      payload = await buildPackage([{ name: file.name, type: 'file', bytes: new Uint8Array(await file.arrayBuffer()) }], { mode: 'password', secret: password });
    }
    if (client !== getClient() || uploadGeneration !== generation) return;
    try {
      await save(kind, payload, record);
    } catch (error) {
      if (client !== getClient() || uploadGeneration !== generation) return;
      if (record && error.status === 409) {
        status('Conflict. Choose how to resolve the encrypted upload.');
        showConflict(kind, payload, record);
        await refreshVault();
        return;
      }
      throw error;
    }
    if (client !== getClient() || uploadGeneration !== generation) return;
    form.reset();
    updateVaultForm();
    status('Encrypted record uploaded.');
    await refreshVault();
  });
  field(byId('vault-upload'), 'kind').addEventListener('change', updateVaultForm);
  click('refresh-vault', refreshVault);

  async function refreshLinks() {
    const currentGeneration = generation;
    const empty = byId('links-empty');
    const links = await auth('links').catch(() => {
      if (generation === currentGeneration) empty.textContent = 'Could not load links. Try Refresh.';
    });
    if (!links) return;
    if (generation !== currentGeneration) return;
    empty.textContent = links.length ? '' : 'No links yet.';
    for (const link of links) {
      if (linkRequests.has(link.id) && link.requests > linkRequests.get(link.id)) notice('link', 'A Secure Link was used to retrieve ciphertext.');
      linkRequests.set(link.id, link.requests);
    }
    byId('links').replaceChildren(...links.map(link => {
      const row = element('li');
      const history = element('ul');
      const actions = element('div', undefined, 'actions');
      const details = element('details');
      const label = link.revoked !== null ? 'Revoked' : link.expires <= Date.now() ? 'Expired' :
        link.requests === link.maxRequests ? 'Limit reached' : 'Active';
      row.append(
        element('strong', label),
        element('div', 'Expires ' + date(link.expires) + ' · ' + link.requests + (link.maxRequests ? ' / ' + link.maxRequests : '') + ' requests', 'muted'),
      );
      details.append(element('summary', 'Access history'), history,
        button('Clear history', async () => {
          await auth('links/' + link.id + '/history', { method: 'DELETE' });
          history.replaceChildren(element('li', 'No access events.'));
          status('Stored access timestamps cleared.');
        }),
      );
      details.addEventListener('toggle', async () => {
        if (!details.open) return;
        try {
          const events = await auth('links/' + link.id + '/history');
          history.replaceChildren(...(events.length ? events.map(event => element('li', date(event.accessed))) : [element('li', 'No access events.')]));
        } catch {
          history.replaceChildren(element('li', 'Could not load access history.'));
        }
      });
      if (label === 'Active') actions.append(button('Revoke', async () => {
        if (!confirm('Revoke future retrieval? Prior downloads can still be opened.')) return;
        await auth('links/' + link.id, { method: 'DELETE' });
        if (lastCreatedLink === link.id) clearShareResult();
        notice('link', 'A share link was revoked.');
        await refreshLinks();
      }));
      if (actions.children.length) row.append(actions);
      row.append(details);
      return row;
    }));
  }
  let lastCreatedLink;
  function clearShareResult() {
    lastCreatedLink = undefined;
    byId('share-url').value = '';
    byId('copy-share-status').textContent = '';
    byId('share-result').hidden = true;
  }
  const expiry = field(byId('link-create'), 'hours');
  expiry.value = policy.shareHours;
  expiry.max = policy.maxShareHours;
  submit('link-create', async form => {
    const client = getClient();
    const uploadGeneration = generation;
    const hours = field(form, 'hours').value;
    const requests = field(form, 'requests').value;
    const params = new URLSearchParams({ hours });
    if (requests) params.set('requests', requests);
    const upload = field(form, 'file');
    const staged = stagedLink;
    const body = staged?.body ?? await aesxFile(upload.files[0]);
    if (client !== getClient() || uploadGeneration !== generation) return;
    const result = await auth('links?' + params, { method: 'POST', body });
    if (client !== getClient() || uploadGeneration !== generation) return;
    lastCreatedLink = result.id;
    upload.value = '';
    byId('share-url').value = location.origin + '/connected#share=' + result.token;
    byId('copy-share-status').textContent = '';
    byId('share-result').hidden = false;
    status('');
    if (stagedLink === staged) staged?.complete();
    if (!byId('shares').hidden && byId('connected').classList.contains('active-page')) byId('copy-share-link').focus();
    await refreshLinks();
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
  click('clear-cloud', async () => {
    if (!confirm('Delete all your stored files, hosted Vault revisions, share links and access history?')) return;
    files.clear();
    await auth('data', { method: 'DELETE' });
    clearConflict();
    clearShareResult();
    await Promise.all([refreshVault(), refreshLinks()]);
    status('Stored files, Vault records and links deleted.');
  });
  return {
    stageLink(body, complete) {
      stagedLink = body ? { body, complete } : undefined;
      byId('link-file-field').hidden = Boolean(body);
      field(byId('link-create'), 'file').disabled = Boolean(body);
    },
    updateVaultForm,
    refreshVault,
    refreshLinks,
    refreshFiles: files.refresh,
    exportMetadata: async () => ({
      vault: (await auth('vault')).records,
      links: await auth('links'),
      files: await auth('files'),
    }),
    clear() {
      generation += 1;
      files.clear();
      linkRequests.clear();
      clearConflict();
      records = [];
      byId('vault-upload').reset();
      updateVaultForm();
      byId('vault-usage').hidden = true;
      byId('records-empty').textContent = 'Loading records…';
      byId('links-empty').textContent = 'Loading links…';
      byId('records').replaceChildren();
      byId('links').replaceChildren();
      clearShareResult();
      byId('link-create').reset();
      expiry.value = policy.shareHours;
    },
  };
}
