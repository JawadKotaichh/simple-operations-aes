import { decodeRecoveryKey, VerificationPhase, VerifierEvent } from 'matrix-js-sdk/lib/crypto-api/index.js';
import { byId, button, click, date, download, element, fail, field, status, submit } from './ui.mjs';

const method = 'm.sas.v1';
const auth = (client, password, session) => ({
  type: 'm.login.password',
  identifier: { type: 'm.id.user', user: client.getUserId() },
  password,
  ...(session ? { session } : {}),
});

export function setupAccount(getClient, recovery, storage, policy, onDelete) {
  let revokeId;
  let active;
  let refreshId = 0;
  let keyOperation = false;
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
      verify.href = client.getFallbackAuthUrl('m.login.sso', session);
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

  async function keyAccess(action) {
    if (keyOperation) fail('Finish the current recovery action first.');
    keyOperation = true;
    try { return await action(); } finally { keyOperation = false; recovery.forget(); }
  }

  async function refresh() {
    const client = getClient();
    if (!client) return;
    const id = ++refreshId;
    const crypto = client.getCrypto();
    const user = client.getUserId();
    const current = client.getDeviceId();
    const [{ devices }, infos, backup, secretStorage, crossSigning] = await Promise.all([
      client.getDevices(),
      crypto.getUserDeviceInfo([user], true),
      crypto.getKeyBackupInfo(),
      crypto.isSecretStorageReady(),
      crypto.getCrossSigningKeyId(),
    ]);
    const trusts = await Promise.all(devices.map(device => crypto.getDeviceVerificationStatus(user, device.device_id)));
    if (client !== getClient() || id !== refreshId) return;
    byId('identity').textContent = user + (crossSigning ? ' · Cross-signing fingerprint: ' + crossSigning : ' · Cross-signing unavailable here');
    byId('backup').textContent = backup ? 'Encrypted backup · ' + (backup.count ?? 0) + ' room-key sessions stored' +
      (secretStorage ? ' and protected secret storage is configured.' : '. Secret storage status is unavailable.') : 'No server-held encrypted room-key backup found.';
    byId('devices').replaceChildren(...devices.map((device, index) => {
      const info = infos.get(user)?.get(device.device_id);
      const row = element('li', (device.display_name ?? device.device_id) + ' · ' + device.device_id +
        (device.device_id === current ? ' · This browser' : '') +
        (trusts[index]?.signedByOwner ? ' · Cross-signed' : ' · Approval pending') +
        (device.last_seen_ts ? ' · Last active ' + date(device.last_seen_ts) : '') +
        (info?.getFingerprint() ? ' · Fingerprint ' + info.getFingerprint() : ''));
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

  function renderVerification() {
    const panel = byId('verification');
    panel.hidden = !active;
    panel.replaceChildren();
    if (!active) return;
    const { request, verifier } = active;
    const phase = request.phase;
    panel.append(element('h2', 'Compare verification codes'),
      element('p', request.otherUserId + (request.otherDeviceId ? ' · ' + request.otherDeviceId : '')));
    if (phase === VerificationPhase.Requested && !request.initiatedByMe) {
      panel.append(button('Accept verification request', () => request.accept()));
    } else if (phase === VerificationPhase.Ready) {
      panel.append(button('Start code comparison', async () => {
        watchVerifier(await request.startVerification(method));
      }));
    } else if (phase === VerificationPhase.Done || phase === VerificationPhase.Cancelled) {
      panel.append(element('p', phase === VerificationPhase.Done ? 'Verification completed.' : 'Verification ended.'));
      panel.append(button('Dismiss', () => { active = undefined; renderVerification(); }));
      return;
    } else if (!verifier?.getShowSasCallbacks()) {
      panel.append(element('p', 'Waiting for the other browser.'));
    }
    const match = verifier?.getShowSasCallbacks();
    if (match) {
      const details = match.sas.emoji?.map(([emoji, name]) => emoji + ' ' + name).join(' · ') ?? match.sas.decimal?.join(' · ');
      panel.append(element('p', details), element('p', 'Compare every value over a trusted channel before confirming.'),
        button('All values match', async () => {
          await match.confirm();
          renderVerification();
        }),
        button('Values differ', () => match.mismatch()));
    }
    panel.append(button('Cancel verification', () => request.cancel()));
  }

  function watchVerifier(verifier) {
    if (!active || active.verifier === verifier) return;
    const current = active;
    current.verifier = verifier;
    verifier.on(VerifierEvent.ShowSas, () => {
      if (active === current) renderVerification();
    });
    void verifier.verify().then(() => {
      if (active !== current) return;
      renderVerification();
      void refresh().catch(() => {});
    }).catch(() => { if (active === current) renderVerification(); });
    renderVerification();
  }

  function verify(request) {
    if (active?.request === request || (active?.request.pending && active.request !== request)) return;
    active = { request };
    request.on('change', () => {
      if (active?.request !== request) return;
      if (request.phase === VerificationPhase.Started && request.verifier) watchVerifier(request.verifier);
      renderVerification();
    });
    if (request.verifier) watchVerifier(request.verifier);
    renderVerification();
  }

  click('refresh-devices', refresh);
  click('verify-device', async () => verify(await getClient().getCrypto().requestOwnUserVerification()));
  submit('setup-recovery', form => keyAccess(async () => {
    const client = getClient();
    const crypto = client.getCrypto();
    const password = field(form, 'password').value;
    field(form, 'password').value = '';
    if (await client.secretStorage.getDefaultKeyId()) fail('Recovery is already configured. Use your existing recovery key.');
    if (!await crypto.isCrossSigningReady()) {
      if (await crypto.userHasCrossSigningKeys(client.getUserId(), true)) fail('Approve this device before setting up recovery.');
      await crypto.bootstrapCrossSigning({
        authUploadDeviceSigningKeys: makeRequest => authenticate(client, password, makeRequest),
      });
    }
    let generated;
    await crypto.bootstrapSecretStorage({
      createSecretStorageKey: async () => {
        generated = await crypto.createRecoveryKeyFromPassphrase();
        recovery.set(generated.privateKey);
        if (client === getClient()) {
          byId('generated-recovery').value = generated.encodedPrivateKey;
          byId('recovery-result').hidden = false;
          byId('clear-recovery').hidden = false;
        }
        return generated;
      },
      setupNewKeyBackup: !await crypto.getKeyBackupInfo(),
    });
    status('Protected recovery configured. Save the recovery key outside this browser.');
    await refresh();
  }));

  function clearDisplayedKey() {
    byId('generated-recovery').value = '';
    byId('recovery-result').hidden = true;
    byId('clear-recovery').hidden = true;
  }
  click('clear-recovery', clearDisplayedKey);
  submit('restore-recovery', form => keyAccess(async () => {
    const client = getClient();
    const crypto = client.getCrypto();
    const secret = field(form, 'secret').value.trim();
    field(form, 'secret').value = '';
    const key = await client.secretStorage.getKey();
    if (!key) fail('No protected recovery storage is configured.');
    const stored = await Promise.all(['master', 'self_signing', 'user_signing'].map(part =>
      client.secretStorage.isStored('m.cross_signing.' + part)));
    if (stored.some(keys => !keys || !Object.hasOwn(keys, key[0]))) {
      fail('The encrypted signing keys are unavailable. Try verification from a trusted device.');
    }
    const bytes = decodeRecoveryKey(secret);
    try {
      if (!await client.secretStorage.checkKey(bytes, key[1])) fail('The recovery key does not match this account.');
      recovery.set(bytes);
    } finally {
      bytes.fill(0);
    }
    if (!await crypto.userHasCrossSigningKeys(client.getUserId(), true)) fail('This account has no published cryptographic identity to restore.');
    // Existing identity only. Do not offer password UI or create a replacement if recovery fails.
    await crypto.bootstrapCrossSigning({});
    await crypto.loadSessionBackupPrivateKeyFromSecretStorage();
    const result = await crypto.restoreKeyBackup();
    status('Recovery restored ' + result.imported + ' room-key sessions.');
    await refresh();
  }));
  click('restore-local-backup', async () => {
    const crypto = getClient().getCrypto();
    const key = await crypto.getSessionBackupPrivateKey();
    if (!key) fail('No backup key from a trusted device is available yet.');
    key.fill(0);
    const result = await crypto.restoreKeyBackup();
    status('Recovery restored ' + result.imported + ' room-key sessions.');
    await refresh();
  });
  for (const id of ['revoke-device', 'revoke-others']) {
    submit(id, async form => {
      const client = getClient();
      const password = field(form, 'password').value;
      field(form, 'password').value = '';
      const selected = revokeId;
      if (id === 'revoke-device' && !selected) return;
      if (!confirm('Revoke access from the selected session or sessions? Existing recipient copies can persist.')) return;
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
    await authenticate(client, password, data => client.setPassword(data ?? {}, next, true));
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
    await authenticate(client, password, data => client.deactivateAccount(data, true));
    await onDelete(user);
  });
  if (policy.elementOrigin) {
    const peer = element('a', 'Open Element Web interoperability client');
    peer.href = policy.elementOrigin;
    peer.target = '_blank';
    peer.rel = 'noopener noreferrer';
    byId('element-peer').append(peer);
  }

  return {
    refresh,
    verify,
    clear() {
      refreshId += 1;
      pendingAuth?.();
      active = undefined;
      revokeId = undefined;
      renderVerification();
      clearDisplayedKey();
      byId('revoke-device').hidden = true;
      for (const id of ['identity', 'backup', 'revoke-target', 'devices']) byId(id).replaceChildren();
      for (const id of ['revoke-device', 'revoke-others', 'setup-recovery', 'restore-recovery', 'delete-account', 'change-password']) byId(id).reset();
    },
  };
}
