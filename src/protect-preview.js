import { buildPackage, generateAccessKey, inspectPackagePrefix, MAX_FILE_BYTES, MAX_HEADER_PREFIX_BYTES, MAX_PACKAGE_BYTES, openPackage, validateAccessSecret } from './aesx-draft.js';
import { PACKAGE_CHANNEL, PILOT_ORIGIN, WORKSHOP_ORIGIN } from './workshop-sync.js';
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
let currentPackage;
let selectedFile;
let senderRun = 0;
let senderAbort;
let receiverRun = 0;
let receiverAbort;
let selectedReceiveFile;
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

get('package-link').hidden = !PILOT_ORIGIN;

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
  currentPackage = undefined;
  generatedKey.open = false;
  get('generated-secret').textContent = '';
  protectedResult.hidden = true;
  senderStatus.textContent = '';
}

function clearReceiverOutput() {
  receiverAbort?.abort();
  receiverRun++;
  restoredFiles.replaceChildren();
  receiverStatus.textContent = '';
}

const access = get('protect-access');
const password = get('protect-secret');

function updateOptions() {
  const usesPassword = access.value === 'password';
  get('protect-secret-label').hidden = !usesPassword;
  password.disabled = !usesPassword;
}
updateOptions();
access.addEventListener('change', () => {
  password.value = '';
  password.removeAttribute('aria-invalid');
  updateOptions();
});

function renderSelectedFile() {
  get('selected-files').textContent = selectedFile?.name ?? '';
}
protectFiles.addEventListener('change', () => {
  clearSenderOutput();
  selectedFile = protectFiles.files[0];
  renderSelectedFile();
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
  if (containsDirectory || files.length !== 1) {
    senderStatus.textContent = 'Choose one file.';
    return;
  }
  clearSenderOutput();
  selectedFile = files[0];
  protectFiles.value = '';
  renderSelectedFile();
});
allowFileDrop(get('receive-file-label'), (files, containsDirectory) => {
  if (containsDirectory || files.length !== 1) {
    receiverStatus.textContent = 'Drop exactly one package file, not a folder. The previous selection is unchanged.';
    return;
  }
  clearReceiverOutput();
  selectedReceiveFile = files[0];
  receiveFile.value = '';
  get('receive-source').textContent = selectedReceiveFile.name;
  showPublicMetadata(selectedReceiveFile);
});

sender.addEventListener('input', event => { if (!protectedResult.contains(event.target)) clearSenderOutput(); });
sender.addEventListener('reset', () => {
  clearSenderOutput();
  selectedFile = undefined;
  password.removeAttribute('aria-invalid');
  renderSelectedFile();
  queueMicrotask(updateOptions);
});
password.addEventListener('input', () => password.removeAttribute('aria-invalid'));
receiver.addEventListener('input', event => {
  if (event.target === get('receive-secret')) get('receive-secret').removeAttribute('aria-invalid');
  clearReceiverOutput();
});
receiveFile.addEventListener('change', () => {
  selectedReceiveFile = receiveFile.files[0];
  get('receive-source').textContent = selectedReceiveFile
    ? selectedReceiveFile.name : '';
  showPublicMetadata(receiveFile.files[0]);
});
receiver.addEventListener('reset', () => {
  selectedReceiveFile = undefined;
  get('receive-secret').removeAttribute('aria-invalid');
  get('receive-source').textContent = '';
  showPublicMetadata();
  clearReceiverOutput();
});
cancelEncrypt.addEventListener('click', () => {
  clearSenderOutput();
  cancelEncrypt.hidden = true;
  senderStatus.textContent = 'Encryption cancelled.';
});
cancelReceive.addEventListener('click', () => {
  clearReceiverOutput();
  cancelReceive.disabled = true;
  receiverStatus.textContent = 'Cancelled. Finishing the current browser operation; results will be discarded.';
});

sender.addEventListener('submit', async event => {
  event.preventDefault();
  if (encryptButton.disabled) return;
  clearSenderOutput();
  const run = senderRun;
  const file = selectedFile;
  if (!file || file.size > MAX_FILE_BYTES) {
    senderStatus.textContent = 'Choose a file up to 25 MiB.';
    protectFiles.focus();
    return;
  }
  const mode = access.value;
  const secret = mode === 'generated' ? generateAccessKey() : password.value;
  try {
    validateAccessSecret(mode === 'generated' ? 'key' : mode, secret);
  } catch (error) {
    password.setAttribute('aria-invalid', 'true');
    senderStatus.textContent = error.message;
    password.focus();
    return;
  }

  const controller = new AbortController();
  senderAbort = controller;
  encryptButton.disabled = true;
  cancelEncrypt.hidden = false;
  senderStatus.textContent = 'Encrypting…';
  try {
    const encrypted = await buildPackage([{ name: file.name, type: 'file', bytes: file, mime: file.type }],
      { mode, secret }, { signal: controller.signal });
    if (run !== senderRun) return;
    currentPackage = { encrypted, name: file.name + '.aesx', key: mode === 'generated' ? secret : '' };
    password.value = '';
    generatedKey.hidden = !currentPackage.key;
    generatedKey.open = Boolean(currentPackage.key);
    get('generated-secret').textContent = currentPackage.key;
    protectedResult.hidden = false;
    senderStatus.textContent = '';
  } catch (error) {
    if (run === senderRun) {
      senderStatus.textContent = error.message;
    }
  } finally {
    encryptButton.disabled = false;
    cancelEncrypt.hidden = true;
  }
});

get('copy-generated-key').addEventListener('click', async () => {
  const item = currentPackage;
  if (!item?.key) return;
  try {
    await navigator.clipboard.writeText(item.key);
    if (currentPackage === item) senderStatus.textContent = 'Key copied.';
  } catch {
    if (currentPackage === item) senderStatus.textContent = 'Select the key to copy it.';
  }
});
get('package-download').addEventListener('click', () => {
  const item = currentPackage;
  if (item) download(new Blob([item.encrypted], { type: 'application/octet-stream' }), item.name);
});

get('package-link').addEventListener('click', async () => {
  const item = currentPackage;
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
  if (PILOT_ORIGIN === location.origin) {
    const button = get('package-link');
    button.disabled = true;
    try {
      const { prepareSecureShare } = await import('../connected/client.mjs');
      if (run !== senderRun || currentPackage !== item) return;
      prepareSecureShare(item.encrypted);
      navigateTo('protect-share', get('connected'));
    } catch {
      senderStatus.textContent = 'Could not start secure sharing. Try again.';
    } finally {
      button.disabled = false;
    }
    return;
  }
  const peer = window.open(PILOT_ORIGIN + '/connected#protect-link', '_blank');
  if (!peer) {
    senderStatus.textContent = 'Allow the connected workspace to open in a new tab.';
    return;
  }
  const stop = () => window.removeEventListener('message', receive);
  const timeout = setTimeout(stop, 30_000);
  function receive(event) {
    if (event.source !== peer || event.origin !== PILOT_ORIGIN || event.data?.channel !== PACKAGE_CHANNEL ||
        event.data.mode !== 'link' || event.data.action !== 'ready') return;
    clearTimeout(timeout);
    stop();
    try {
      if (run !== senderRun || currentPackage !== item) throw new Error('The selected package changed. Open sharing again.');
      peer.postMessage({ channel: PACKAGE_CHANNEL, mode: 'link', packageText: item.encrypted }, PILOT_ORIGIN);
    } catch (error) {
      peer.postMessage({ channel: PACKAGE_CHANNEL, mode: 'link', error: true }, PILOT_ORIGIN);
      senderStatus.textContent = error.message;
    }
  }
  window.addEventListener('message', receive);
});

receiver.addEventListener('submit', async event => {
  event.preventDefault();
  if (receiveButton.disabled) return;
  receiveButton.disabled = true;
  cancelReceive.disabled = false;
  clearReceiverOutput();
  const run = receiverRun;
  receiverAbort = new AbortController();
  const secret = get('receive-secret').value;
  const file = selectedReceiveFile;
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
    const input = await file.text();
    if (run !== receiverRun) return;
    entries = await openPackage(input, secret, receiverAbort.signal);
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
  } catch (error) {
    if (run === receiverRun) {
      receiverStatus.textContent = error.message;
    }
  } finally {
    for (const entry of entries) entry.bytes.fill(0);
    receiveButton.disabled = false;
    cancelReceive.disabled = true;
    if (run !== receiverRun && receiverStatus.textContent.startsWith('Cancelled.')) receiverStatus.textContent = 'Cancelled; no content was opened.';
  }
});
