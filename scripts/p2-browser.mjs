import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { buildPackage, openPackage } from '../src/aesx-draft.js';

const origin = 'http://127.0.0.1:4174';
const accountA = process.env.PILOT_TEST_ALICE ?? 'alice';
const accountB = process.env.PILOT_TEST_BOB ?? 'bob';
const passwordA = process.env.PILOT_TEST_ALICE_PASSWORD;
const passwordB = process.env.PILOT_TEST_BOB_PASSWORD;
if (!passwordA || !passwordB) throw new Error('Provide the passwords of two fresh, synthetic Matrix accounts in the PILOT_TEST variables.');

const browser = await chromium.launch({ channel: process.env.HEXFIELD_BROWSER_CHANNEL ?? 'msedge' });
const marker = 'Pilot acceptance ' + crypto.randomUUID();
const form = (page, id) => page.locator('#' + id);
const accessToken = page => page.evaluate(() => JSON.parse(sessionStorage.getItem('hexfield.pilot.session')).access_token);
const quiet = new Set();
let phase = 'launch';
const pages = [];

async function openAccount(page) {
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  for (const name of ['Recovery', 'Preferences', 'Activity']) {
    const summary = page.locator('#account').getByText(name, { exact: true });
    if (!await summary.locator('..').evaluate(details => details.open)) await summary.click();
  }
}

async function profile(username, password, name) {
  const context = await browser.newContext({ acceptDownloads: true });
  context.on('dialog', dialog => dialog.accept());
  const page = await context.newPage();
  pages.push(page);
  page.on('pageerror', error => quiet.add(error.name + ': ' + error.message));
  page.on('response', response => {
    const request = response.request();
    if (!response.ok() && /\/(kick|login)$/.test(new URL(request.url()).pathname)) {
      void response.json().then(error => console.error('Matrix ' + new URL(request.url()).pathname.split('/').at(-1) +
        ' returned HTTP ' + response.status() + ' ' + error.errcode + '.')).catch(() => {});
    }
    if (response.ok() || !request.url().includes('/send/m.room.message/')) return;
    const content = request.postDataJSON();
    if (content?.msgtype === 'm.key.verification.request') {
      console.error('Verification request rejected with HTTP ' + response.status() + '. Fields: ' + Object.keys(content).join(', '));
    }
  });
  await page.goto(origin);
  await form(page, 'login').locator('[name=username]').fill(username);
  await form(page, 'login').locator('[name=password]').fill(password);
  await page.locator('#login details>summary').click();
  await form(page, 'login').locator('[name=device]').fill(name);
  await form(page, 'login').getByRole('button').click();
  await page.getByText('Matrix connected', { exact: true }).waitFor({ timeout: 30_000 });
  return page;
}

async function configureRecovery(page, password) {
  await openAccount(page);
  const setup = form(page, 'setup-recovery');
  await setup.getByLabel('Account password').fill(password);
  await setup.getByRole('button').click();
  await page.getByText('Protected recovery configured.', { exact: false }).waitFor({ timeout: 30_000 });
  const generated = await form(page, 'generated-recovery').inputValue();
  assert.ok(generated.length > 30);
  await page.getByRole('button', { name: 'Hide recovery key' }).click();
  await page.getByRole('button', { name: 'Messenger', exact: true }).click();
  return generated;
}

async function compare(first, second) {
  const via = page => form(page, 'verification');
  await via(second).getByRole('button', { name: 'Accept verification request' }).click({ timeout: 30_000 });
  await via(first).getByRole('button', { name: 'Start code comparison' }).click({ timeout: 30_000 });
  const accept = page => via(page).getByRole('button', { name: 'All values match' });
  await Promise.all([accept(first).waitFor({ timeout: 30_000 }), accept(second).waitFor({ timeout: 30_000 })]);
  assert.equal(await via(first).locator('p').nth(1).innerText(), await via(second).locator('p').nth(1).innerText());
  await Promise.all([accept(first).click(), accept(second).click()]);
  await Promise.all([first, second].map(page => via(page).getByText('Verification completed.').waitFor({ timeout: 30_000 })));
  await Promise.all([first, second].map(page => via(page).getByRole('button', { name: 'Dismiss' }).click()));
}

async function room(first, second, name, type) {
  const formA = form(first, 'create-room');
  await formA.locator('[name=type]').selectOption(type);
  if (type === 'group') await formA.locator('[name=name]').fill(name);
  await formA.locator('[name=members]').fill('@' + accountB + ':hexfield.local');
  await formA.getByRole('button').click();
  const invitation = second.locator('#rooms').getByRole('button', { name: /invitation/ }).last();
  await invitation.click({ timeout: 20_000 });
  await second.getByRole('button', { name: 'Join', exact: true }).click();
  await second.getByText('Joined · Matrix Megolm encryption').waitFor({ timeout: 20_000 });
  await first.getByText('Joined · Matrix Megolm encryption').waitFor({ timeout: 20_000 });
  if (type === 'group') await first.locator('#room-title').getByText(name, { exact: true }).waitFor();
}

async function send(page, message) {
  const box = form(page, 'compose');
  await box.getByLabel('Message', { exact: true }).fill(message);
  const response = page.waitForResponse(value => value.request().method() === 'PUT' && value.url().includes('/send/m.room.encrypted/'));
  await box.getByRole('button', { name: 'Send encrypted' }).click();
  const received = await response;
  const outgoing = received.request();
  assert.ok(outgoing.postDataJSON().ciphertext);
  assert.equal(outgoing.postData().includes(message), false);
  assert.equal(received.status(), 200);
  await page.getByText('Service accepted the encrypted event.').waitFor();
  return {
    id: (await received.json()).event_id,
    session: outgoing.postDataJSON().session_id,
    room: decodeURIComponent(new URL(outgoing.url()).pathname.split('/')[5]),
  };
}

const timelineRow = (page, text) => form(page, 'timeline').locator('li').filter({ has: page.getByText(text, { exact: true }) });

try {
  phase = 'sign in and bootstrap two identities';
  const [alice, bob] = await Promise.all([profile(accountA, passwordA, 'Alice browser'), profile(accountB, passwordB, 'Bob browser')]);
  const [recovery, bobRecovery] = await Promise.all([configureRecovery(alice, passwordA), configureRecovery(bob, passwordB)]);

  phase = 'join an encrypted direct room and compare SAS';
  await room(alice, bob, '', 'direct');
  const participant = form(alice, 'members').getByText('@' + accountB + ':hexfield.local', { exact: false });
  await alice.locator('#joined summary').click();
  await participant.getByRole('button', { name: 'Verify identity' }).click({ timeout: 25_000 });
  await compare(alice, bob);
  const direct = await send(alice, marker);
  await form(bob, 'timeline').getByText(marker, { exact: true }).waitFor();

  phase = 'restore encrypted drafts, hidden messages and change room lifetime';
  await openAccount(alice);
  await alice.getByLabel('Save encrypted text drafts in this browser across reloads').check();
  await alice.getByRole('button', { name: 'Messenger', exact: true }).click();
  const draft = marker + ' saved draft';
  const editor = form(alice, 'compose').getByLabel('Message', { exact: true });
  await editor.fill(draft);
  await alice.waitForFunction(() => Object.keys(localStorage).some(key => key.includes(':draft:')));
  assert.equal(await alice.evaluate(text => Object.values(localStorage).some(value => value.includes(text)), draft), false);
  const selectDirect = page => form(page, 'rooms').locator('[data-room-id=' + JSON.stringify(direct.room) + ']').click();
  await alice.reload();
  await selectDirect(alice);
  await alice.waitForFunction(text => document.querySelector('#compose textarea').value === text, draft);
  await send(alice, draft);
  await timelineRow(bob, draft).getByRole('button', { name: 'Hide on this device' }).click();
  await bob.reload();
  await selectDirect(bob);
  await timelineRow(bob, marker).waitFor();
  assert.equal(await timelineRow(bob, draft).count(), 0);
  await alice.locator('#joined summary').click();
  const lifetime = form(alice, 'room-retention');
  await lifetime.getByLabel('Message lifetime').selectOption('24');
  await lifetime.getByRole('button').click();
  await alice.getByText('Message lifetime updated.', { exact: false }).waitFor();
  const retention = await alice.request.get(origin + '/_matrix/client/v3/rooms/' + encodeURIComponent(direct.room) + '/state/m.room.retention/', {
    headers: { Authorization: 'Bearer ' + await accessToken(alice) },
  });
  assert.equal((await retention.json()).max_lifetime, 86_400_000);

  phase = 'stage Protect packages for a Secure Link and verified Matrix recipient';
  const workshop = await alice.context().newPage();
  await workshop.goto('http://127.0.0.1:4173/protect');
  await workshop.locator('[data-content=text]').click();
  await workshop.locator('#protect-text').fill(marker);
  await workshop.locator('#protect-secret').fill('synthetic Protect share password');
  await workshop.getByRole('button', { name: 'Encrypt', exact: true }).click();
  await workshop.locator('#protect-result').waitFor();
  const connecting = workshop.waitForEvent('popup');
  await workshop.locator('#connect-sharing').click();
  const connection = await connecting;
  await workshop.locator('#connected-sharing').waitFor();
  async function stageFromProtect(button, expected) {
    const opened = workshop.waitForEvent('popup');
    await workshop.getByRole('button', { name: button, exact: true }).click();
    const popup = await opened;
    await popup.getByRole('button', { name: 'Move staged package to the signed-in tab' }).click();
    await alice.locator('#protect-share-state').getByText(expected, { exact: false }).waitFor();
    await popup.close();
  }
  await stageFromProtect('Create link', 'Package selected in Protect.');
  await form(alice, 'link-create').getByRole('button', { name: 'Create retrieval link' }).click();
  await alice.getByText('Link created.', { exact: false }).waitFor();
  await stageFromProtect('Send to recipient', 'Package ready to send.');
  const recipient = form(alice, 'protect-recipient');
  await recipient.getByLabel('Direct conversation').selectOption(direct.room);
  const encryptedDelivery = alice.waitForResponse(reply => reply.ok() && reply.url().includes('/send/m.room.encrypted/'));
  await recipient.getByRole('button', { name: 'Send encrypted package' }).click();
  const wire = (await encryptedDelivery).request().postDataJSON();
  assert.ok(wire.ciphertext);
  assert.equal(JSON.stringify(wire).includes('Protected AESX package'), false);
  const packageRow = timelineRow(bob, 'Protected AESX package');
  await packageRow.getByText('Reveal AESX unlock key').click();
  const unlockKey = await packageRow.locator('details p').innerText();
  assert.match(unlockKey, /^[a-f0-9]{32}$/i);
  assert.equal(JSON.stringify(wire).includes(unlockKey), false);
  const stagedDownload = bob.waitForEvent('download');
  await packageRow.getByRole('button', { name: 'Download encrypted attachment' }).click();
  const stagedBytes = await readFile(await (await stagedDownload).path(), 'utf8');
  const openedEntries = await openPackage(stagedBytes, unlockKey);
  assert.equal(Buffer.from(openedEntries[0].bytes).toString(), marker);
  await connection.close();
  await workshop.close();

  phase = 'send and restore a Matrix attachment';
  const bytes = Buffer.from('synthetic attachment bytes');
  await form(alice, 'compose').getByLabel('Optional attachment').setInputFiles({
    name: 'private-pilot.txt', mimeType: 'text/plain', buffer: bytes,
  });
  const uploaded = alice.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/upload'));
  await send(alice, marker + ' attachment');
  const upload = await uploaded;
  assert.equal(upload.status(), 200);
  assert.equal(upload.url().includes('private-pilot.txt'), false);
  const media = (await upload.json()).content_uri.replace('mxc://', '');
  const token = await accessToken(alice);
  const cipher = await alice.request.get(origin + '/_matrix/client/v1/media/download/' + media, {
    headers: { Authorization: 'Bearer ' + token },
  });
  assert.ok(cipher.ok());
  assert.equal((await cipher.body()).equals(bytes), false);
  const ordinaryAttachment = timelineRow(bob, marker + ' attachment').getByRole('button', { name: 'Download encrypted attachment' });
  const download = bob.waitForEvent('download');
  await ordinaryAttachment.click();
  assert.deepEqual(await readFile(await (await download).path()), bytes);
  await bob.route('**/_matrix/client/v1/media/download/**', async route => {
    const response = await route.fetch();
    const changed = await response.body();
    changed[0] ^= 1;
    await route.fulfill({ response, body: changed });
  }, { times: 1 });
  await ordinaryAttachment.click();
  await bob.getByText('Mismatched SHA-256 digest', { exact: true }).waitFor();

  phase = 'deliver ciphertext across an offline reconnect';
  await bob.context().setOffline(true);
  await send(alice, marker + ' offline');
  await bob.context().setOffline(false);
  await form(bob, 'timeline').getByText(marker + ' offline', { exact: true }).waitFor({ timeout: 30_000 });

  phase = 'edit, reply, react, report a read receipt and redact';
  const lifecycle = marker + ' lifecycle';
  await send(alice, lifecycle);
  await timelineRow(bob, lifecycle).getByRole('button', { name: 'Reply', exact: true }).click();
  await send(bob, marker + ' reply');
  await timelineRow(alice, marker + ' reply').getByText(/Reply to/).waitFor();
  const annotation = bob.waitForRequest(request => request.method() === 'PUT' && new URL(request.url()).pathname.includes('/send/m.reaction/'));
  await timelineRow(bob, lifecycle).getByRole('button', { name: 'React 👍' }).click();
  assert.deepEqual((await annotation).postDataJSON()['m.relates_to'], {
    rel_type: 'm.annotation', key: '👍', event_id: await timelineRow(bob, lifecycle).getAttribute('data-event-id'),
  });
  await timelineRow(alice, lifecycle).getByText('1 👍', { exact: true }).waitFor();
  await timelineRow(alice, lifecycle).getByRole('button', { name: 'Edit' }).click();
  const edited = marker + ' edited';
  await send(alice, edited);
  await timelineRow(bob, edited).getByText(/Edited/).waitFor();
  await openAccount(bob);
  await bob.getByLabel('Send read receipts when I mark a room read').check();
  await bob.getByRole('button', { name: 'Messenger', exact: true }).click();
  const visibleReceipt = marker + ' receipt';
  await send(alice, visibleReceipt);
  await timelineRow(bob, visibleReceipt).waitFor();
  await bob.getByRole('button', { name: 'Mark read' }).click();
  await timelineRow(alice, visibleReceipt).getByText(/Read reported/).waitFor();
  await timelineRow(alice, edited).getByRole('button', { name: 'Request removal' }).click();
  await form(bob, 'timeline').getByText('A message was removed from this room.', { exact: true }).first().waitFor();
  assert.equal(await timelineRow(bob, edited).count(), 0);

  phase = 'verify unapproved and recovery device behavior';
  const pending = await profile(accountA, passwordA, 'Alice second browser');
  await form(pending, 'rooms').getByRole('button').first().click();
  const blocked = await send(bob, marker + ' unapproved-device check');
  const blockedRow = form(pending, 'timeline').getByText('Encrypted message · No usable key or trusted sender', { exact: false });
  await blockedRow.and(pending.locator('[data-event-id=' + JSON.stringify(blocked.id) + ']')).waitFor();
  assert.equal(await form(pending, 'timeline').getByText(marker + ' unapproved-device check', { exact: true }).count(), 0);
  const deadline = Date.now() + 35_000;
  let backedUp = 0;
  while (!backedUp && Date.now() < deadline) {
    const reply = await alice.request.get(origin + '/_matrix/client/v3/room_keys/version', {
      headers: { Authorization: 'Bearer ' + token },
    });
    assert.equal(reply.status(), 200);
    backedUp = (await reply.json()).count;
    if (!backedUp) await new Promise(resolve => setTimeout(resolve, 500));
  }
  assert.ok(backedUp > 0, 'The trusted browser should upload room keys before recovery.');
  await openAccount(pending);
  await form(pending, 'restore-recovery').getByLabel('User-held recovery key').fill(bobRecovery);
  await form(pending, 'restore-recovery').getByRole('button').click();
  await pending.getByText('The recovery key does not match this account.').waitFor();
  await form(pending, 'restore-recovery').getByLabel('User-held recovery key').fill(recovery);
  await form(pending, 'restore-recovery').getByRole('button').click();
  await pending.getByText('Recovery restored', { exact: false }).waitFor({ timeout: 30_000 });
  await pending.getByRole('button', { name: 'Messenger', exact: true }).click();
  await form(pending, 'timeline').getByText(marker, { exact: true }).waitFor({ timeout: 30_000 });

  phase = 'remove a group member and check future access';
  await room(alice, bob, 'Synthetic test group', 'group');
  const beforeRemoval = await send(alice, marker + ' group before removal');
  await form(bob, 'timeline').getByText(marker + ' group before removal', { exact: true }).waitFor();
  if (!await alice.locator('#joined details').evaluate(details => details.open)) await alice.locator('#joined summary').click();
  await form(alice, 'members').getByText('@' + accountB + ':hexfield.local', { exact: false }).getByRole('button', { name: 'Remove' }).click();
  await alice.getByText('Removal accepted.', { exact: false }).waitFor();
  await bob.getByText('Membership: leave', { exact: true }).waitFor({ timeout: 20_000 });
  const afterRemoval = await send(alice, marker + ' group after removal');
  assert.notEqual(beforeRemoval.session, afterRemoval.session);
  const forbidden = await bob.request.get(origin + '/_matrix/client/v3/rooms/' + encodeURIComponent(afterRemoval.room) +
    '/event/' + encodeURIComponent(afterRemoval.id), { headers: { Authorization: 'Bearer ' + await accessToken(bob) } });
  assert.equal(forbidden.status(), 404);
  assert.equal(await form(bob, 'rooms').getByRole('button', { name: 'Synthetic test group' }).count(), 0);

  phase = 'test hosted share and guest ciphertext download';
  await alice.getByRole('button', { name: 'Secure Links', exact: true }).click();
  const packageData = await buildPackage([{ name: 'fixture.txt', bytes, type: 'file' }], {
    mode: 'key', secret: '00112233445566778899AABBCCDDEEFF',
  });
  await form(alice, 'link-create').getByLabel('AESX package').setInputFiles({
    name: 'package.aesx', mimeType: 'application/octet-stream', buffer: Buffer.from(packageData),
  });
  await form(alice, 'link-create').getByLabel('Maximum retrieval requests').fill('1');
  await form(alice, 'link-create').getByRole('button', { name: 'Create retrieval link' }).click();
  await alice.getByText('Link created.', { exact: false }).waitFor();
  const shareUrl = await form(alice, 'share-url').inputValue();
  const guest = await (await browser.newContext({ acceptDownloads: true })).newPage();
  await guest.goto(shareUrl);
  const shared = guest.waitForEvent('download');
  await guest.getByRole('button', { name: 'Download ciphertext' }).click();
  assert.equal(await readFile(await (await shared).path(), 'utf8'), packageData);
  await guest.getByRole('button', { name: 'Download ciphertext' }).click();
  await guest.getByText('Share unavailable.').waitFor();

  phase = 'upload to an opted-in category and download from another device';
  await alice.getByRole('button', { name: 'Cloud Vault', exact: true }).click();
  const vault = form(alice, 'vault-upload');
  await alice.locator('.upload-panel>summary').click();
  await vault.getByLabel('File', { exact: true }).setInputFiles({
    name: 'package.aesx', mimeType: 'application/octet-stream', buffer: Buffer.from(packageData),
  });
  await vault.getByRole('button', { name: 'Review and upload' }).click();
  await alice.getByText('Enable this category', { exact: false }).waitFor();
  await openAccount(alice);
  await alice.getByLabel('Enable upload of AESX packages').check();
  await alice.getByRole('button', { name: 'Cloud Vault', exact: true }).click();
  await vault.getByRole('button', { name: 'Review and upload' }).click();
  await alice.getByText('Encrypted record uploaded.').waitFor();
  await pending.getByRole('button', { name: 'Cloud Vault', exact: true }).click();
  const synced = pending.waitForEvent('download');
  await pending.getByRole('button', { name: 'Download current' }).click();
  assert.equal(await readFile(await (await synced).path(), 'utf8'), packageData);

  if (process.env.PILOT_TEST_ELEMENT === '1') {
    phase = 'restore access in Element Web';
    const peer = await browser.newPage();
    await peer.goto('http://127.0.0.1:8080/#/login');
    await peer.getByRole('textbox', { name: 'Username', exact: true }).fill(accountB);
    await peer.getByLabel('Password', { exact: true }).fill(passwordB);
    await peer.getByRole('button', { name: 'Sign in', exact: true }).click();
    await peer.getByRole('button', { name: 'Use recovery key', exact: true }).click({ timeout: 25_000 });
    const recoveryDialog = peer.getByRole('dialog').filter({ hasText: 'Enter your recovery key' });
    await recoveryDialog.locator('input').first().fill(bobRecovery);
    await recoveryDialog.getByRole('button', { name: 'Continue', exact: true }).click();
    await recoveryDialog.waitFor({ state: 'hidden', timeout: 30_000 });
    await peer.getByRole('heading', { name: 'Verify this device', exact: true }).waitFor({ state: 'hidden', timeout: 30_000 });
    await peer.goto('http://127.0.0.1:8080/#/room/' + encodeURIComponent(direct.room));
    await alice.getByRole('button', { name: 'Messenger', exact: true }).click();
    await form(alice, 'rooms').getByRole('button').filter({ hasNotText: 'Synthetic test group' }).click();
    await send(alice, marker + ' Element peer');
    await peer.getByText(marker + ' Element peer', { exact: true }).waitFor({ timeout: 30_000 });
    const sentRow = timelineRow(alice, marker + ' Element peer');
    const eventId = await sentRow.getAttribute('data-event-id');
    const outbound = alice.waitForRequest(request => request.method() === 'PUT' && new URL(request.url()).pathname.includes('/send/m.reaction/'));
    await sentRow.getByRole('button', { name: 'React 👍' }).click();
    assert.equal((await outbound).postDataJSON()['m.relates_to'].event_id, eventId);
    const peerTile = peer.getByText(marker + ' Element peer', { exact: true }).locator('xpath=ancestor::*[contains(@class,"mx_EventTile ") or contains(@class,"mx_EventTile--")][1]');
    const peerReaction = peerTile.locator('.mx_ReactionsRow button').filter({ hasText: '1' }).first();
    await peerReaction.waitFor({ timeout: 30_000 });
    const interoperable = peer.waitForRequest(request => request.method() === 'PUT' && new URL(request.url()).pathname.includes('/send/m.reaction/'));
    await peerReaction.click();
    assert.equal((await interoperable).postDataJSON()['m.relates_to'].event_id, eventId);
    await sentRow.getByText('2 👍', { exact: true }).waitFor({ timeout: 30_000 });
    const editor = peer.locator('[contenteditable=true]').first();
    await editor.fill(marker + ' Element reply');
    await editor.press('Enter');
    await form(alice, 'timeline').getByText(marker + ' Element reply', { exact: true }).waitFor({ timeout: 30_000 });
    console.log('Passed encrypted messaging and standard reactions in both directions with Element Web.');
  }

  phase = 'revoke the recovered session';
  const revokedToken = await accessToken(pending);
  await openAccount(alice);
  const device = form(alice, 'devices').locator('li').filter({ hasText: 'Alice second browser' });
  await device.getByRole('button', { name: 'Select for revocation' }).click();
  await form(alice, 'revoke-device').getByLabel('Account password').fill(passwordA);
  await form(alice, 'revoke-device').getByRole('button').click();
  await alice.getByText('Device revocation accepted.').waitFor();
  const revoked = await pending.request.get(origin + '/api/vault', { headers: { Authorization: 'Bearer ' + revokedToken } });
  assert.equal(revoked.status(), 401);

  if (process.env.PILOT_TEST_TRUSTED_DEVICE === '1') {
    phase = 'approve and recover using an already trusted browser';
    const approved = await profile(accountA, passwordA, 'Alice trusted handover');
    await openAccount(approved);
    await approved.getByRole('button', { name: 'Request device verification' }).click();
    await compare(approved, alice);
    const button = approved.getByRole('button', { name: 'Restore backup shared by trusted device' });
    const timeout = Date.now() + 25_000;
    while (Date.now() < timeout) {
      await button.click();
      await button.isEnabled();
      const outcome = await approved.locator('#status').textContent();
      if (outcome?.startsWith('Recovery restored')) break;
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    await approved.getByText('Recovery restored', { exact: false }).waitFor({ timeout: 2000 });
    await approved.getByRole('button', { name: 'Messenger', exact: true }).click();
    await form(approved, 'rooms').getByRole('button').filter({ hasNotText: 'Synthetic test group' }).click();
    await form(approved, 'timeline').getByText(marker, { exact: true }).waitFor();
    console.log('Passed trusted-device verification and encrypted room-key handover.');
  }

  if (process.env.PILOT_TEST_LIMITS === '1') {
    phase = 'enforce the configured device and participant limits';
    const policy = await (await alice.request.get(origin + '/api/policy')).json();
    const before = await alice.request.get(origin + '/_matrix/client/v3/devices', {
      headers: { Authorization: 'Bearer ' + token },
    });
    const slots = policy.maxDevices - (await before.json()).devices.length;
    assert.ok(slots > 0);
    const logins = await Promise.all(Array.from({ length: slots + 1 }, () =>
      alice.request.post(origin + '/_matrix/client/v3/login', {
        data: {
          type: 'm.login.password',
          identifier: { type: 'm.id.user', user: accountA },
          password: passwordA,
          initial_device_display_name: 'Concurrent quota check',
        },
      })));
    try {
      assert.equal(logins.filter(reply => reply.ok()).length, slots);
      const denied = logins.find(reply => !reply.ok());
      assert.equal(denied.status(), 403);
      const tooMany = await alice.request.post(origin + '/_matrix/client/v3/createRoom', {
        headers: { Authorization: 'Bearer ' + token },
        data: {
          preset: 'private_chat',
          invite: Array.from({ length: policy.maxParticipants }, (_, index) => '@participant' + index + ':hexfield.local'),
        },
      });
      assert.equal(tooMany.status(), 403);
    } finally {
      for (const accepted of logins.filter(reply => reply.ok())) {
        const session = await accepted.json();
        await alice.request.post(origin + '/_matrix/client/v3/logout', {
          headers: { Authorization: 'Bearer ' + session.access_token },
          data: {},
        });
      }
    }
    console.log('Passed the concurrent device-cap and group participant-limit checks.');
  }
  if (process.env.PILOT_TEST_IDENTITY_CHANGE === '1') {
    phase = 'block sends after a verified peer changes their identity';
    await alice.getByRole('button', { name: 'Messenger', exact: true }).click();
    await form(alice, 'rooms').getByRole('button').filter({ hasNotText: 'Synthetic test group' }).click();
    const helper = fork(new URL('../pilot/checks/identity-helper.mjs', import.meta.url), [], {
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    try {
      const receipt = once(helper, 'message', { signal: AbortSignal.timeout(40_000) });
      helper.send({ origin, username: accountB, password: passwordB, recovery: bobRecovery });
      const [outcome] = await receipt;
      if (!outcome.ok) throw new Error('The synthetic identity rotation helper failed.');
    } finally { helper.kill(); }
    if (!await alice.locator('#joined details').evaluate(details => details.open)) await alice.locator('#joined summary').click();
    await form(alice, 'members').getByText('Identity changed', { exact: false }).waitFor({ timeout: 25_000 });
    await form(alice, 'compose').getByLabel('Message', { exact: true }).fill(marker + ' must be blocked');
    const outgoing = [];
    const recordSend = request => { if (request.url().includes('/send/m.room.encrypted/')) outgoing.push(request); };
    alice.on('request', recordSend);
    await form(alice, 'compose').getByRole('button', { name: 'Send encrypted' }).click();
    await alice.getByText('A participant’s identity changed.', { exact: false }).waitFor();
    alice.off('request', recordSend);
    assert.equal(outgoing.length, 0);
    console.log('Passed recipient identity-change detection and blocked encrypted sending pending re-verification.');
  }
  assert.deepEqual([...quiet], []);
  console.log('Passed direct and group messaging, attachments, offline delivery, pending-device isolation, recovery, revocation, group removal, guest share and Vault sync.');
} catch (error) {
  console.error('Failed phase: ' + phase);
  for (const page of pages) console.error(await form(page, 'status').textContent().catch(() => 'Status unavailable.'));
  for (const message of quiet) console.error(message);
  throw error;
} finally {
  await browser.close();
}
