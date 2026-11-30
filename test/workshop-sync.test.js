import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORKSHOP_CHANNEL, setupWorkshopBridge } from '../src/workshop-sync.js';

const connectedOrigin = 'https://connected.example.test';
const workshopOrigin = 'https://workshop.example.test';

test('Workshop bridge binds origin, source, UUID and category before applying guarded snapshots', () => {
  const previous = Object.fromEntries(['window', 'document', 'localStorage', 'location'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const control = new EventTarget();
  const window = new EventTarget();
  const stored = new Map([['appearance', 'dark']]);
  const replies = [], applied = [], connected = [];
  const pilot = { closed: false, postMessage: (data, target) => replies.push({ data, target }) };
  window.open = () => pilot;
  window.addEventListener('hexfield:connection', event => connected.push(event.detail));
  Object.assign(globalThis, { window, document: { getElementById: () => ({ textContent: '' }), querySelectorAll: () => [] }, location: { origin: workshopOrigin }, localStorage: {
    getItem: key => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key),
  } });
  try {
    setupWorkshopBridge(control, { preferences: { key: 'appearance', apply: value => applied.push(value) } }, { connectedOrigin, workshopOrigin });
    control.dispatchEvent(new Event('click'));
    const nonce = '01234567-89ab-4cde-8f01-23456789abcd';
    const send = (data = {}, overrides = {}) => {
      const event = new Event('message');
      Object.assign(event, { source: pilot, origin: connectedOrigin, data: { channel: WORKSHOP_CHANNEL, kind: 'preferences', nonce, action: 'read', ...data }, ...overrides });
      window.dispatchEvent(event);
    };
    send({}, { source: {} });
    send({}, { origin: 'https://untrusted.invalid' });
    send({ nonce: 'not-a-uuid' });
    send({ kind: 'constructor' });
    assert.equal(replies.length, 0);
    send();
    assert.deepEqual(replies.pop(), { data: { channel: WORKSHOP_CHANNEL, nonce, value: 'dark' }, target: connectedOrigin });
    send({ action: 'write', expected: '"light"', value: 'light' });
    assert.equal(replies.pop().data.conflict, true);
    assert.equal(stored.get('appearance'), 'dark');
    send({ action: 'write', expected: '"dark"', value: 'malformed' });
    assert.equal(replies.pop().data.error, true);
    assert.equal(stored.get('appearance'), 'dark');
    send({ action: 'write', expected: '"dark"', value: 'light' });
    assert.equal(stored.get('appearance'), 'light');
    assert.deepEqual(applied, ['light']);
    assert.equal(connected.at(-1), true);
    pilot.closed = true;
    window.dispatchEvent(new Event('focus'));
    assert.equal(connected.at(-1), false);
  } finally {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
