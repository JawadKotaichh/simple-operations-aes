import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from 'node:crypto';
import { buildPackage, encodeBoundedText, generateAccessKey, inspectPackage, inspectPackagePrefix, MAX_FILE_BYTES, MAX_HEADER_PREFIX_BYTES, MAX_PACKAGE_BYTES, openPackage, validateAccessSecret } from '../src/aesx-draft.js';

test('unlock input validation rejects malformed keys and bounded passwords', () => {
  assert.doesNotThrow(() => validateAccessSecret('key', 'a1'.repeat(16)));
  assert.throws(() => validateAccessSecret('key', 'z'.repeat(32)), /hexadecimal/);
  assert.throws(() => validateAccessSecret('key', '00'), /hexadecimal/);
  assert.doesNotThrow(() => validateAccessSecret('password', 'x'.repeat(1024)));
  assert.throws(() => validateAccessSecret('password', ''), /password/);
  assert.throws(() => validateAccessSecret('password', 'x'.repeat(1025)), /password/);
  assert.throws(() => validateAccessSecret('unsupported', 'test'), /Unsupported/);
});

test('package construction rejects unsupported access and invalid secrets before reading entries', async () => {
  const unreadEntry = { get name() { throw new Error('entry should not be read'); } };
  await assert.rejects(buildPackage([unreadEntry], { mode: 'invalid', secret: 'x' }), /Unsupported unlock/);
  await assert.rejects(buildPackage([unreadEntry], { mode: 'key', secret: 'bad' }), /hexadecimal/);
  await assert.rejects(buildPackage([unreadEntry], { mode: 'password', secret: '' }), /password/);
});

test('text encoding applies the limit to UTF-8 bytes without an oversized allocation', () => {
  for (const sample of ['', 'ASCII', 'é🙂', '\ud800', 'a\ud800b']) {
    const expected = new TextEncoder().encode(sample);
    assert.deepEqual(encodeBoundedText(sample, expected.length), expected);
    if (expected.length) assert.throws(() => encodeBoundedText(sample, expected.length - 1), /size limit/);
  }
  assert.throws(() => encodeBoundedText('a', -1), /Invalid/);
});

test('AESX rejects content and envelopes above preview limits', async () => {
  const access = { mode: 'key', secret: '00'.repeat(16) };
  const tooLarge = new Uint8Array(MAX_FILE_BYTES + 1);
  await assert.rejects(buildPackage([{ name: 'large.bin', type: 'file', bytes: tooLarge }], access), /25 MiB total/);
  await assert.rejects(buildPackage([
    { name: 'a.bin', type: 'file', bytes: tooLarge.subarray(0, MAX_FILE_BYTES) },
    { name: 'b.bin', type: 'file', bytes: tooLarge.subarray(MAX_FILE_BYTES) },
  ], access), /25 MiB total/);
  const oversizedEnvelope = 'A'.repeat(MAX_PACKAGE_BYTES + 1);
  assert.throws(() => inspectPackage(oversizedEnvelope), /size limit/);
  await assert.rejects(openPackage(oversizedEnvelope, access.secret), /size limit/);
});

const accessKey = 'DA6B0156D6D338F90ADAA390F77DCF44';
const accessPassword = 'draft interoperability example';
const entries = [
  { name: 'message.txt', type: 'text', bytes: new TextEncoder().encode('Καλημέρα 🌍') },
  { name: 'data.bin', type: 'file', bytes: Uint8Array.from([0, 255, 17, 1]) },
  { name: 'empty.txt', type: 'file', bytes: new Uint8Array() },
];
const decode = value => Buffer.from(value, 'base64url');
const encode = value => Buffer.from(value).toString('base64url');
const wrapIV = Buffer.alloc(8, 0xa6);

test('repeated key-mode packages use distinct wrapped content keys and nonces', async () => {
  const wrappedKeys = new Set();
  const nonces = new Set();
  for (let index = 0; index < 16; index++) {
    const packageText = await buildPackage([entries[0]], { mode: 'key', secret: accessKey });
    const parts = packageText.split('.');
    assert.equal(parts.length, 5);
    assert.equal(decode(parts[2]).length, 12);
    wrappedKeys.add(parts[1]);
    nonces.add(parts[2]);
    assert.deepEqual(await openPackage(packageText, accessKey), [entries[0]]);
  }
  assert.equal(wrappedKeys.size, 16);
  assert.equal(nonces.size, 16);
});

test('password-mode packages use independent salts and authenticate independently', async () => {
  const first = await buildPackage([entries[0]], { mode: 'password', secret: accessPassword });
  const second = await buildPackage([entries[0]], { mode: 'password', secret: accessPassword });
  const firstParts = first.split('.');
  const secondParts = second.split('.');
  const firstHeader = JSON.parse(decode(firstParts[0]));
  const secondHeader = JSON.parse(decode(secondParts[0]));
  assert.equal(decode(firstHeader.p2s).length, 16);
  assert.notEqual(firstHeader.p2s, secondHeader.p2s);
  assert.notEqual(firstParts[2], secondParts[2]);
  assert.deepEqual(await openPackage(first, accessPassword), [entries[0]]);
  assert.deepEqual(await openPackage(second, accessPassword), [entries[0]]);
});

test('bounded public header inspection rejects malformed prefixes and reports only unverified algorithms', async () => {
  for (const [mode, secret, access] of [['key', accessKey, 'key'], ['password', accessPassword, 'password']]) {
    const packageText = await buildPackage([entries[0]], { mode, secret });
    assert.deepEqual(inspectPackagePrefix(packageText.slice(0, MAX_HEADER_PREFIX_BYTES)),
      { version: 1, encryption: 'A128GCM', access });
  }
  assert.throws(() => inspectPackagePrefix('A'.repeat(MAX_HEADER_PREFIX_BYTES + 1)), /Invalid/);
  assert.throws(() => inspectPackagePrefix('not-a-header'), /Invalid/);
  const duplicate = Buffer.from('{"typ":"AESX","v":1,"enc":"A128GCM","alg":"A128KW","alg":"A128KW"}').toString('base64url') + '.';
  assert.throws(() => inspectPackagePrefix(duplicate), /duplicate/);
});

function opensslKey(header, secret) {
  if (header.alg === 'A128KW') return Buffer.from(secret, 'hex');
  const salt = Buffer.concat([Buffer.from(header.alg + '\0'), decode(header.p2s)]);
  return pbkdf2Sync(secret, salt, header.p2c, 16, 'sha256');
}

function opensslSeal(access, authenticatedPlaintext, formatHeader = JSON.stringify) {
  const header = { typ: 'AESX', v: 1, enc: 'A128GCM', alg: 'A128KW' };
  if (access.mode === 'password') {
    header.alg = 'PBES2-HS256+A128KW';
    header.p2s = encode(randomBytes(16));
    header.p2c = 600_000;
  }
  const protectedHeader = encode(formatHeader(header));
  const nonce = randomBytes(12);
  const contentKey = randomBytes(16);
  const wrap = createCipheriv('id-aes128-wrap', opensslKey(header, access.secret), wrapIV);
  const wrapped = Buffer.concat([wrap.update(contentKey), wrap.final()]);
  const encryption = createCipheriv('aes-128-gcm', contentKey, nonce);
  encryption.setAAD(Buffer.from(protectedHeader, 'ascii'));
  const ciphertext = Buffer.concat([encryption.update(authenticatedPlaintext), encryption.final()]);
  return [protectedHeader, encode(wrapped), encode(nonce), encode(ciphertext), encode(encryption.getAuthTag())].join('.');
}

test('AESX authenticates alternate header formatting as received', async () => {
  for (const access of [{ mode: 'key', secret: accessKey }, { mode: 'password', secret: accessPassword }]) {
    const packageText = opensslSeal(access, payload, header => {
      if (access.mode === 'password') header.p2c = 650_000;
      return '\r\n' + JSON.stringify(Object.fromEntries(Object.entries(header).reverse()), null, '\t') + ' ';
    });
    assert.equal(inspectPackage(packageText), access.mode);
    assert.deepEqual(await openPackage(packageText, access.secret), entries);
    const parts = packageText.split('.');
    parts[0] = encode(JSON.stringify(JSON.parse(decode(parts[0]))));
    await assert.rejects(openPackage(parts.join('.'), access.secret), /Could not authenticate/);
  }
});

test('AESX rejects ambiguous headers and excessive password work before deriving', async () => {
  const good = '{"typ":"AESX","v":1,"enc":"A128GCM","alg":"A128KW"}';
  const password = JSON.stringify({
    typ: 'AESX', v: 1, enc: 'A128GCM', alg: 'PBES2-HS256+A128KW',
    p2s: encode(Buffer.alloc(16)), p2c: 600_000,
  });
  const suffix = '.' + ['A'.repeat(32), 'A'.repeat(16), '', 'A'.repeat(22)].join('.');
  for (const source of [
    good.replace('"v":1', '"v":1,"\\u0076":1'),
    good.replace('"v":1', '"v":1,"__proto__":1'),
    good.replace('"v":1', '"v":[1]'),
    good.replace('A128KW', 'dir'), good.replace('A128GCM', 'A256GCM'),
    good.replace('"v":1', '"v":2'), good.replace(/}$/, ',}'),
    good + '{}', '\ufeff' + good, '\u00a0' + good,
    password.replace('600000', '599999'), password.replace('600000', '1000001'),
    password.replace('600000', '600000.5'), password.replace('600000', '1e309'),
    password.replace('600000', '"600000"'),
    password.replace(encode(Buffer.alloc(16)), encode(Buffer.alloc(15))),
  ]) {
    const input = encode(source) + suffix;
    assert.throws(() => inspectPackage(input), /Unsupported AESX header/);
    await assert.rejects(openPackage(input, accessPassword), /Unsupported AESX header/);
  }
  assert.equal(inspectPackage(encode(password.replace('600000', '1000000')) + suffix), 'password');
  assert.throws(() => inspectPackage(encode(good) + '=' + suffix), /Invalid base64url/);
  assert.throws(() => inspectPackage(encode(Buffer.from([0xff])) + suffix), /UTF-8/);
});

function opensslOpen(serialized, secret) {
  const [protectedHeader, wrapped, nonce, ciphertext, tag] = serialized.split('.');
  const header = JSON.parse(decode(protectedHeader));
  const unwrap = createDecipheriv('id-aes128-wrap', opensslKey(header, secret), wrapIV);
  const contentKey = Buffer.concat([unwrap.update(decode(wrapped)), unwrap.final()]);
  const decipher = createDecipheriv('aes-128-gcm', contentKey, decode(nonce));
  decipher.setAAD(Buffer.from(protectedHeader, 'ascii'));
  decipher.setAuthTag(decode(tag));
  return Buffer.concat([decipher.update(decode(ciphertext)), decipher.final()]);
}

const manifest = Buffer.from(JSON.stringify({ v: 1, entries: entries.map(({ name, type, bytes }) =>
  ({ name, type, length: bytes.length })) }));
const size = Buffer.alloc(4);
size.writeUInt32BE(manifest.length);
const payload = Buffer.concat([size, manifest, ...entries.map(entry => entry.bytes)]);

for (const access of [{ mode: 'key', secret: accessKey }, { mode: 'password', secret: accessPassword }]) {
  test('AESX draft interoperates with OpenSSL for ' + access.mode, async () => {
    const serialized = await buildPackage(entries, access);
    assert.equal(inspectPackage(serialized), access.mode);
    assert.deepEqual(opensslOpen(serialized, access.secret), payload);
    assert.deepEqual(await openPackage(opensslSeal(access, payload), access.secret), entries);
    assert.equal(serialized.includes(access.secret), false);
    await assert.rejects(openPackage(serialized, '0'.repeat(32)), /Could not authenticate/);
  });
}
test('generated access keys interoperate with OpenSSL in both directions', async () => {
  const secret = generateAccessKey();
  assert.match(secret, /^[0-9A-F]{32}$/);
  const serialized = await buildPackage(entries, { mode: 'generated', secret });
  assert.equal(inspectPackage(serialized), 'key');
  assert.deepEqual(opensslOpen(serialized, secret), payload);
  assert.deepEqual(await openPackage(opensslSeal({ mode: 'key', secret }, payload), secret), entries);
  assert.equal(serialized.includes(secret), false);
});

test('AESX interoperates when the browser has only legacy base64 APIs', async () => {
  const surfaces = [
    [Uint8Array, 'fromBase64'],
    [Uint8Array.prototype, 'toBase64'],
    [Uint8Array.prototype, 'setFromBase64'],
  ].map(([target, name]) => ({ target, name, descriptor: Object.getOwnPropertyDescriptor(target, name) }));
  try {
    for (const { target, name, descriptor } of surfaces) {
      if (descriptor) Object.defineProperty(target, name, { ...descriptor, value: undefined });
    }
    const access = { mode: 'key', secret: accessKey };
    const packageText = await buildPackage(entries, access);
    assert.deepEqual(opensslOpen(packageText, accessKey), payload);
    assert.deepEqual(await openPackage(opensslSeal(access, payload), accessKey), entries);
  } finally {
    for (const { target, name, descriptor } of surfaces) {
      if (descriptor) Object.defineProperty(target, name, descriptor);
    }
  }
});

test('AESX draft rejects tampering, malformed metadata and unsafe entries', async () => {
  const access = { mode: 'key', secret: accessKey };
  const serialized = await buildPackage(entries, access);
  for (const position of [1, 2, 3, 4]) {
    const fields = serialized.split('.');
    fields[position] = (fields[position][0] === 'A' ? 'B' : 'A') + fields[position].slice(1);
    await assert.rejects(openPackage(fields.join('.'), accessKey), /Could not authenticate/);
  }
  const malformed = serialized.split('.');
  malformed[0] = encode('{"typ":"AESX","v":1,"v":1,"enc":"A128GCM","alg":"A128KW"}');
  assert.throws(() => inspectPackage(malformed.join('.')), /Unsupported AESX header/);
  await assert.rejects(buildPackage([{ ...entries[0], name: '../private.txt' }], access), /Invalid entry name/);
  await assert.rejects(buildPackage([entries[0], { ...entries[0], name: 'MESSAGE.TXT' }], access), /unique/);
  await assert.rejects(buildPackage([{ ...entries[0], name: 'é.txt' }, { ...entries[0], name: 'e\u0301.txt' }], access), /unique/);
  const duplicateManifest = Buffer.from(JSON.stringify({ v: 1, entries: [
    { name: 'same.txt', type: 'file', length: 0 }, { name: 'SAME.TXT', type: 'file', length: 0 },
  ] }));
  const duplicateLength = Buffer.alloc(4);
  duplicateLength.writeUInt32BE(duplicateManifest.length);
  await assert.rejects(openPackage(opensslSeal(access, Buffer.concat([duplicateLength, duplicateManifest])), accessKey), /Duplicate package entry/);
  const invalidManifest = Buffer.from(payload);
  invalidManifest.writeUInt32BE(0xFFFFFFFF, 0);
  await assert.rejects(openPackage(opensslSeal(access, invalidManifest), accessKey), /Invalid manifest length/);
});

test('AESX enforces authenticated manifest count and content boundaries', async () => {
  const access = { mode: 'key', secret: accessKey };
  const emptyEntries = Array.from({ length: 64 }, (_, index) => ({
    name: `entry-${index}.bin`, type: 'file', bytes: new Uint8Array(),
  }));
  assert.deepEqual(await openPackage(await buildPackage(emptyEntries, access), accessKey), emptyEntries);
  await assert.rejects(buildPackage([], access), /1 and 64/);
  await assert.rejects(buildPackage([...emptyEntries, { ...emptyEntries[0], name: 'extra.bin' }], access), /1 and 64/);
  const sealManifest = (manifest, content = Buffer.alloc(0)) => {
    const json = Buffer.isBuffer(manifest) ? manifest : Buffer.from(JSON.stringify(manifest));
    const length = Buffer.alloc(4);
    length.writeUInt32BE(json.length);
    return opensslSeal(access, Buffer.concat([length, json, content]));
  };
  const metadata = emptyEntries.map(({ name, type }) => ({ name, type, length: 0 }));
  await assert.rejects(openPackage(sealManifest({ v: 1, entries: [] }), accessKey), /Invalid manifest/);
  await assert.rejects(openPackage(sealManifest({ v: 1, entries: [...metadata, { name: 'extra.bin', type: 'file', length: 0 }] }), accessKey), /Invalid manifest/);
  await assert.rejects(openPackage(sealManifest({ v: 1, entries: [{ name: 'x', type: 'file', length: 2 }] }, Buffer.from([1])), accessKey), /Invalid package entry/);
  await assert.rejects(openPackage(sealManifest({ v: 1, entries: [{ name: 'x', type: 'file', length: 0 }] }, Buffer.from([1])), accessKey), /Manifest does not match content/);
  await assert.rejects(openPackage(sealManifest(Buffer.from([0xff])), accessKey));
  for (const malformedPayload of [Buffer.alloc(0), Buffer.alloc(3), Buffer.from([0, 0, 0, 1, 0x7b])]) {
    await assert.rejects(openPackage(opensslSeal(access, malformedPayload), accessKey));
  }
});

test('AESX keeps MIME hints in authenticated content and accepts legacy entries without hints', async () => {
  const access = { mode: 'key', secret: accessKey };
  const bytes = Uint8Array.of(0, 255);
  const entry = { name: 'example.bin', type: 'file', bytes };
  const serialized = await buildPackage([{ ...entry, mime: 'Application/Octet-Stream; charset=binary' }], access);
  assert.equal(serialized.includes('application/octet-stream'), false);
  const payload = opensslOpen(serialized, accessKey);
  const manifestEnd = 4 + payload.readUInt32BE(0);
  assert.deepEqual(JSON.parse(payload.subarray(4, manifestEnd)), {
    v: 1, entries: [{ name: entry.name, type: entry.type, length: 2, mime: 'application/octet-stream' }],
  });
  assert.deepEqual(await openPackage(opensslSeal(access, payload), accessKey), [{ ...entry, mime: 'application/octet-stream' }]);
  assert.deepEqual(await openPackage(await buildPackage([entry], access), accessKey), [entry]);
  assert.deepEqual(await openPackage(await buildPackage([{ ...entry, mime: '<img>' }], access), accessKey), [entry]);
});

test('AESX rejects unsafe filenames in both construction and authenticated manifests', async () => {
  const access = { mode: 'key', secret: accessKey };
  const unsafeNames = ['', '../file', 'dir/file', 'dir\\file', 'NUL.txt', 'COM1', 'trail.', 'trail ', 'a\u0000b', 'x'.repeat(181)];
  for (const name of unsafeNames) {
    await assert.rejects(buildPackage([{ name, type: 'file', bytes: new Uint8Array() }], access), /Invalid entry/);
    const manifest = Buffer.from(JSON.stringify({ v: 1, entries: [{ name, type: 'file', length: 0 }] }));
    const length = Buffer.alloc(4);
    length.writeUInt32BE(manifest.length);
    await assert.rejects(openPackage(opensslSeal(access, Buffer.concat([length, manifest])), accessKey), /Invalid package entry/);
  }
});
test('Blob entries are validated before reads and cancellation stops at the file boundary', async () => {
  const access = { mode: 'key', secret: '00112233445566778899AABBCCDDEEFF' };
  const controller = new AbortController();
  const first = new Blob([new Uint8Array([1, 2, 3])]);
  const later = new Blob([new Uint8Array([4])]);
  let reads = 0;
  later.arrayBuffer = async () => { reads += 1; return new Uint8Array([4]).buffer; };
  const entries = [{ name: 'first.bin', type: 'file', bytes: first }, { name: 'later.bin', type: 'file', bytes: later }];
  await assert.rejects(buildPackage(entries, access, {
    signal: controller.signal, onProgress: () => controller.abort(),
  }), { name: 'AbortError' });
  assert.equal(reads, 0);
  const restored = await openPackage(await buildPackage(entries, access), access.secret);
  assert.deepEqual(restored.map(item => [...item.bytes]), [[1, 2, 3], [4]]);
  assert.equal(reads, 1);
});
