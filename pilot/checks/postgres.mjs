import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { loadPolicy } from '../policy.mjs';
import { openPostgresStore } from '../store.mjs';

const url = process.env.PILOT_TEST_DATABASE_URL;
if (!url) throw new Error('Set PILOT_TEST_DATABASE_URL to a disposable PostgreSQL database.');
const policy = { ...loadPolicy({}), quotaBytes: 24 };
const owner = '@postgres-check:hexfield.local';
const other = '@postgres-other:hexfield.local';
const bytes = Buffer.from('ciphertext');

test('PostgreSQL serializes revisions, redemptions, deletion and quota across independent pools', async () => {
  const first = await openPostgresStore(url, policy);
  const second = await openPostgresStore(url, policy);
  try {
    const row = await first.write(owner, { kind: 'package', payload: bytes });
    assert.deepEqual(await second.read(owner, row.id), bytes);
    await assert.rejects(second.read(other, row.id), { status: 404 });
    const revised = await Promise.allSettled([first, second].map(store =>
      store.write(owner, { id: row.id, expected: 1, kind: 'package', payload: bytes })));
    assert.equal(revised.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(revised.find(result => result.status === 'rejected').reason.status, 409);
    await assert.rejects(second.createLink(owner, bytes, 1, null), { status: 413 });
    const share = await first.createLink(other, bytes, 1, 1);
    const redeemed = await Promise.allSettled([first.redeem(share.token), second.redeem(share.token)]);
    assert.deepEqual(redeemed.find(result => result.status === 'fulfilled').value, bytes);
    assert.equal(redeemed.find(result => result.status === 'rejected').reason.status, 404);
    assert.equal((await first.history(other, share.id)).length, 1);
    assert.equal((await second.links(other))[0].maxRequests, 1);
    await second.clear(owner);
    await assert.rejects(first.read(owner, row.id), { status: 404 });
    const retired = '@retire-' + randomUUID() + ':hexfield.local';
    const reservation = await first.reserveMedia(retired, 8);
    const results = await Promise.allSettled([
      first.write(retired, { kind: 'package', payload: bytes }), second.retire(retired),
    ]);
    assert.equal(results[1].status, 'fulfilled');
    if (results[0].status === 'rejected') assert.equal(results[0].reason.status, 403);
    await first.releaseRejectedMedia(reservation);
    assert.equal(await first.usage(retired), 0);
    await assert.rejects(second.reserveMedia(retired, 1), { status: 403 });
  } finally {
    await Promise.all([first.clear(owner), second.clear(other)]);
    await Promise.all([first.close(), second.close()]);
  }
});
