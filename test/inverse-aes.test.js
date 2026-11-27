import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv, randomBytes } from 'node:crypto';
import { decryptBlock, encryptBlock, parseBlock, serialize } from '../src/aes.js';

test('inverse AES restores an independent known answer and reverses the reference stages', () => {
  const input = parseBlock('00112233445566778899AABBCCDDEEFF');
  const key = parseBlock('000102030405060708090A0B0C0D0E0F');
  const cipher = parseBlock('69C4E0D86A7B0430D8CDB78070B4C55A');
  const forward = encryptBlock(input, key);
  const reverse = decryptBlock(cipher, key);
  assert.equal(reverse.steps.length, 40);
  assert.equal(serialize(reverse.plaintext), serialize(input));
  for (const { round, operation, state } of reverse.steps) {
    const stages = forward.rounds[round].stages;
    const expected = operation === 'AddRoundKey'
      ? stages.mixColumns ?? stages.shiftRows ?? input
      : operation === 'InvMixColumns' ? stages.shiftRows
        : operation === 'InvShiftRows' ? stages.subBytes : forward.rounds[round - 1].state;
    assert.deepEqual(state, expected);
  }
});

test('inverse AES agrees with OpenSSL for 100 random ciphertext blocks', () => {
  for (let i = 0; i < 100; i++) {
    const key = randomBytes(16);
    const block = randomBytes(16);
    const reference = createDecipheriv('aes-128-ecb', key, null).setAutoPadding(false);
    assert.deepEqual(Buffer.from(decryptBlock(block, key).plaintext), Buffer.concat([reference.update(block), reference.final()]));
  }
});
