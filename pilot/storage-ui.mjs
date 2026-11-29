import { buildPackage, inspectPackage, MAX_PACKAGE_BYTES, MAX_FILE_BYTES } from '../src/aesx-draft.js';
import { byId, button, click, date, download, element, fail, field, status, submit } from './ui.mjs';

export async function api(path, token, { method = 'GET', body, revision, binary = false, json = false, signal } = {}) {
  const headers = new Headers();
  if (token) headers.set('Authorization', 'Bearer ' + token);
  if (body !== undefined) headers.set('Content-Type', json ? 'application/json' : 'application/octet-stream');
  if (revision !== undefined) headers.set('If-Match', String(revision));
  const reply = await fetch('/api/' + path, { method, headers, body: json ? JSON.stringify(body) : body, cache: 'no-store', redirect: 'error', signal });
  if (!reply.ok) {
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
  let records = [];
  let conflict;
  let generation = 0;
  let stagedLink;
  const linkRequests = new Map();
  const auth = (path, options) => {
    const client = getClient();
    if (!client) fail('Sign in to continue.');
    return api(path, client.getAccessToken(), options);
  };
  const loadVersion = async (record, revision = record.revision) =>
    download(await auth('vault/' + record.id + '?revision=' + revision, { binary: true }), 'hexfield-v' + revision + '.aesx');
  function clearConflict() {
    conflict = undefined;
    byId('conflict').hidden = true;
    byId('conflict').replaceChildren();
  }
  function selection() {
    const form = byId('vault-upload');
    const select = field(form, 'record');
    const old = select.value;
    const current = records.filter(record => record.kind === field(form, 'kind').value);
    select.replaceChildren(new Option('New record', ''), ...current.map(record => new Option(record.id.slice(0, 8) + ' · revision ' + record.revision, record.id)));
    if (current.some(record => record.id === old)) select.value = old;
  }
  async function refreshVault() {
    const currentGeneration = generation;
    const data = await auth('vault');
    if (generation !== currentGeneration) return;
    records = data.records;
    selection();
    byId('storage').textContent = 'Ciphertext storage budget: ' + data.bytes.toLocaleString() + ' of ' + policy.quotaBytes.toLocaleString() + ' bytes.';
    byId('records').replaceChildren(...records.map(record => {
      const versions = element('ul');
      const row = element('li');
      row.append(
        element('p', record.kind + ' · ' + record.id.slice(0, 8) + ' · Encrypted & synced · revision ' + record.revision + ' · ' + date(record.updated)),
        button('Download current', () => loadVersion(record)),
        button('Revision history', async () => {
          const history = await auth('vault/' + record.id + '/versions');
          versions.replaceChildren(...history.map(item => {
            const version = element('li');
            version.append(button('Download revision ' + item.revision, () => loadVersion(record, item.revision)));
            return version;
          }));
        }),
        button('Delete record and revisions', async () => {
          if (!confirm('Delete this hosted Vault record and all its revisions?')) return;
          await auth('vault/' + record.id, { method: 'DELETE', revision: record.revision });
          status('Hosted record deleted.');
          await refreshVault();
        }),
        versions,
      );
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
    if (conflict) fail('Resolve the current revision conflict before uploading another record.');
    const kind = field(form, 'kind').value;
    if (!preferences().sync[kind]) fail('Enable this category in Account and privacy before uploading.');
    const file = field(form, 'file').files[0];
    const record = records.find(item => item.id === field(form, 'record').value);
    const password = field(form, 'password').value;
    if (!file || !confirm('Upload this selected file as encrypted ' + kind + ' data?')) return;
    field(form, 'password').value = '';
    status('Preparing encrypted upload…');
    let payload;
    if (kind === 'package') payload = await aesxFile(file);
    else {
      if (file.size > MAX_FILE_BYTES) fail('The file exceeds the AESX input limit.');
      payload = await buildPackage([{ name: file.name, type: 'file', bytes: new Uint8Array(await file.arrayBuffer()) }], { mode: 'password', secret: password });
    }
    try {
      await save(kind, payload, record);
    } catch (error) {
      if (record && error.status === 409) {
        status('Conflict. Choose how to resolve the encrypted upload.');
        showConflict(kind, payload, record);
        await refreshVault();
        return;
      }
      throw error;
    }
    form.reset();
    status('Encrypted record uploaded.');
    await refreshVault();
  });
  field(byId('vault-upload'), 'kind').addEventListener('change', selection);
  click('refresh-vault', refreshVault);

  async function refreshLinks() {
    const currentGeneration = generation;
    const links = await auth('links');
    if (generation !== currentGeneration) return;
    for (const link of links) {
      if (linkRequests.has(link.id) && link.requests > linkRequests.get(link.id)) notice('link', 'A Secure Link was used to retrieve ciphertext.');
      linkRequests.set(link.id, link.requests);
    }
    byId('links').replaceChildren(...links.map(link => {
      const row = element('li');
      const history = element('ul');
      const label = link.revoked !== null ? 'Revoked' : link.expires <= Date.now() ? 'Expired' :
        link.requests === link.maxRequests ? 'Request limit reached' : 'Available';
      row.append(
        element('p', label + ' · Expires ' + date(link.expires) + ' · ' + link.requests + (link.maxRequests ? ' of ' + link.maxRequests : '') + ' authorized requests'),
        button('View access history', async () => {
          const events = await auth('links/' + link.id + '/history');
          history.replaceChildren(...(events.length ? events.map(event => element('li', date(event.accessed))) : [element('li', 'No retained access events.')]));
        }),
        button('Clear access history', async () => {
          await auth('links/' + link.id + '/history', { method: 'DELETE' });
          history.replaceChildren();
          status('Stored access timestamps cleared.');
        }),
        history,
      );
      if (label === 'Available') row.append(button('Revoke', async () => {
        if (!confirm('Revoke future retrieval? Prior downloads can still be opened.')) return;
        await auth('links/' + link.id, { method: 'DELETE' });
        byId('share-result').hidden = true;
        byId('share-url').value = '';
        notice('link', 'A share link was revoked.');
        await refreshLinks();
      }));
      return row;
    }));
  }
  const expiry = field(byId('link-create'), 'hours');
  expiry.value = policy.shareHours;
  expiry.max = policy.maxShareHours;
  submit('link-create', async form => {
    const hours = field(form, 'hours').value;
    const requests = field(form, 'requests').value;
    const params = new URLSearchParams({ hours });
    if (requests) params.set('requests', requests);
    const selected = field(form, 'file').files[0];
    const staged = stagedLink;
    if (selected && staged) fail('Discard the package staged from Protect before selecting another file.');
    const body = staged?.body ?? await aesxFile(selected);
    const result = await auth('links?' + params, { method: 'POST', body });
    byId('share-url').value = location.origin + '/#share=' + result.token;
    byId('share-result').hidden = false;
    status('Link created. Copy it now and provide the AESX secret separately.');
    if (stagedLink === staged) staged?.complete();
    await refreshLinks();
  });
  click('refresh-links', refreshLinks);
  click('clear-cloud', async () => {
    if (!confirm('Delete all your hosted Vault revisions, share links and access history?')) return;
    await auth('data', { method: 'DELETE' });
    clearConflict();
    byId('share-result').hidden = true;
    byId('share-url').value = '';
    await Promise.all([refreshVault(), refreshLinks()]);
    status('Hosted Vault records and links deleted.');
  });
  return {
    async copySelectedPackage(file) {
      const client = getClient();
      if (!client || !preferences().sync.package) fail('Enable AESX package uploads in Account and privacy.');
      const payload = await aesxFile(file);
      if (client !== getClient() || !preferences().sync.package) fail('Sign in and enable AESX package uploads.');
      await save('package', payload);
      void refreshVault().catch(() => status('Package copied. Refresh Cloud Vault to see it.'));
    },
    stageLink(body, complete) { stagedLink = body ? { body, complete } : undefined; },
    refreshVault,
    refreshLinks,
    exportMetadata: async () => ({
      vault: (await auth('vault')).records,
      links: await auth('links'),
    }),
    clear() {
      generation += 1;
      linkRequests.clear();
      clearConflict();
      records = [];
      selection();
      byId('storage').textContent = '';
      byId('records').replaceChildren();
      byId('links').replaceChildren();
      byId('share-url').value = '';
      byId('share-result').hidden = true;
      byId('vault-upload').reset();
      byId('link-create').reset();
      expiry.value = policy.shareHours;
    },
  };
}
