import { buildPackage, encodeBoundedText, generateAccessKey, inspectPackagePrefix, MAX_FILE_BYTES, MAX_HEADER_PREFIX_BYTES, MAX_PACKAGE_BYTES, openPackage, validateAccessSecret } from './aesx-draft.js';
import { PACKAGE_CHANNEL, PILOT_ORIGIN, VAULT_CHANNEL, WORKSHOP_ORIGIN } from './workshop-sync.js';
import { navigateTo } from './navigation.js';

const get = id => document.getElementById(id);
const sender = get('protect-form');
const receiver = get('receive-form');
const protectFiles = get('protect-files');
const receiveFile = get('receive-file');
const generatedKey = get('generated-key');
const senderStatus = get('protect-status');
const receiverStatus = get('receive-status');
const protectedResult = get('protect-result');
const restoredFiles = get('receive-files');
const encryptButton = sender.querySelector('button[type="submit"]');
const receiveButton = receiver.querySelector('button[type="submit"]');
const cancelEncrypt = get('cancel-encrypt');
const cancelReceive = get('cancel-receive');
let packages = [];
const packageChoice = get('package-choice');
const currentPackage = () => packages[Number(packageChoice.value)];
let senderRun = 0;
let senderAbort;
let batchRetry;
let receiverRun = 0;
let receiverAbort;
const MAX_SELECTED_FILES = 64;
let selectedFilesForEncryption = [];
let selectedReceiveFile;
let selectedVaultPackage;
let selectedVaultId;
let metadataRun = 0;

function showProtectTab(open) {
  get('encrypt-panel').hidden = open;
  get('receive').hidden = !open;
  for (const [id, selected] of [['encrypt-tab', !open], ['open-tab', open]]) {
    get(id).setAttribute('aria-selected', String(selected));
    get(id).tabIndex = selected ? 0 : -1;
  }
}
function syncProtectTab() {
  let anchor;
  try { anchor = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch { /* Invalid fragment. */ }
  showProtectTab(Boolean(anchor?.closest('#receive')));
}
for (const [id, target] of [['encrypt-tab', 'protect'], ['open-tab', 'receive']]) {
  get(id).addEventListener('click', () => navigateTo(target, get(id)));
  get(id).addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'encrypt-tab' : event.key === 'End' ? 'open-tab' : id === 'encrypt-tab' ? 'open-tab' : 'encrypt-tab';
    get(next).click();
  });
}
window.addEventListener('hexfield:navigation', event => { if (event.detail.path === '/protect') syncProtectTab(); });
syncProtectTab();

for (const button of document.querySelectorAll('[data-content]')) button.addEventListener('click', () => {
  get('protect-kind').value = button.dataset.content;
  get('protect-kind').dispatchEvent(new Event('input', { bubbles: true }));
  get('protect-kind').dispatchEvent(new Event('change', { bubbles: true }));
});

get('connect-sharing').addEventListener('click', () => {
  get('connect-workshop-sync').click();
  get('sharing-status').textContent = 'Connect in the workspace to enable sharing.';
});
window.addEventListener('hexfield:connection', event => {
  const connected = event.detail === true;
  get('connected-sharing').hidden = !connected;
  get('connect-sharing').hidden = connected;
  get('sharing-status').textContent = '';
});

async function showPublicMetadata(file) {
  const run = ++metadataRun;
  const output = get('receive-metadata');
  const secretLabel = get('receive-secret-label');
  secretLabel.textContent = 'Password or key';
  output.textContent = '';
  if (!file) return;
  if (file.size > MAX_PACKAGE_BYTES) {
    output.textContent = 'Package exceeds the preview size limit.';
    return;
  }
  output.textContent = '';
  try {
    const prefix = await file.slice(0, MAX_HEADER_PREFIX_BYTES).text();
    if (run !== metadataRun) return;
    const metadata = inspectPackagePrefix(prefix);
    output.textContent = '';
    secretLabel.textContent = metadata.access === 'password' ? 'Password' : 'Key';
  } catch {
    if (run === metadataRun) output.textContent = 'Choose a supported .aesx file.';
  }
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function clearSenderOutput() {
  senderAbort?.abort();
  senderRun++;
  batchRetry = undefined;
  get('retry-batch-file').hidden = true;
  get('batch-file-status').replaceChildren();
  packages = [];
  packageChoice.replaceChildren();
  generatedKey.open = false;
  get('generated-secret').textContent = '';
  protectedResult.hidden = true;
  get('save-file-status').textContent = '';
  get('sharing-status').textContent = '';
  senderStatus.textContent = '';
}

function clearReceiverOutput() {
  receiverAbort?.abort();
  receiverRun++;
  restoredFiles.replaceChildren();
  receiverStatus.textContent = '';
}

function clearVaultSelection() {
  selectedVaultPackage = undefined;
  selectedVaultId = undefined;
  get('receive-secret').value = '';
  get('receive-secret').removeAttribute('aria-invalid');
  get('receive-source').textContent = '';
  showPublicMetadata();
  clearReceiverOutput();
}

async function verifySavedPackage(id, run) {
  if (run !== receiverRun) return false;
  if (!id) return true;
  let existing;
  try {
    existing = await vaultOperation('readonly', store => store.getKey(id));
  } catch {
    throw new Error('Could not check the saved package. Reload the Vault and try again.');
  }
  if (run !== receiverRun) return false;
  if (existing !== undefined) return true;
  clearVaultSelection();
  vaultEntries = vaultEntries.filter(entry => entry.id !== id);
  renderVault();
  receiverStatus.textContent = 'This package was removed from the Vault. Choose another package.';
  return false;
}

function updateOptions() {
  const textMode = get('protect-kind').value === 'text';
  for (const button of document.querySelectorAll('[data-content]')) button.setAttribute('aria-pressed', String(button.dataset.content === get('protect-kind').value));
  get('protect-text-label').hidden = !textMode;
  get('protect-file-label').hidden = textMode;
  get('selected-files').hidden = textMode;
  get('selected-files-summary').hidden = textMode;
  get('protect-batch-label').hidden = textMode;
  get('protect-secret-label').hidden = get('protect-access').value === 'generated';
  get('protect-secret-name').textContent = get('protect-access').value === 'key' ? 'Key' : 'Password';
  get('protect-secret').autocomplete = get('protect-access').value === 'password' ? 'new-password' : 'off';
  updateAccessGuidance();
}

function updateAccessGuidance() {
  const mode = get('protect-access').value;
  const text = mode === 'key' ? '32 hex digits' : '';
  if (get('protect-access-help').textContent !== text) get('protect-access-help').textContent = text;
}
get('protect-secret').addEventListener('input', () => {
  get('protect-secret').removeAttribute('aria-invalid');
  updateAccessGuidance();
});
updateOptions();

function renderSelectedFiles() {
  const list = get('selected-files');
  const count = selectedFilesForEncryption.length;
  const total = selectedFilesForEncryption.reduce((sum, file) => sum + file.size, 0);
  const overLimit = count > MAX_SELECTED_FILES || total > MAX_FILE_BYTES;
  get('selected-files-summary').textContent = count
    ? `${count} ${count === 1 ? 'file' : 'files'} · ${(total / (1024 * 1024)).toFixed(2)} MiB${overLimit ? ' · Limit exceeded' : ''}` : '';
  list.replaceChildren(...selectedFilesForEncryption.map((file, index) => {
    const row = document.createElement('span');
    row.className = 'selected-file';
    const name = document.createElement('span');
    name.textContent = file.name + ' (' + file.size + ' bytes)';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove selected file ' + file.name);
    remove.addEventListener('click', event => {
      event.preventDefault();
      selectedFilesForEncryption = selectedFilesForEncryption.filter((_, item) => item !== index);
      clearSenderOutput();
      renderSelectedFiles();
      const remaining = list.querySelectorAll('button');
      (remaining[Math.min(index, remaining.length - 1)] || protectFiles).focus();
    });
    row.append(name, remove);
    return row;
  }));
}
renderSelectedFiles();
protectFiles.addEventListener('change', () => {
  clearSenderOutput();
  selectedFilesForEncryption = Array.from(protectFiles.files);
  // The selected list is authoritative and can be edited independently.
  // Clearing the picker allows a removed file to be selected again.
  protectFiles.value = '';
  renderSelectedFiles();
});

function allowFileDrop(zone, onFiles) {
  zone.addEventListener('dragover', event => {
    if (!Array.from(event.dataTransfer?.types || []).includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  zone.addEventListener('drop', event => {
    event.preventDefault();
    const transfer = event.dataTransfer;
    const containsDirectory = Array.from(transfer?.items || []).some(item =>
      item.kind === 'file' && item.webkitGetAsEntry?.()?.isDirectory);
    onFiles(Array.from(transfer?.files || []), containsDirectory);
  });
}
allowFileDrop(get('protect-file-label'), (files, containsDirectory) => {
  if (containsDirectory || !files.length) {
    senderStatus.textContent = 'Drop files, not folders. The previous selection is unchanged.';
    return;
  }
  clearSenderOutput();
  selectedFilesForEncryption = files;
  protectFiles.value = '';
  renderSelectedFiles();
  senderStatus.textContent = '';
});
allowFileDrop(get('receive-file-label'), (files, containsDirectory) => {
  if (containsDirectory || files.length !== 1) {
    receiverStatus.textContent = 'Drop exactly one package file, not a folder. The previous selection is unchanged.';
    return;
  }
  clearReceiverOutput();
  selectedVaultPackage = undefined;
  selectedVaultId = undefined;
  selectedReceiveFile = files[0];
  receiveFile.value = '';
  get('receive-source').textContent = selectedReceiveFile.name;
  showPublicMetadata(selectedReceiveFile);
});

sender.addEventListener('input', event => { if (!protectedResult.contains(event.target)) clearSenderOutput(); });
sender.addEventListener('change', event => {
  if (event.target.id === 'protect-access') {
    get('protect-secret').value = '';
    get('protect-secret').removeAttribute('aria-invalid');
  }
  updateOptions();
});
sender.addEventListener('reset', () => {
  clearSenderOutput();
  selectedFilesForEncryption = [];
  get('protect-secret').removeAttribute('aria-invalid');
  renderSelectedFiles();
  queueMicrotask(updateOptions);
  get('protect-advanced').open = false;
});
receiver.addEventListener('input', event => {
  if (event.target === get('receive-secret')) get('receive-secret').removeAttribute('aria-invalid');
  clearReceiverOutput();
});
receiveFile.addEventListener('change', () => {
  selectedVaultPackage = undefined;
  selectedVaultId = undefined;
  selectedReceiveFile = receiveFile.files[0];
  get('receive-source').textContent = selectedReceiveFile
    ? selectedReceiveFile.name : '';
  showPublicMetadata(receiveFile.files[0]);
});
receiver.addEventListener('reset', () => {
  selectedVaultPackage = undefined;
  selectedVaultId = undefined;
  selectedReceiveFile = undefined;
  get('receive-secret').removeAttribute('aria-invalid');
  get('receive-source').textContent = '';
  showPublicMetadata();
  clearReceiverOutput();
});
cancelEncrypt.addEventListener('click', () => {
  clearSenderOutput();
  cancelEncrypt.disabled = true;
  senderStatus.textContent = 'Cancelled. Finishing the current browser operation; results will be discarded.';
});
cancelReceive.addEventListener('click', () => {
  clearReceiverOutput();
  cancelReceive.disabled = true;
  receiverStatus.textContent = 'Cancelled. Finishing the current browser operation; results will be discarded.';
});

function renderBatchProgress(state) {
  get('batch-file-status').replaceChildren(...state.status.map((status, index) => {
    const item = document.createElement('li');
    item.textContent = `File ${index + 1}: ${status}`;
    return item;
  }));
}

async function processSeparateBatch(state, run) {
  for (let index = state.next; index < state.files.length; index++) {
    if (run !== senderRun) return false;
    const file = state.files[index];
    state.status[index] = 'Encrypting';
    renderBatchProgress(state);
    senderStatus.textContent = `Encrypting file ${index + 1} of ${state.files.length}.`;
    try {
      const secret = state.access === 'generated' ? generateAccessKey() : state.secret;
      const encrypted = await buildPackage([{ name: file.name, type: 'file', bytes: file, mime: file.type }],
        { mode: state.access, secret }, { signal: senderAbort.signal });
      if (run !== senderRun) return false;
      state.prepared.push({ encrypted, key: state.access === 'generated' ? secret : '', name: `${file.name}.aesx` });
      state.next = index + 1;
      state.status[index] = 'Encrypted';
      renderBatchProgress(state);
    } catch {
      if (run === senderRun) {
        state.status[index] = 'Failed';
        renderBatchProgress(state);
        batchRetry = state;
        get('retry-batch-file').hidden = false;
        senderStatus.textContent = `Could not encrypt file ${index + 1} of ${state.files.length}. No packages are available yet. Retry this file, or change the selection and start again.`;
        recordActivity('Encrypt', 'Failed');
      }
      return false;
    }
  }
  return true;
}

function finishPackages(prepared) {
  batchRetry = undefined;
  get('retry-batch-file').hidden = true;
  packages = prepared;
  packageChoice.replaceChildren(...packages.map((item, index) => new Option(item.name, String(index))));
  get('package-choice-label').hidden = packages.length < 2;
  showSelectedPackage();
  protectedResult.hidden = false;
  senderStatus.textContent = '';
  protectedResult.querySelector('h3').textContent = packages.length === 1 ? 'Ready to download' : `${packages.length} files ready`;
  recordActivity('Encrypt', 'Completed');
}

get('retry-batch-file').addEventListener('click', async () => {
  const state = batchRetry;
  if (!state || encryptButton.disabled) return;
  if (get('protect-kind').value !== 'files' || get('protect-batch').value !== 'separate' ||
      get('protect-access').value !== state.access || (state.access !== 'generated' && get('protect-secret').value !== state.secret) ||
      selectedFilesForEncryption.length !== state.files.length ||
      selectedFilesForEncryption.some((file, index) => file !== state.files[index])) {
    clearSenderOutput();
    senderStatus.textContent = 'The inputs changed. Start the batch again.';
    return;
  }
  const run = senderRun;
  senderAbort = new AbortController();
  encryptButton.disabled = true;
  get('retry-batch-file').disabled = true;
  cancelEncrypt.disabled = false;
  try {
    if (await processSeparateBatch(state, run) && run === senderRun) finishPackages(state.prepared);
  } finally {
    encryptButton.disabled = false;
    get('retry-batch-file').disabled = false;
    cancelEncrypt.disabled = true;
    if (run !== senderRun && senderStatus.textContent.startsWith('Cancelled.')) senderStatus.textContent = 'Cancelled; no package is available.';
  }
});

sender.addEventListener('submit', async event => {
  event.preventDefault();
  updateAccessGuidance();
  if (encryptButton.disabled) return;
  encryptButton.disabled = true;
  cancelEncrypt.disabled = false;
  clearSenderOutput();
  const run = senderRun;
  senderAbort = new AbortController();
  const type = get('protect-kind').value;
  const access = get('protect-access').value;
  const enteredSecret = get('protect-secret').value;
  const separate = type === 'files' && get('protect-batch').value === 'separate';
  const prepared = [];
  let selectedFiles = [];
  const entries = [];
  senderStatus.textContent = 'Preparing encrypted package.';
  try {
    if (access !== 'generated') {
      try {
        validateAccessSecret(access, enteredSecret);
        get('protect-secret').removeAttribute('aria-invalid');
      } catch (error) {
        get('protect-secret').setAttribute('aria-invalid', 'true');
        senderStatus.textContent = error.message;
        get('protect-secret').focus();
        throw error;
      }
    } else {
      get('protect-secret').removeAttribute('aria-invalid');
    }
    if (type === 'text') {
      const text = get('protect-text').value;
      entries.push({ name: 'message.txt', type: 'text', bytes: encodeBoundedText(text), mime: 'text/plain' });
    } else {
      const files = selectedFilesForEncryption.slice();
      if (!files.length || files.length > MAX_SELECTED_FILES) throw new Error('Select 1 to 64 sample files.');
      if (files.reduce((sum, file) => sum + file.size, 0) > MAX_FILE_BYTES) {
        throw new Error('Select at most 25 MiB in this preview.');
      }
      selectedFiles = files;
      if (!separate) {
        for (const file of files) {
          if (run !== senderRun) return;
          entries.push({ name: file.name, type: 'file', bytes: file, mime: file.type });
        }
      }
    }
    if (run !== senderRun) return;
    if (separate) {
      const state = { files: selectedFiles, access, secret: access === 'generated' ? '' : enteredSecret, prepared, next: 0, status: selectedFiles.map(() => 'Waiting') };
      renderBatchProgress(state);
      if (!await processSeparateBatch(state, run)) return;
    } else {
      const secret = access === 'generated' ? generateAccessKey() : enteredSecret;
      const encrypted = await buildPackage(entries, { mode: access, secret }, {
        signal: senderAbort.signal,
        onProgress: message => { if (run === senderRun) senderStatus.textContent = message; },
      });
      const name = type === 'text' ? 'message.aesx' : selectedFiles.length === 1 ? `${selectedFiles[0].name}.aesx` : 'files.aesx';
      prepared.push({ encrypted, key: access === 'generated' ? secret : '', name });
    }
    if (run !== senderRun) return;
    finishPackages(prepared);
  } catch (error) {
    if (run === senderRun) {
      senderStatus.textContent = error.message;
      recordActivity('Encrypt', 'Failed');
    }
  } finally {
    for (const entry of entries) if (entry.bytes instanceof Uint8Array) entry.bytes.fill(0);
    encryptButton.disabled = false;
    cancelEncrypt.disabled = true;
    if (run !== senderRun && senderStatus.textContent.startsWith('Cancelled.')) senderStatus.textContent = 'Cancelled; no package is available.';
  }
});

function showSelectedPackage() {
  const item = currentPackage();
  generatedKey.open = false;
  generatedKey.hidden = !item?.key;
  get('generated-secret').textContent = item?.key || '';
}
packageChoice.addEventListener('change', showSelectedPackage);
get('copy-generated-key').addEventListener('click', async () => {
  const item = currentPackage();
  if (!item?.key || !confirm('Copy this generated key to the clipboard? Other applications may be able to read it, and clearing this page will not clear the clipboard.')) return;
  const run = senderRun;
  try {
    await navigator.clipboard.writeText(item.key);
    if (run === senderRun && currentPackage() === item) senderStatus.textContent = 'Generated key copied. Protect your clipboard.';
  } catch {
    if (run === senderRun && currentPackage() === item) senderStatus.textContent = 'Clipboard access is unavailable. You can select the revealed key manually.';
  }
});
get('package-download').addEventListener('click', () => {
  const item = currentPackage();
  if (item) download(new Blob([item.encrypted], { type: 'application/octet-stream' }), item.name);
});

for (const [id, mode] of [['package-link', 'link'], ['package-recipient', 'recipient']]) {
  get(id).addEventListener('click', () => {
    const item = currentPackage();
    if (!item) return;
    if (!PILOT_ORIGIN) {
      senderStatus.textContent = 'A connected workspace has not been configured for this site.';
      return;
    }
    if (location.origin !== WORKSHOP_ORIGIN) {
      senderStatus.textContent = 'Open the local workshop at ' + WORKSHOP_ORIGIN + ' to share with the connected pilot.';
      return;
    }
    const run = senderRun;
    const peer = window.open(PILOT_ORIGIN + '/#protect-' + mode, '_blank');
    if (!peer) {
      senderStatus.textContent = 'Allow the connected workspace to open in a new tab.';
      return;
    }
    const stop = () => window.removeEventListener('message', receive);
    const timeout = setTimeout(stop, 30_000);
    async function receive(event) {
      if (event.source !== peer || event.origin !== PILOT_ORIGIN || event.data?.channel !== PACKAGE_CHANNEL ||
          event.data.mode !== mode || event.data.action !== 'ready') return;
      clearTimeout(timeout);
      stop();
      try {
        if (run !== senderRun || currentPackage() !== item) throw new Error('The selected package changed. Open sharing again.');
        let packageText = item.encrypted;
        let key;
        if (mode === 'recipient') {
          const entries = await openPackage(packageText, item.key || get('protect-secret').value);
          try {
            key = generateAccessKey();
            packageText = await buildPackage(entries, { mode: 'generated', secret: key });
          } finally {
            for (const entry of entries) entry.bytes.fill(0);
          }
        }
        if (run !== senderRun || currentPackage() !== item) throw new Error('The selected package changed. Open sharing again.');
        peer.postMessage({ channel: PACKAGE_CHANNEL, mode, packageText, key }, PILOT_ORIGIN);
      } catch (error) {
        peer.postMessage({ channel: PACKAGE_CHANNEL, mode, error: true }, PILOT_ORIGIN);
        senderStatus.textContent = error.message;
      }
    }
    window.addEventListener('message', receive);
  });
}

receiver.addEventListener('submit', async event => {
  event.preventDefault();
  if (receiveButton.disabled) return;
  receiveButton.disabled = true;
  cancelReceive.disabled = false;
  clearReceiverOutput();
  const run = receiverRun;
  receiverAbort = new AbortController();
  const secret = get('receive-secret').value;
  const file = selectedVaultPackage ?? selectedReceiveFile;
  const vaultId = selectedVaultId;
  let entries = [];
  receiverStatus.textContent = 'Authenticating package.';
  try {
    if (!file || file.size > MAX_PACKAGE_BYTES) throw new Error('Select a sample AESX package within the size limit.');
    if (!secret || secret.length > 1024) {
      const message = secret ? 'Enter a package key or password of at most 1024 characters.' : 'Enter the package key or password.';
      receiverStatus.textContent = message;
      get('receive-secret').setAttribute('aria-invalid', 'true');
      get('receive-secret').focus();
      throw new Error(message);
    }
    get('receive-secret').removeAttribute('aria-invalid');
    if (!await verifySavedPackage(vaultId, run) || run !== receiverRun) return;
    const input = await file.text();
    if (run !== receiverRun) return;
    entries = await openPackage(input, secret, receiverAbort.signal);
    if (!await verifySavedPackage(vaultId, run) || run !== receiverRun) return;
    const restored = document.createDocumentFragment();
    for (const [index, entry] of entries.entries()) {
      const item = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = entry.name;
      item.append(name);
      if (entry.mime) {
        const type = document.createElement('small');
        type.textContent = entry.mime;
        item.append(type);
      }
      const actions = document.createElement('div');
      actions.className = 'lab-controls';
      const blob = new Blob([entry.bytes], { type: 'application/octet-stream' });
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      button.textContent = 'Download';
      button.setAttribute('aria-label', 'Download ' + entry.name);
      button.addEventListener('click', () => download(blob, entry.name));
      actions.append(button);
      item.append(actions);
      if (entry.type === 'text') {
        const output = document.createElement('pre');
        output.id = `receive-preview-${index}`;
        output.hidden = true;
        const preview = document.createElement('button');
        preview.type = 'button';
        preview.className = 'secondary';
        preview.textContent = 'Show text preview';
        preview.setAttribute('aria-label', `Show text preview for ${entry.name}`);
        preview.setAttribute('aria-expanded', 'false');
        preview.setAttribute('aria-controls', output.id);
        preview.addEventListener('click', async () => {
          if (!output.hidden) {
            output.hidden = true;
            output.textContent = '';
            preview.textContent = 'Show text preview';
            preview.setAttribute('aria-label', `Show text preview for ${entry.name}`);
            preview.setAttribute('aria-expanded', 'false');
            return;
          }
          preview.disabled = true;
          try {
            const text = await blob.text();
            if (run !== receiverRun || !item.isConnected) return;
            output.textContent = text;
            output.hidden = false;
            preview.textContent = 'Hide text preview';
            preview.setAttribute('aria-label', `Hide text preview for ${entry.name}`);
            preview.setAttribute('aria-expanded', 'true');
          } catch {
            if (run === receiverRun && item.isConnected) receiverStatus.textContent = 'Could not display the text preview. You can download the restored item.';
          } finally {
            preview.disabled = false;
          }
        });
        actions.append(preview);
        item.append(output);
      }
      restored.append(item);
    }
    restoredFiles.replaceChildren(restored);
    receiverStatus.textContent = `${entries.length} ${entries.length === 1 ? 'item' : 'items'} opened`;
    recordActivity('Receive', 'Completed');
  } catch (error) {
    if (run === receiverRun) {
      receiverStatus.textContent = error.message;
      recordActivity('Receive', 'Failed');
    }
  } finally {
    for (const entry of entries) entry.bytes.fill(0);
    receiveButton.disabled = false;
    cancelReceive.disabled = true;
    if (run !== receiverRun && receiverStatus.textContent.startsWith('Cancelled.')) receiverStatus.textContent = 'Cancelled; no content was opened.';
  }
});

let vaultConnection;
function connectVault() {
  vaultConnection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('hexfield-vault', 3);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Local storage upgrade is blocked by another open tab. Close other HEXFIELD tabs and reload this page.'));
    };
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('packages')) request.result.createObjectStore('packages', { keyPath: 'id' });
      if (!request.result.objectStoreNames.contains('protectedKeys')) request.result.createObjectStore('protectedKeys', { keyPath: 'id' });
      if (!request.result.objectStoreNames.contains('history')) request.result.createObjectStore('history', { keyPath: 'id' });
    };
    request.onsuccess = () => {
      // A blocked open can succeed after its caller has already received an
      // error. Close that orphaned connection so it cannot block later upgrades.
      if (blocked) {
        request.result.close();
        return;
      }
      request.result.onversionchange = () => {
        request.result.close();
        vaultConnection = undefined;
      };
      request.result.onclose = () => { vaultConnection = undefined; };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  }).catch(error => {
    vaultConnection = undefined;
    throw error;
  });
  return vaultConnection;
}

async function vaultOperation(mode, perform, storeName = 'packages') {
  const db = await connectVault();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    let request;
    try {
      request = perform(transaction.objectStore(storeName));
    } catch (error) {
      // A callback may have queued writes before throwing. Do not allow those
      // writes to commit after its caller has been told the operation failed.
      try { transaction.abort(); } catch { /* already inactive */ }
      reject(error);
      return;
    }
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted.'));
  });
}

const vaultList = get('vault-list');
const vaultStatus = get('vault-status');
let vaultEntries = [];
const embeddedWorkshop = PILOT_ORIGIN === location.origin && window.parent !== window;

async function copyVaultRecord(entry) {
  const stored = await vaultOperation('readonly', store => store.get(entry.id));
  if (!stored) throw new Error('This package no longer exists in the Vault.');
  const blob = stored.encrypted instanceof Blob ? stored.encrypted : new Blob([stored.encrypted]);
  const { port1, port2 } = new MessageChannel();
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('The upload did not finish. Check Cloud Vault before retrying.')), 30_000);
      port1.onmessage = ({ data }) => resolve(data);
      window.parent.postMessage({ channel: VAULT_CHANNEL, blob }, location.origin, [port2]);
    });
  } finally { clearTimeout(timer); port1.close(); }
}

function renderVault() {
  const search = get('vault-search').value.toLowerCase().trim();
  const sort = get('vault-sort').value;
  const visible = vaultEntries.filter(entry => {
    const date = new Date(entry.createdAt);
    const iso = Number.isNaN(date.getTime()) ? '' : [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    return entry.label.toLowerCase().includes(search) || iso.includes(search);
  });
  visible.sort((a, b) => sort === 'label' ? a.label.localeCompare(b.label)
    : sort === 'oldest' ? a.createdAt - b.createdAt : b.createdAt - a.createdAt);
  get('vault-count').textContent = !vaultEntries.length ? 'No saved files'
    : !visible.length ? 'No matching files'
      : `${visible.length} ${visible.length === 1 ? 'file' : 'files'}`;
  vaultList.replaceChildren(...visible.map(entry => {
    const item = document.createElement('li');
    item.dataset.vaultId = entry.id;
    const title = document.createElement('span');
    title.className = 'saved-file-name';
    const name = document.createElement('strong'); name.textContent = entry.label;
    const date = document.createElement('small'); date.textContent = new Date(entry.createdAt).toLocaleDateString();
    title.append(name, date);
    const exportButton = document.createElement('button');
    exportButton.type = 'button';
    exportButton.className = 'secondary';
    exportButton.textContent = 'Download';
    exportButton.setAttribute('aria-label', 'Download ' + entry.label);
    exportButton.addEventListener('click', () => {
      const blob = entry.encrypted instanceof Blob ? entry.encrypted
        : new Blob([entry.encrypted], { type: 'application/octet-stream' });
      download(blob, 'vault-package.aesx');
    });
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'secondary';
    open.textContent = 'Open';
    open.setAttribute('aria-label', 'Open ' + entry.label);
    open.addEventListener('click', () => {
      clearReceiverOutput();
      receiveFile.value = '';
      selectedReceiveFile = undefined;
      selectedVaultPackage = entry.encrypted instanceof Blob ? entry.encrypted : new Blob([entry.encrypted]);
      selectedVaultId = entry.id;
      get('receive-secret').value = '';
      get('receive-secret').removeAttribute('aria-invalid');
      get('receive-source').textContent = entry.label;
      showPublicMetadata(selectedVaultPackage);
      navigateTo('receive', get('receive-secret'));
    });
    const rename = document.createElement('button');
    rename.type = 'button';
    rename.className = 'secondary';
    rename.dataset.action = 'rename';
    rename.textContent = 'Rename';
    rename.setAttribute('aria-label', 'Rename ' + entry.label);
    rename.addEventListener('click', () => {
      const form = document.createElement('form');
      const label = document.createElement('label');
      label.textContent = 'New package label';
      const input = document.createElement('input');
      input.maxLength = 80;
      input.value = entry.label;
      input.setAttribute('aria-describedby', 'vault-status');
      input.addEventListener('input', () => input.removeAttribute('aria-invalid'));
      label.append(input);
      const save = document.createElement('button');
      save.type = 'submit';
      save.className = 'secondary';
      save.textContent = 'Save label';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'secondary';
      cancel.textContent = 'Cancel rename';
      const focusRename = () => {
        const row = Array.from(vaultList.children).find(child => child.dataset.vaultId === entry.id);
        (row?.querySelector('[data-action="rename"]') || get('vault-search')).focus();
      };
      cancel.addEventListener('click', () => { renderVault(); focusRename(); });
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const newLabel = input.value.trim();
        if (!newLabel) {
          vaultStatus.textContent = 'Enter a package label.';
          input.setAttribute('aria-invalid', 'true');
          input.focus();
          return;
        }
        save.disabled = true;
        cancel.disabled = true;
        input.disabled = true;
        let committed = false;
        try {
          const existing = await vaultOperation('readwrite', store => {
            const request = store.get(entry.id);
            request.onsuccess = () => {
              if (request.result) store.put({ ...request.result, label: newLabel });
            };
            return request;
          });
          committed = true;
          if (selectedVaultId === entry.id) {
            if (existing) {
              get('receive-source').textContent = newLabel;
            } else {
              clearVaultSelection();
            }
          }
          await refreshVault();
          vaultStatus.textContent = existing ? 'Package label updated.' : 'This package no longer exists in the Vault.';
          focusRename();
        } catch {
          vaultStatus.textContent = committed ? 'Label update finished, but the Vault could not refresh. Reload before retrying.' : 'Could not update the package label.';
          save.disabled = false;
          cancel.disabled = false;
          input.disabled = false;
        }
      });
      form.append(label, save, cancel);
      item.replaceChildren(form);
      input.focus();
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove ' + entry.label);
    remove.addEventListener('click', async () => {
      if (!confirm('Remove this encrypted package from this browser?')) return;
      let committed = false;
      try {
        await vaultOperation('readwrite', store => store.delete(entry.id));
        committed = true;
        if (selectedVaultId === entry.id) {
          clearVaultSelection();
        }
        await refreshVault();
        vaultStatus.textContent = 'Package removed.';
      } catch {
        vaultStatus.textContent = committed ? 'Package removal finished, but the Vault could not refresh. Reload before retrying.' : 'Could not remove the package.';
      }
    });
    item.append(title, open, exportButton, rename, remove);
    if (embeddedWorkshop) {
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'secondary';
      copy.textContent = 'Copy to Cloud Vault';
      copy.addEventListener('click', async () => {
        if (!confirm('Copy this selected encrypted package to your Cloud Vault?')) return;
        copy.disabled = true;
        vaultStatus.textContent = 'Uploading selected ciphertext.';
        try { vaultStatus.textContent = await copyVaultRecord(entry); }
        catch (error) { vaultStatus.textContent = error.message; }
        finally { copy.disabled = false; }
      });
      item.append(copy);
    }
    return item;
  }));
}

async function refreshVault() {
  vaultEntries = await vaultOperation('readonly', store => store.getAll());
  renderVault();
}

get('vault-search').addEventListener('input', renderVault);
get('vault-sort').addEventListener('change', renderVault);
get('vault-clear').addEventListener('click', async () => {
  const ids = vaultEntries.map(entry => entry.id);
  if (!ids.length || !confirm('Remove the saved encrypted packages known to this tab, including any hidden by filters? Protected keys and packages saved in other tabs afterward are kept.')) return;
  let committed = false;
  try {
    await vaultOperation('readwrite', store => {
      let request;
      for (const id of ids) request = store.delete(id);
      return request;
    });
    committed = true;
    if (ids.includes(selectedVaultId)) {
      clearVaultSelection();
    }
    await refreshVault();
    vaultStatus.textContent = 'Saved packages removed.';
  } catch {
    vaultStatus.textContent = committed ? 'Package removal finished, but the Vault could not refresh. Reload before retrying.' : 'Could not clear saved packages.';
  }
});
get('vault-save').addEventListener('click', async () => {
  const button = get('vault-save');
  if (button.disabled) return;
  const item = currentPackage();
  if (!item) return;
  const label = get('vault-label').value.trim() || 'Encrypted file';
  button.disabled = true;
  let committed = false;
  try {
    await vaultOperation('readwrite', store => store.add({
      id: crypto.randomUUID(), label, createdAt: Date.now(),
      encrypted: new Blob([item.encrypted], { type: 'application/octet-stream' }),
    }));
    committed = true;
    await refreshVault();
    vaultStatus.textContent = 'Ciphertext saved on this device.';
    get('save-file-status').textContent = 'Saved ✓';
  } catch {
    vaultStatus.textContent = committed ? 'Ciphertext was saved, but the Vault could not refresh. Reload before saving again.' : 'Could not save to the browser Vault. You can download the package instead.';
    get('save-file-status').textContent = committed ? 'Saved. Reload the list to refresh it.' : 'Could not save. Download the file instead.';
  } finally {
    button.disabled = false;
  }
});
get('vault-import-form').addEventListener('submit', async event => {
  event.preventDefault();
  const input = get('vault-import-file');
  const labelInput = get('vault-import-label');
  const button = event.currentTarget.querySelector('button[type="submit"]');
  const status = get('vault-import-status');
  if (button.disabled) return;
  const file = input.files[0];
  if (!file || file.size > MAX_PACKAGE_BYTES) {
    status.textContent = 'Choose an AESX package within the size limit.';
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    return;
  }
  input.removeAttribute('aria-invalid');
  const label = labelInput.value.trim() || 'Imported package';
  button.disabled = true;
  input.disabled = true;
  labelInput.disabled = true;
  let committed = false;
  try {
    const prefix = await file.slice(0, MAX_HEADER_PREFIX_BYTES).text();
    inspectPackagePrefix(prefix);
    await vaultOperation('readwrite', store => store.add({
      id: crypto.randomUUID(), label, createdAt: Date.now(), encrypted: file.slice(0, file.size, 'application/octet-stream'),
    }));
    committed = true;
    input.value = '';
    labelInput.value = '';
    await refreshVault();
    status.textContent = 'Encrypted package imported. Authenticate it in Receive before trusting its contents.';
  } catch {
    status.textContent = committed
      ? 'Package was imported, but the Vault could not refresh. Reload before importing it again.'
      : 'Could not import this package. Check that it has a supported AESX header and that local storage is available.';
  } finally {
    button.disabled = false;
    input.disabled = false;
    labelInput.disabled = false;
  }
});
refreshVault().catch(error => { vaultStatus.textContent = error.message?.includes('blocked by another open tab') ? error.message : 'This browser could not open the local Vault.'; });

let localKey = '';
const localKeyReveal = get('local-key-reveal');
const keyCenterStatus = get('key-center-status');

function setActiveKey(key, description) {
  localKey = key;
  get('local-key-value').textContent = key;
  get('active-key-kind').textContent = description;
  localKeyReveal.hidden = !key;
  localKeyReveal.open = false;
}

get('make-local-key').addEventListener('click', () => {
  setActiveKey(generateAccessKey(), 'Key ready');
  keyCenterStatus.textContent = '';
});
get('clear-local-key').addEventListener('click', () => {
  if (localKey && get('protect-secret').value === localKey) {
    get('protect-secret').value = '';
    clearSenderOutput();
  }
  setActiveKey('', 'No active unlock key.');
  get('import-local-key').value = '';
  get('import-local-key').removeAttribute('aria-invalid');
  keyCenterStatus.textContent = 'Unlock key cleared.';
});
get('use-local-key').addEventListener('click', () => {
  if (!localKey) return;
  clearSenderOutput();
  get('protect-access').value = 'key';
  get('protect-secret').value = localKey;
  updateOptions();
  get('protect-advanced').open = true;
  navigateTo('protect', get('protect-secret'));
  keyCenterStatus.textContent = '';
});

let protectedKeys = [];
let keyAction = 0;
get('copy-local-key').addEventListener('click', async () => {
  const key = localKey;
  if (!key || !confirm('Copy this unlock key to the clipboard? Other applications may be able to read it, and clearing this page will not clear the clipboard.')) return;
  const run = keyAction;
  try {
    await navigator.clipboard.writeText(key);
    if (run === keyAction && localKey === key) keyCenterStatus.textContent = 'Unlock key copied. Protect your clipboard.';
  } catch {
    if (run === keyAction && localKey === key) keyCenterStatus.textContent = 'Clipboard access is unavailable. You can select the revealed key manually.';
  }
});
get('import-local-key').addEventListener('input', () => {
  keyAction++;
  get('import-local-key').removeAttribute('aria-invalid');
});
get('import-local-key-button').addEventListener('click', () => {
  const input = get('import-local-key');
  try {
    validateAccessSecret('key', input.value);
  } catch (error) {
    input.setAttribute('aria-invalid', 'true');
    keyCenterStatus.textContent = error.message;
    input.focus();
    return;
  }
  keyAction++;
  setActiveKey(input.value.toUpperCase(), 'Manual key. Active in this page.');
  input.value = '';
  input.removeAttribute('aria-invalid');
  keyCenterStatus.textContent = 'Manual unlock key imported for this page.';
});
const protectedKeyList = get('protected-key-list');
for (const id of ['protected-key-label', 'protected-key-password', 'protected-key-unlock', 'protected-key-list']) {
  get(id).addEventListener('input', event => { keyAction++; event.currentTarget.removeAttribute('aria-invalid'); });
}
async function refreshProtectedKeys() {
  protectedKeys = await vaultOperation('readonly', store => store.getAll(), 'protectedKeys');
  protectedKeyList.replaceChildren(...protectedKeys.map(key => new Option(key.label, key.id)));
  const controls = get('saved-key-controls');
  const heldFocus = controls.contains(document.activeElement);
  controls.hidden = !protectedKeys.length;
  get('no-saved-keys').hidden = Boolean(protectedKeys.length);
  if (!protectedKeys.length && heldFocus) get('make-local-key').focus();
  get('unlock-protected-key').disabled = !protectedKeys.length;
  get('remove-protected-key').disabled = !protectedKeys.length;
  get('clear-protected-keys').disabled = !protectedKeys.length;
}
get('protected-key-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  if (button.disabled) return;
  const label = get('protected-key-label').value.trim();
  const password = get('protected-key-password').value;
  const key = localKey;
  if (!key) {
    keyCenterStatus.textContent = 'Generate or import an unlock key first.';
    get('make-local-key').focus();
    return;
  }
  if (!label) {
    keyCenterStatus.textContent = 'Enter a key label.';
    get('protected-key-label').setAttribute('aria-invalid', 'true');
    get('protected-key-label').focus();
    return;
  }
  try {
    validateAccessSecret('password', password);
  } catch (error) {
    keyCenterStatus.textContent = error.message;
    get('protected-key-password').setAttribute('aria-invalid', 'true');
    get('protected-key-password').focus();
    return;
  }
  const run = ++keyAction;
  const bytes = new TextEncoder().encode(key);
  button.disabled = true;
  let committed = false;
  try {
    const wrapped = await buildPackage([{ name: 'unlock-key.txt', type: 'text', bytes }], { mode: 'password', secret: password });
    if (run !== keyAction || localKey !== key) return;
    await vaultOperation('readwrite', store => store.add({ id: crypto.randomUUID(), label, wrapped }), 'protectedKeys');
    committed = true;
    await refreshProtectedKeys();
    if (run === keyAction && localKey === key) {
      keyCenterStatus.textContent = 'Protected key saved on this device.';
      get('protected-key-password').value = '';
    }
  } catch {
    if (run === keyAction) keyCenterStatus.textContent = committed ? 'Protected key was saved, but the list could not refresh. Reload before saving again.' : 'Could not save the protected key. Check the password and browser storage.';
  } finally {
    bytes.fill(0);
    button.disabled = false;
  }
});
get('unlock-protected-key').addEventListener('click', async event => {
  const button = event.currentTarget;
  const selected = protectedKeys.find(key => key.id === protectedKeyList.value);
  const password = get('protected-key-unlock').value;
  if (button.disabled) return;
  if (!selected) {
    keyCenterStatus.textContent = 'Select a protected key.';
    protectedKeyList.setAttribute('aria-invalid', 'true');
    protectedKeyList.focus();
    return;
  }
  try {
    validateAccessSecret('password', password);
  } catch (error) {
    keyCenterStatus.textContent = error.message;
    get('protected-key-unlock').setAttribute('aria-invalid', 'true');
    get('protected-key-unlock').focus();
    return;
  }
  const run = ++keyAction;
  button.disabled = true;
  try {
    const current = await vaultOperation('readonly', store => store.get(selected.id), 'protectedKeys');
    if (run !== keyAction) return;
    if (!current) {
      await refreshProtectedKeys();
      if (run === keyAction) keyCenterStatus.textContent = 'This protected key was removed in another tab. Select another saved key.';
      return;
    }
    const entries = await openPackage(current.wrapped, password);
    try {
      if (run !== keyAction) return;
      const stillSaved = await vaultOperation('readonly', store => store.get(selected.id), 'protectedKeys');
      if (run !== keyAction) return;
      if (!stillSaved || stillSaved.wrapped !== current.wrapped) {
        await refreshProtectedKeys();
        if (run === keyAction) keyCenterStatus.textContent = 'This protected key changed or was removed while unlocking. Select a saved key and try again.';
        return;
      }
      if (entries.length !== 1 || entries[0].name !== 'unlock-key.txt' || entries[0].type !== 'text') throw new Error();
      const key = new TextDecoder('utf-8', { fatal: true }).decode(entries[0].bytes);
      if (!/^[0-9A-F]{32}$/.test(key)) throw new Error();
      setActiveKey(key, 'Unlocked from protected storage. Active in this page.');
      get('protected-key-unlock').value = '';
      keyCenterStatus.textContent = 'Protected key unlocked for this page.';
    } finally {
      for (const entry of entries) entry.bytes.fill(0);
    }
  } catch {
    if (run === keyAction) keyCenterStatus.textContent = 'Could not unlock the key. Check the password and stored data.';
  } finally {
    button.disabled = !protectedKeys.length;
  }
});
get('remove-protected-key').addEventListener('click', async () => {
  const selected = protectedKeys.find(key => key.id === protectedKeyList.value);
  if (!selected || !confirm('Remove this protected key from this browser? Without another copy of the unlock key, packages using it cannot be opened.')) return;
  ++keyAction;
  let committed = false;
  try {
    await vaultOperation('readwrite', store => store.delete(selected.id), 'protectedKeys');
    committed = true;
    await refreshProtectedKeys();
    keyCenterStatus.textContent = 'Protected key removed.';
  } catch {
    keyCenterStatus.textContent = committed ? 'Protected key removal finished, but the list could not refresh. Reload before retrying.' : 'Could not remove the protected key.';
  }
});
get('clear-protected-keys').addEventListener('click', async () => {
  const ids = protectedKeys.map(key => key.id);
  if (!ids.length || !confirm('Remove the currently listed protected keys from this browser? Saved packages are kept, but cannot be opened without another copy of each unlock key. Keys saved in other tabs afterward are kept.')) return;
  ++keyAction;
  let committed = false;
  try {
    await vaultOperation('readwrite', store => {
      let request;
      for (const id of ids) request = store.delete(id);
      return request;
    }, 'protectedKeys');
    committed = true;
    await refreshProtectedKeys();
    keyCenterStatus.textContent = 'Protected keys removed.';
  } catch {
    keyCenterStatus.textContent = committed ? 'Protected key removal finished, but the list could not refresh. Reload before retrying.' : 'Could not remove the protected keys.';
  }
});
get('clear-local-key').addEventListener('click', () => { keyAction++; });
get('make-local-key').addEventListener('click', () => { keyAction++; });
refreshProtectedKeys().catch(error => { keyCenterStatus.textContent = error.message?.includes('blocked by another open tab') ? error.message : 'Protected key storage is unavailable.'; });

const historyEnabled = get('history-enabled');
const historyStatus = get('history-status');
const historyList = get('history-list');
const historyPreference = 'hexfield-history-enabled';
let historyEpoch = 0;
function historyOptedIn() {
  try { return localStorage.getItem(historyPreference) === 'yes'; }
  catch { return false; }
}
historyEnabled.checked = historyOptedIn();

async function refreshHistory() {
  const records = await vaultOperation('readonly', store => store.getAll(), 'history');
  records.sort((a, b) => b.timestamp - a.timestamp);
  get('history-count').textContent = records.length
    ? `${records.length} saved activity ${records.length === 1 ? 'summary' : 'summaries'}.`
    : 'No activity summaries are saved on this device.';
  historyList.replaceChildren(...records.map(record => {
    const item = document.createElement('li');
    item.textContent = new Date(record.timestamp).toLocaleString() + ' — ' + record.action + ': ' + record.result;
    return item;
  }));
}

async function recordActivity(action, result) {
  if (!historyEnabled.checked || !historyOptedIn()) return;
  const epoch = historyEpoch;
  try {
    const db = await connectVault();
    if (epoch !== historyEpoch || !historyEnabled.checked || !historyOptedIn()) return;
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('history', 'readwrite');
      const store = transaction.objectStore('history');
      const request = store.getAll();
      request.onsuccess = () => {
        if (epoch !== historyEpoch || !historyEnabled.checked || !historyOptedIn()) return;
        const records = request.result.sort((a, b) => a.timestamp - b.timestamp);
        for (const record of records.slice(0, Math.max(0, records.length - 99))) store.delete(record.id);
        store.add({ id: crypto.randomUUID(), timestamp: Date.now(), action, result });
      };
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
    await refreshHistory();
  } catch {
    historyStatus.textContent = 'Could not save the activity summary.';
  }
}

historyEnabled.addEventListener('change', () => {
  historyEpoch++;
  try {
    if (historyEnabled.checked) localStorage.setItem(historyPreference, 'yes');
    else localStorage.removeItem(historyPreference);
    historyStatus.textContent = historyEnabled.checked ? 'Activity summaries enabled on this device.' : 'Activity summaries are off.';
  } catch {
    historyEnabled.checked = false;
    historyStatus.textContent = 'Could not update the history setting.';
  }
});
window.addEventListener('storage', event => {
  if (event.storageArea !== localStorage || (event.key !== historyPreference && event.key !== null)) return;
  historyEpoch++;
  historyEnabled.checked = historyOptedIn();
  historyStatus.textContent = historyEnabled.checked ? 'Activity summaries enabled on this device.' : 'Activity summaries are off.';
});
get('history-clear').addEventListener('click', async () => {
  if (!confirm('Remove all local activity summaries?')) return;
  historyEpoch++;
  let committed = false;
  try {
    await vaultOperation('readwrite', store => store.clear(), 'history');
    committed = true;
    await refreshHistory();
    historyStatus.textContent = 'Local activity summaries removed.';
  } catch {
    historyStatus.textContent = committed
      ? 'Activity summaries were removed, but the list could not refresh. Reload to see the current history.'
      : 'Could not clear the activity summaries.';
  }
});
refreshHistory().catch(error => { historyStatus.textContent = error.message?.includes('blocked by another open tab') ? error.message : 'Local activity history is unavailable.'; });
