import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadPolicy } from '../policy.mjs';
import { openStore } from '../store.mjs';

const policy = { ...loadPolicy({}), quotaBytes: 24 };
const owner = '@sqlite-check:hexfield.local';
const other = '@sqlite-other:hexfield.local';
const bytes = Buffer.from('ciphertext');

test('SQLite serializes revisions, redemptions, deletion and quota across connections', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'hexfield-sqlite-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const path = join(folder, 'hexfield.sqlite');
  const first = openStore(path, policy);
  const second = openStore(path, policy);
  try {
    const token = await first.startSession('123', 'alice');
    assert.equal((await second.session(token)).login, 'alice');
    const row = await first.write(owner, { kind: 'package', payload: bytes });
    assert.deepEqual(Buffer.from(await second.read(owner, row.id)), bytes);
    await assert.rejects(second.read(other, row.id), { status: 404 });
    const revised = await Promise.allSettled([first, second].map(store =>
      store.write(owner, { id: row.id, expected: 1, kind: 'package', payload: bytes })));
    assert.equal(revised.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(revised.find(result => result.status === 'rejected').reason.status, 409);
    await assert.rejects(second.createLink(owner, bytes, 1, null), { status: 413 });
    const share = await first.createLink(other, bytes, 1, 1);
    const redeemed = await Promise.allSettled([first.redeem(share.token), second.redeem(share.token)]);
    assert.deepEqual(Buffer.from(redeemed.find(result => result.status === 'fulfilled').value), bytes);
    assert.equal(redeemed.find(result => result.status === 'rejected').reason.status, 404);
    assert.equal((await first.history(other, share.id)).length, 1);
    assert.equal((await second.links(other))[0].maxRequests, 1);
    await second.clear(owner);
    await assert.rejects(first.read(owner, row.id), { status: 404 });
    const retired = '@retire-' + randomUUID() + ':hexfield.local';
    const results = await Promise.allSettled([
      first.write(retired, { kind: 'package', payload: bytes }), second.retire(retired),
    ]);
    assert.equal(results[1].status, 'fulfilled');
    if (results[0].status === 'rejected') assert.equal(results[0].reason.status, 403);
    assert.equal(await first.usage(retired), 0);
    await assert.rejects(second.createLink(retired, bytes, 1, null), { status: 403 });
  } finally {
    await Promise.all([first.clear(owner), second.clear(other)]);
    await Promise.all([first.close(), second.close()]);
  }
  assert.deepEqual(await readdir(folder), ['hexfield.sqlite']);
});
