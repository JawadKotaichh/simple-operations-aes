import { EventStatus, EventType, Preset, RoomEvent } from 'matrix-js-sdk';
import attachment from 'matrix-encrypt-attachment';
import { MAX_FILE_BYTES } from '../src/aesx-draft.js';
import { byId, button, click, date, download, element, fail, field, status, submit } from './ui.mjs';
import { localMessages } from './local-messages.mjs';

const encrypted = EventType.RoomMessageEncrypted;
const message = EventType.RoomMessage;
const membership = EventType.RoomMember;
const reactionType = 'local.hexfield.reaction';
const annotation = 'm.annotation';
const reactionKey = '👍';
const encryption = 'm.megolm.v1.aes-sha2';
const protectedPackage = 'local.hexfield.protected_package';
const retentionType = 'm.room.retention';

export function setupMessenger(getClient, policy, preferences, verify, notice) {
  let roomId;
  let context;
  let timelineFrame = 0;
  let priorMembers;
  let priorRooms;
  let priorRoomActions;
  const local = localMessages();
  let hiddenEvents = new Set();
  let retentionState;
  let composerRevision = 0;
  const inspected = new Set();
  const sending = new Set();
  const retryDrafts = new Map();
  const roomDeviceSets = new Map();
  const eventWatches = new WeakSet();
  const own = client => client.getUserId();
  const cryptoFor = client => client.getCrypto();
  const room = client => client?.getRoom(roomId);
  const attachmentLimit = Math.min(MAX_FILE_BYTES, policy.quotaBytes);
  const clientReady = client => ['PREPARED', 'SYNCING'].includes(client.getSyncState());

  function existingRoom() {
    const client = getClient();
    const current = room(client);
    if (!current) fail('Choose a conversation.');
    return [client, current];
  }

  function resetContext(clear = false) {
    context = undefined;
    byId('compose-context').textContent = '';
    byId('cancel-compose').hidden = true;
    if (clear) {
      composerRevision += 1;
      byId('compose').reset();
    }
  }

  const draftInput = field(byId('compose'), 'body');
  const draftError = () => status('Local draft storage is unavailable.');
  function restoreDraft(client, id) {
    if (!preferences().drafts) return;
    const revision = composerRevision;
    void local.read(client, id).then(text => {
      if (getClient() === client && roomId === id && revision === composerRevision && preferences().drafts) draftInput.value = text;
    }).catch(draftError);
  }
  draftInput.addEventListener('input', () => {
    composerRevision += 1;
    const client = getClient();
    if (client && roomId && !context && preferences().drafts) void local.save(client, roomId, draftInput.value).catch(draftError);
  });

  function participant(value, client) {
    const id = value.trim();
    if (!/^@[a-z0-9._=+/\-]+:[a-z0-9.-]+(?::\d{1,5})?$/.test(id) ||
        (!policy.federation && !id.endsWith(':' + policy.matrixName)) || id === own(client)) {
      fail(policy.federation ? 'Enter another Matrix account ID.' : 'Enter another local Matrix account ID.');
    }
    return id;
  }

  function directRecipient(client, current) {
    if (current.getMyMembership() !== 'join' || current.getInvitedMemberCount() !== 0 ||
        current.currentState.getStateEvents(EventType.RoomCreate, '')?.getContent()['local.hexfield.direct'] !== true) return;
    const members = current.getJoinedMembers();
    if (members.length === 2) return members.find(member => member.userId !== own(client))?.userId;
  }

  async function requireEncryptedRoom(client, current, recipient) {
    if (current.getMyMembership() !== 'join' || !clientReady(client)) fail('Wait for membership and synchronization before sending.');
    if (current.currentState.getStateEvents(EventType.RoomEncryption, '')?.getContent().algorithm !== encryption ||
        !await cryptoFor(client).isEncryptionEnabledInRoom(current.roomId)) {
      fail('This room does not have the required Matrix encryption.');
    }
    const myTrust = await cryptoFor(client).getDeviceVerificationStatus(own(client), client.getDeviceId());
    if (!myTrust?.signedByOwner) fail('Approve this device or restore cryptographic access first.');
    const activeMembers = Object.keys((await client.getJoinedRoomMembers(current.roomId)).joined).sort();
    const localMembers = current.getJoinedMembers().map(member => member.userId).sort();
    if (activeMembers.join(' ') !== localMembers.join(' ')) fail('Membership changed. Wait for Matrix sync before sending.');
    const recipients = activeMembers.filter(id => id !== own(client));
    if (recipient && (recipients.length !== 1 || recipients[0] !== recipient || directRecipient(client, current) !== recipient)) {
      fail('The selected recipient is no longer the sole other member of this direct conversation.');
    }
    const devices = await cryptoFor(client).getUserDeviceInfo(activeMembers, true);
    for (const recipient of recipients) {
      const trust = await cryptoFor(client).getUserVerificationStatus(recipient);
      if (trust?.needsUserApproval) fail('A participant’s identity changed. Verify the new identity before sending.');
      if (!trust?.isCrossSigningVerified()) fail('Verify the identities of joined participants before sending.');
    }
    if (getClient() !== client || !clientReady(client) || current.getMyMembership() !== 'join' ||
        current.getJoinedMembers().map(member => member.userId).sort().join(' ') !== activeMembers.join(' ')) {
      fail('Session or room membership changed.');
    }
    return JSON.stringify(activeMembers.map(user => [user, [...(devices.get(user)?.values() ?? [])]
      .map(device => [device.deviceId, device.getFingerprint()])
      .sort((left, right) => left[0].localeCompare(right[0]))]));
  }

  async function send(client, current, content, failedEvent) {
    const id = current.roomId;
    if (sending.has(id)) fail('Wait for the current send to finish.');
    sending.add(id);
    const txn = failedEvent?.getTxnId() ?? client.makeTxnId();
    let attempted = false;
    try {
      const fingerprint = await requireEncryptedRoom(client, current, content[protectedPackage]?.recipient);
      if (failedEvent || roomDeviceSets.get(id) !== fingerprint) await cryptoFor(client).forceDiscardSession(id);
      roomDeviceSets.set(id, fingerprint);
      if (failedEvent) client.cancelPendingEvent(failedEvent);
      // Preserve the transaction ID on retry. Re-encrypt in case membership or trust changed.
      attempted = true;
      await client.sendEvent(id, message, structuredClone(content), txn);
      retryDrafts.delete(txn);
    } catch (error) {
      if (attempted && getClient() === client) {
        retryDrafts.set(txn, content);
        if (retryDrafts.size > 20) retryDrafts.delete(retryDrafts.keys().next().value);
      }
      throw error;
    } finally {
      sending.delete(id);
    }
  }

  async function react(client, current, id) {
    const roomId = current.roomId;
    if (sending.has(roomId)) fail('Wait for the current send to finish.');
    sending.add(roomId);
    try {
      await requireEncryptedRoom(client, current);
      await client.sendEvent(roomId, EventType.Reaction, {
        'm.relates_to': { rel_type: annotation, event_id: id, key: reactionKey },
      });
    } finally {
      sending.delete(roomId);
    }
  }

  function renderRooms() {
    const client = getClient();
    if (!client) return;
    const rooms = client.getRooms().filter(item => ['join', 'invite'].includes(item.getMyMembership()));
    const signature = JSON.stringify([roomId, rooms.map(item => [item.roomId, item.name, item.getMyMembership()])]);
    if (signature === priorRooms) return;
    priorRooms = signature;
    const inFocus = document.activeElement?.dataset.roomId;
    let restoreFocus;
    byId('rooms').replaceChildren(...rooms.map(item => {
      const row = element('li');
      const pick = button(item.name + (item.getMyMembership() === 'invite' ? ' · invitation' : ''), async () => {
        if (roomId !== item.roomId) {
          roomId = item.roomId;
          priorMembers = undefined;
          resetContext(true);
          hiddenEvents = local.hidden(client, roomId);
          restoreDraft(client, roomId);
          byId('search').value = '';
        }
        renderRooms();
        updateRoom();
      });
      pick.setAttribute('aria-pressed', String(roomId === item.roomId));
      pick.dataset.roomId = item.roomId;
      if (inFocus === item.roomId) restoreFocus = pick;
      row.append(pick);
      return row;
    }));
    restoreFocus?.focus({ preventScroll: true });
  }

  function memberRow(client, current, member) {
    const node = element('li', member.userId + ' · ' + member.membership + ' · Checking identity…');
    const canManage = current.getMember(own(client))?.powerLevel >= 50;
    void cryptoFor(client).getUserVerificationStatus(member.userId).then(trust => {
      node.textContent = member.userId + ' · ' + member.membership + ' · ' +
        (trust?.needsUserApproval ? 'Identity changed' : trust?.isCrossSigningVerified() ? 'Verified identity' : 'Unverified identity');
      if (member.userId !== own(client) && member.membership === 'join') {
        node.append(' ', button('Verify identity', async () => {
          await cryptoFor(client).getUserDeviceInfo([member.userId], true);
          verify(await cryptoFor(client).requestVerificationDM(member.userId, current.roomId));
        }));
        const ignored = client.getIgnoredUsers().includes(member.userId);
        node.append(' ', button(ignored ? 'Unblock' : 'Block', async () => {
          const existing = client.getIgnoredUsers().filter(id => id !== member.userId);
          await client.setIgnoredUsers(ignored ? existing : [...existing, member.userId]);
          priorMembers = undefined;
          updateRoom();
        }));
      }
      if (canManage && member.userId !== own(client)) {
        node.append(' ', button('Remove', async () => {
          if (!confirm('Remove ' + member.userId + ' from this room? Earlier copies can persist.')) return;
          const composer = byId('compose').querySelector('fieldset');
          composer.disabled = true;
          try {
            await client.kick(current.roomId, member.userId);
            await cryptoFor(client).forceDiscardSession(current.roomId);
            status('Removal accepted. Future key access follows updated Matrix membership.');
          } finally {
            composer.disabled = false;
          }
        }));
      }
    }).catch(() => { node.textContent = member.userId + ' · Identity unavailable'; });
    return node;
  }

  function updateRoom() {
    const client = getClient();
    const current = room(client);
    byId('conversation').hidden = !current;
    if (!current) return;
    const state = current.getMyMembership();
    byId('room-title').textContent = current.name;
    const algorithm = current.currentState.getStateEvents(EventType.RoomEncryption, '')?.getContent().algorithm;
    byId('room-state').textContent = state !== 'join' ? 'Membership: ' + state :
      algorithm === encryption ? 'Joined · Matrix Megolm encryption' : 'Joined · Required encryption unavailable';
    byId('joined').hidden = state !== 'join';
    const signatureOfActions = current.roomId + ' ' + state;
    if (signatureOfActions !== priorRoomActions) {
      priorRoomActions = signatureOfActions;
      const actions = byId('room-actions');
      actions.replaceChildren();
      if (state === 'invite') {
        actions.append(button('Join', () => client.joinRoom(current.roomId)), button('Decline', () => client.leave(current.roomId)));
      } else if (state === 'join') {
        actions.append(button('Leave', async () => {
          if (confirm('Leave this room? Previously downloaded copies remain on their devices.')) await client.leave(current.roomId);
        }), button('Mark read', async () => {
          const event = current.getLiveTimeline().getEvents().findLast(item => item.getId() && !item.status);
          if (event) {
            await client.setRoomReadMarkers(current.roomId, event.getId(), preferences().receipts ? event : undefined);
            status(preferences().receipts ? 'Read receipt reported by this client.' : 'Private read marker updated.');
          }
        }));
      }
    }
    if (state !== 'join') return;
    const members = [...current.getJoinedMembers(), ...current.getMembersWithMembership('invite')];
    const signature = JSON.stringify(members.map(member => [member.userId, member.membership, member.powerLevel]));
    if (signature !== priorMembers) {
      priorMembers = signature;
      byId('members').replaceChildren(...members.map(member => memberRow(client, current, member)));
    }
    byId('invite').hidden = current.getMember(own(client))?.powerLevel < 50;
    const retention = current.currentState.getStateEvents(retentionType, '');
    const retentionForm = byId('room-retention');
    retentionForm.hidden = !current.currentState.maySendStateEvent(retentionType, own(client));
    const retentionSignature = current.roomId + ':' + (retention?.getId() ?? '');
    if (retentionState !== retentionSignature) {
      const hours = field(retentionForm, 'hours');
      const value = String(retention?.getContent().max_lifetime / 3_600_000);
      hours.value = [...hours.options].some(option => option.value === value) ? value : '';
      retentionState = retentionSignature;
    }
    scheduleTimeline();
  }

  async function receiveAttachment(client, content) {
    const descriptor = content.file;
    const match = /^mxc:\/\/([a-z0-9.-]+)\/([A-Za-z0-9_-]+)$/.exec(descriptor?.url ?? '');
    if (!match || match[1] !== policy.matrixName || descriptor.v !== 'v2') fail('Invalid encrypted attachment reference.');
    const reply = await fetch('/_matrix/client/v1/media/download/' + match[1] + '/' + match[2], {
      headers: { Authorization: 'Bearer ' + client.getAccessToken() },
      redirect: 'error', cache: 'no-store',
    });
    if (!reply.ok) fail('Attachment unavailable.');
    const reader = reply.body.getReader();
    const chunks = [];
    let length = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > attachmentLimit) fail('Attachment exceeds the pilot limit.');
        chunks.push(value);
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    const cipher = await new Blob(chunks).arrayBuffer();
    const bytes = await attachment.decryptAttachment(cipher, descriptor);
    if (client !== getClient()) return;
    const name = String(content.filename ?? content.body ?? 'attachment').replace(/[\x00-\x1f/\\:*?"<>|]/g, '_').slice(0, 160);
    download(bytes, name || 'attachment');
    status('Attachment hash verified and file restored.');
  }

  function eventRow(client, current, event, reactions) {
    const type = event.getType();
    const wireEncrypted = event.getWireType() === encrypted;
    const content = event.getContent();
    const id = event.getId();
    if (hiddenEvents.has(id) || client.getIgnoredUsers().includes(event.getSender())) return;
    if (type === membership) {
      return element('li', event.getStateKey() + ' · Membership: ' + content.membership, 'muted');
    }
    if (!wireEncrypted && !(event.status && type === message)) return;
    if (event.isRedacted()) return element('li', 'A message was removed from this room.', 'muted');
    if (type === encrypted || event.isDecryptionFailure()) {
      return element('li', 'Encrypted message · No usable key or trusted sender on this device.', 'muted');
    }
    if (type !== message || content.msgtype === reactionType || typeof content.body !== 'string') return;
    const query = byId('search').value.toLocaleLowerCase().trim();
    if (query && !content.body.toLocaleLowerCase().includes(query)) return;
    const row = element('li');
    const ownMessage = event.getSender() === own(client);
    const receipt = ownMessage && current.getReceiptsForEvent(event).some(item => item.type === 'm.read' && item.userId !== own(client));
    const delivery = event.status === EventStatus.NOT_SENT ? 'Failed' : event.status === EventStatus.SENT ? 'Service accepted' :
      event.status ? 'Queued or sending' : receipt ? 'Read reported' : ownMessage ? 'Service accepted' : 'Received by this client';
    row.append(element('div', event.getSender() + ' · ' + date(event.getTs()) + ' · ' + delivery +
      (event.replacingEvent() ? ' · Edited' : ''), 'muted'));
    const reply = event.getRelation()?.['m.in_reply_to'] ?? event.getWireContent()['m.relates_to']?.['m.in_reply_to'];
    if (reply) row.append(element('div', 'Reply to ' + reply.event_id, 'muted'));
    row.append(element('p', content.body, 'message-body'));
    for (const [key, senders] of reactions.get(id) ?? []) {
      row.append(element('p', senders.size + ' ' + key, 'muted'));
    }
    const actions = element('div', undefined, 'actions');
    if (content.file && wireEncrypted) actions.append(button('Download encrypted attachment', () => receiveAttachment(client, content)));
    const shared = content[protectedPackage];
    if (wireEncrypted && content.file && shared?.version === 1 && /^[\da-f]{32}$/i.test(shared.key ?? '') &&
        (ownMessage || shared.recipient === own(client))) {
      const unlock = element('details');
      unlock.append(element('summary', 'Reveal AESX unlock key'), element('p', shared.key));
      row.append(unlock);
    }
    if (ownMessage && event.status === EventStatus.NOT_SENT) {
      const draft = retryDrafts.get(event.getTxnId());
      if (draft) actions.append(button('Retry', () => send(client, current, draft, event)));
    }
    if (id && !event.status) {
      actions.append(button('Reply', () => {
        context = { kind: 'reply', id };
        byId('compose-context').textContent = 'Replying to a message from ' + event.getSender();
        byId('cancel-compose').hidden = false;
        field(byId('compose'), 'body').focus();
      }), button('React 👍', () => react(client, current, id)),
      button('Hide on this device', () => {
        const next = new Set(hiddenEvents).add(id);
        local.hide(client, current.roomId, next);
        hiddenEvents = next;
        scheduleTimeline();
      }), button('Inspect encryption', () => {
        if (inspected.has(id)) inspected.delete(id);
        else inspected.add(id);
        scheduleTimeline();
      }));
      if (ownMessage && content.msgtype === 'm.text') actions.append(button('Edit', () => {
        context = { kind: 'edit', id };
        byId('compose-context').textContent = 'Editing your message. Earlier copies can persist.';
        byId('cancel-compose').hidden = false;
        const input = field(byId('compose'), 'body');
        input.value = content.body;
        input.focus();
      }));
      if (ownMessage) actions.append(button('Request removal', async () => {
        if (confirm('Remove this message from the room timeline? Recipient copies can persist.')) await client.redactEvent(current.roomId, id);
      }));
      else actions.append(button('Report event ID', async () => {
        if (confirm('Report this event ID and room ID to the local homeserver? The decrypted message is excluded.')) {
          await client.reportEvent(current.roomId, id, -100, '');
          status('Event report submitted.');
        }
      }));
    }
    row.append(actions);
    if (inspected.has(id)) {
      row.append(element('p', 'The Matrix event is protected with Megolm. The homeserver routes ciphertext by room and event ID. Matrix attachment descriptors carry keys and a ciphertext hash inside the encrypted message. This view omits key material.', 'muted'));
    }
    return row;
  }

  function scheduleTimeline() {
    if (timelineFrame) return;
    timelineFrame = requestAnimationFrame(() => {
      timelineFrame = 0;
      const client = getClient();
      const current = room(client);
      if (current?.getMyMembership() !== 'join') return;
      const events = current.getLiveTimeline().getEvents();
      const reactions = new Map();
      const ignored = new Set(client.getIgnoredUsers());
      for (const event of events) {
        if (event.isRedacted() || event.isDecryptionFailure() || ignored.has(event.getSender()) ||
            (event.status && event.status !== EventStatus.SENT)) continue;
        const content = event.getContent();
        const relation = event.getType() === EventType.Reaction ? event.getRelation() :
          event.getWireType() === encrypted && content.msgtype === reactionType ?
            { rel_type: annotation, event_id: content['local.hexfield.target'], key: reactionKey } : null;
        if (relation?.rel_type !== annotation || typeof relation.event_id !== 'string' ||
            typeof relation.key !== 'string' || !relation.key || relation.key.length > 64) continue;
        if (!reactions.has(relation.event_id)) reactions.set(relation.event_id, new Map());
        const keys = reactions.get(relation.event_id);
        if (!keys.has(relation.key)) keys.set(relation.key, new Set());
        keys.get(relation.key).add(event.getSender());
      }
      const timeline = byId('timeline');
      const focus = document.activeElement;
      const focusedRow = focus?.closest('#timeline li');
      const actionIndex = focusedRow ? [...focusedRow.querySelectorAll('button')].indexOf(focus) : -1;
      const scroll = timeline.scrollTop;
      const rows = events.map(event => {
        const row = eventRow(client, current, event, reactions);
        if (row && event.getId()) row.dataset.eventId = event.getId();
        return row;
      }).filter(Boolean);
      timeline.replaceChildren(...rows);
      if (actionIndex >= 0) rows.find(row => row.dataset.eventId === focusedRow.dataset.eventId)?.querySelectorAll('button')[actionIndex]?.focus({ preventScroll: true });
      timeline.scrollTop = scroll;
    });
  }

  submit('create-room', async form => {
    const client = getClient();
    if (!client || !clientReady(client)) fail('Wait for Matrix synchronization.');
    const direct = field(form, 'type').value === 'direct';
    const rawMembers = field(form, 'members').value.split(/[\s,]+/).filter(Boolean);
    const invite = [...new Set(rawMembers.map(value => participant(value, client)))];
    if (direct && invite.length !== 1) fail('A direct conversation requires one Matrix ID.');
    if (invite.length >= policy.maxParticipants) fail('Participant limit exceeded.');
    const name = field(form, 'name').value.trim();
    if (!direct && !name) fail('Enter a group name. Members and the server can see it.');
    const result = await client.createRoom({
      preset: Preset.PrivateChat,
      visibility: 'private',
      is_direct: direct,
      name: direct ? undefined : name,
      invite,
      creation_content: { 'm.federate': Boolean(policy.federation), 'local.hexfield.direct': direct },
      initial_state: [
        { type: EventType.RoomEncryption, state_key: '', content: { algorithm: encryption } },
        { type: EventType.RoomHistoryVisibility, state_key: '', content: { history_visibility: 'joined' } },
      ],
    });
    if (getClient() !== client) return;
    if (direct) {
      const existing = client.getAccountData('m.direct')?.getContent() ?? {};
      await client.setAccountData('m.direct', { ...existing, [invite[0]]: [...(existing[invite[0]] ?? []), result.room_id] });
    }
    roomId = result.room_id;
    hiddenEvents = local.hidden(client, roomId);
    priorMembers = undefined;
    resetContext(true);
    renderRooms();
    updateRoom();
    form.reset();
    status('Encrypted room created.');
  });

  submit('invite', async form => {
    const [client, current] = existingRoom();
    if (current.currentState.getStateEvents(EventType.RoomCreate, '')?.getContent()['local.hexfield.direct']) {
      fail('Create a group to invite additional participants.');
    }
    const max = current.getJoinedMemberCount() + current.getInvitedMemberCount();
    if (max >= policy.maxParticipants) fail('Participant limit reached.');
    await client.invite(current.roomId, participant(field(form, 'user').value, client));
    form.reset();
    status('Invitation sent.');
  });

  submit('room-retention', async form => {
    const [client, current] = existingRoom();
    if (!current.currentState.maySendStateEvent(retentionType, own(client))) fail('You cannot change retention for this room.');
    const hours = field(form, 'hours').value;
    if (!['', '1', '24', '168'].includes(hours)) fail('Choose a supported message lifetime.');
    await client.sendStateEvent(current.roomId, retentionType, hours ? { max_lifetime: Number(hours) * 3_600_000 } : {}, '');
    status('Message lifetime updated. The server applies its configured maximum during cleanup.');
  });

  submit('compose', async form => {
    const [client, current] = existingRoom();
    const body = field(form, 'body').value.trim();
    const file = field(form, 'attachment').files[0];
    const selectedContext = context;
    if (!body && !file) fail('Write a message or choose a file.');
    if (selectedContext?.kind === 'edit' && file) fail('Edits apply to text. Send the file as a new message.');
    await requireEncryptedRoom(client, current);
    const content = { msgtype: 'm.text', body };
    if (file) {
      if (file.size < 1 || file.size > attachmentLimit) fail('Choose a file within the pilot limit.');
      const { data, info } = await attachment.encryptAttachment(await file.arrayBuffer());
      const media = await client.uploadContent(new Blob([data], { type: 'application/octet-stream' }), { includeFilename: false });
      const filename = file.name.slice(0, 200);
      Object.assign(content, { msgtype: 'm.file', body: body || filename, filename, file: { ...info, url: media.content_uri }, info: { size: file.size } });
    }
    if (selectedContext?.kind === 'reply') content['m.relates_to'] = { 'm.in_reply_to': { event_id: selectedContext.id } };
    if (selectedContext?.kind === 'edit') {
      content['m.new_content'] = { ...content };
      content['m.relates_to'] = { rel_type: 'm.replace', event_id: selectedContext.id };
      content.body = '* ' + body;
    }
    await send(client, current, content);
    if (getClient() === client && roomId === current.roomId && context === selectedContext && field(form, 'body').value.trim() === body) {
      resetContext(true);
      if (!selectedContext && preferences().drafts) await local.save(client, current.roomId, '').catch(draftError);
      else restoreDraft(client, current.roomId);
    }
    status('Service accepted the encrypted event.');
  });

  byId('search').addEventListener('input', scheduleTimeline);
  click('cancel-compose', () => {
    resetContext(true);
    const client = getClient();
    if (client && roomId) restoreDraft(client, roomId);
  });
  click('earlier', async () => {
    const [client, current] = existingRoom();
    await client.scrollback(current, 30);
    scheduleTimeline();
  });

  return {
    draftPreference(client) {
      if (preferences().drafts) {
        if (roomId && !context && draftInput.value) return local.save(client, roomId, draftInput.value);
        return Promise.resolve();
      }
      return local.clear(client, true);
    },
    clearLocal: client => local.clear(client),
    directRecipients() {
      const client = getClient();
      return (client?.getRooms() ?? []).filter(current => directRecipient(client, current))
        .map(current => ({ id: current.roomId, name: current.name }));
    },
    async sendProtectedPackage(id, packageText, key) {
      const client = getClient();
      const current = client?.getRoom(id);
      const recipient = current && directRecipient(client, current);
      if (!recipient) fail('Choose a joined direct conversation.');
      await requireEncryptedRoom(client, current, recipient);
      const file = new Blob([packageText], { type: 'application/octet-stream' });
      if (file.size > attachmentLimit) fail('This encrypted package exceeds the Matrix attachment limit. Use a Secure Link.');
      const { data, info } = await attachment.encryptAttachment(await file.arrayBuffer());
      const media = await client.uploadContent(new Blob([data], { type: 'application/octet-stream' }), { includeFilename: false });
      await send(client, current, {
        msgtype: 'm.file', body: 'Protected AESX package', filename: 'protected.aesx',
        file: { ...info, url: media.content_uri }, info: { size: file.size },
        [protectedPackage]: { version: 1, recipient, key },
      });
      status('Service accepted the encrypted package and its unlock key.');
    },
    attach(client) {
      const refresh = () => {
        if (getClient() !== client) return;
        renderRooms();
        updateRoom();
      };
      client.on('sync', refresh);
      client.on(RoomEvent.MyMembership, refresh);
      client.on(RoomEvent.Name, refresh);
      client.on(RoomEvent.Receipt, scheduleTimeline);
      client.on(RoomEvent.LocalEchoUpdated, scheduleTimeline);
      client.on(RoomEvent.Timeline, (event, changed, start, removed, data) => {
        if (getClient() !== client) return;
        if (event.getType() === membership || event.getType() === retentionType) updateRoom();
        if (changed?.roomId === roomId) scheduleTimeline();
        if (event.getWireType() !== encrypted || eventWatches.has(event)) return;
        eventWatches.add(event);
        const onDecrypted = () => {
          if (getClient() !== client) return;
          if (changed?.roomId === roomId) scheduleTimeline();
          if (data?.liveEvent && !start && !removed && event.getSender() !== own(client) &&
              event.getType() === message && !event.isDecryptionFailure() && event.getContent().msgtype !== reactionType) {
            const attachment = Boolean(event.getContent().file);
            notice(attachment ? 'attachment' : 'message', attachment ? 'An encrypted attachment arrived.' : 'An encrypted message arrived.', event.getId());
          }
        };
        event.on('Event.decrypted', onDecrypted);
        if (event.getType() === message) onDecrypted();
      });
    },
    trustChanged() {
      priorMembers = undefined;
      updateRoom();
    },
    clear() {
      roomId = undefined;
      priorMembers = undefined;
      priorRooms = undefined;
      priorRoomActions = undefined;
      retentionState = undefined;
      hiddenEvents.clear();
      inspected.clear();
      retryDrafts.clear();
      roomDeviceSets.clear();
      resetContext(true);
      byId('rooms').replaceChildren();
      byId('timeline').replaceChildren();
      byId('members').replaceChildren();
      byId('conversation').hidden = true;
      byId('search').value = '';
    },
  };
}
