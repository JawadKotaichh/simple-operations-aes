import { createAes128 } from './aes.js';

const BLOCK = 16;
const NONCE_LENGTH = 12;
const CHUNK = 256 * 1024;
const MAX_GCM_BYTES = (2 ** 32 - 2) * BLOCK;
const pause = () => new Promise(resolve => setTimeout(resolve, 0));

/** @param {Uint8Array} bytes @param {number} length @param {string} name */
function expectBytes(bytes, length, name) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== length) throw new Error('Invalid ' + name + '.');
}

// RFC 3394 with two 64-bit blocks (a 128-bit content key).
/** @param {Uint8Array} contentKey @param {Uint8Array} unlockKey */
export function wrapKey(contentKey, unlockKey) {
  expectBytes(contentKey, 16, 'content key');
  const aes = createAes128(unlockKey);
  const wrapped = new Uint8Array(24);
  wrapped.fill(0xa6, 0, 8);
  wrapped.set(contentKey, 8);
  const block = new Uint8Array(BLOCK);
  try {
    for (let step = 1; step <= 12; step++) {
      const offset = step % 2 ? 8 : 16;
      block.set(wrapped.subarray(0, 8));
      block.set(wrapped.subarray(offset, offset + 8), 8);
      aes.encryptInPlace(block);
      block[7] ^= step;
      wrapped.set(block.subarray(0, 8));
      wrapped.set(block.subarray(8), offset);
    }
    return wrapped;
  } finally {
    block.fill(0);
    aes.clear();
  }
}

/** @param {Uint8Array} wrapped @param {Uint8Array} unlockKey */
export function unwrapKey(wrapped, unlockKey) {
  expectBytes(wrapped, 24, 'wrapped key');
  const aes = createAes128(unlockKey);
  const work = Uint8Array.from(wrapped);
  const block = new Uint8Array(BLOCK);
  try {
    for (let step = 12; step >= 1; step--) {
      const offset = step % 2 ? 8 : 16;
      block.set(work.subarray(0, 8));
      block.set(work.subarray(offset, offset + 8), 8);
      block[7] ^= step;
      aes.decryptInPlace(block);
      work.set(block.subarray(0, 8));
      work.set(block.subarray(8), offset);
    }
    let difference = 0;
    for (let i = 0; i < 8; i++) difference |= work[i] ^ 0xa6;
    if (difference) throw new Error('Key unwrap failed.');
    return work.slice(8);
  } finally {
    work.fill(0);
    block.fill(0);
    aes.clear();
  }
}

// GHASH uses the bit order and reduction polynomial from SP 800-38D §6.3.
/** @param {Uint32Array} hash @param {Uint32Array} h */
function multiply(hash, h) {
  let v0 = h[0], v1 = h[1], v2 = h[2], v3 = h[3];
  let z0 = 0, z1 = 0, z2 = 0, z3 = 0;
  for (let word = 0; word < 4; word++) {
    let bits = hash[word];
    for (let bit = 0; bit < 32; bit++) {
      const mask = bits >> 31;
      bits <<= 1;
      z0 ^= v0 & mask;
      z1 ^= v1 & mask;
      z2 ^= v2 & mask;
      z3 ^= v3 & mask;
      const reduction = (v3 & 1) * 0xe1000000;
      v3 = (v3 >>> 1) | (v2 << 31);
      v2 = (v2 >>> 1) | (v1 << 31);
      v1 = (v1 >>> 1) | (v0 << 31);
      v0 = (v0 >>> 1) ^ reduction;
    }
  }
  hash[0] = z0;
  hash[1] = z1;
  hash[2] = z2;
  hash[3] = z3;
}

/** @param {Uint32Array} hash @param {Uint32Array} h @param {Uint8Array} bytes @param {AbortSignal} [signal] */
async function hashBlocks(hash, h, bytes, signal) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let i = 0;
  for (; i + BLOCK <= bytes.length; i += BLOCK) {
    if (i && i % CHUNK === 0) {
      await pause();
      signal?.throwIfAborted();
    }
    for (let word = 0; word < 4; word++) hash[word] ^= view.getUint32(i + 4 * word);
    multiply(hash, h);
  }
  if (i < bytes.length) {
    for (let tail = 0; i + tail < bytes.length; tail++) {
      hash[tail >>> 2] ^= bytes[i + tail] << (24 - (tail & 3) * 8);
    }
    multiply(hash, h);
  }
}

/**
 * @param {ReturnType<typeof createAes128>} aes @param {Uint8Array} counter
 * @param {Uint8Array} ciphertext @param {Uint8Array} aad @param {AbortSignal} [signal]
 */
async function authenticationTag(aes, counter, ciphertext, aad, signal) {
  const subkey = new Uint8Array(BLOCK);
  aes.encryptInPlace(subkey);
  const subkeyView = new DataView(subkey.buffer);
  const h = Uint32Array.from({ length: 4 }, (_, i) => subkeyView.getUint32(i * 4));
  const hash = new Uint32Array(4);
  try {
    await hashBlocks(hash, h, aad, signal);
    await hashBlocks(hash, h, ciphertext, signal);
    hash[0] ^= Math.floor(aad.length / 2 ** 29);
    hash[1] ^= aad.length * 8;
    hash[2] ^= Math.floor(ciphertext.length / 2 ** 29);
    hash[3] ^= ciphertext.length * 8;
    multiply(hash, h);
    const tag = counter.slice();
    aes.encryptInPlace(tag);
    const view = new DataView(tag.buffer);
    for (let i = 0; i < 4; i++) view.setUint32(i * 4, view.getUint32(i * 4) ^ hash[i]);
    return tag;
  } finally {
    subkey.fill(0);
    h.fill(0);
    hash.fill(0);
  }
}

/**
 * @param {ReturnType<typeof createAes128>} aes @param {Uint8Array} initial
 * @param {Uint8Array} input @param {Uint8Array} output @param {AbortSignal} [signal]
 */
async function counterMode(aes, initial, input, output, signal) {
  const counter = initial.slice();
  const view = new DataView(counter.buffer);
  const stream = new Uint8Array(BLOCK);
  try {
    for (let offset = 0; offset < input.length; offset += BLOCK) {
      if (offset && offset % CHUNK === 0) {
        await pause();
        signal?.throwIfAborted();
      }
      view.setUint32(12, view.getUint32(12) + 1);
      stream.set(counter);
      aes.encryptInPlace(stream);
      const length = Math.min(BLOCK, input.length - offset);
      for (let i = 0; i < length; i++) output[offset + i] = input[offset + i] ^ stream[i];
    }
  } finally {
    counter.fill(0);
    stream.fill(0);
  }
}

/** @param {Uint8Array} nonce */
function initialCounter(nonce) {
  expectBytes(nonce, NONCE_LENGTH, 'nonce');
  const counter = new Uint8Array(BLOCK);
  counter.set(nonce);
  counter[15] = 1;
  return counter;
}

/** @param {Uint8Array} input @param {Uint8Array} aad */
function validateGcm(input, aad) {
  if (!(input instanceof Uint8Array) || input.length > MAX_GCM_BYTES || !(aad instanceof Uint8Array)) {
    throw new Error('Invalid AES-GCM input.');
  }
}

/** AES-128-GCM with a 96-bit nonce and a 128-bit tag (SP 800-38D).
 * @param {Uint8Array} plaintext @param {Uint8Array} key @param {Uint8Array} nonce
 * @param {Uint8Array} [aad] @param {AbortSignal} [signal]
 */
export async function sealGcm(plaintext, key, nonce, aad = new Uint8Array(), signal) {
  validateGcm(plaintext, aad);
  signal?.throwIfAborted();
  const counter = initialCounter(nonce);
  const aes = createAes128(key);
  const sealed = new Uint8Array(plaintext.length + BLOCK);
  const ciphertext = sealed.subarray(0, plaintext.length);
  try {
    await counterMode(aes, counter, plaintext, ciphertext, signal);
    sealed.set(await authenticationTag(aes, counter, ciphertext, aad, signal), plaintext.length);
    signal?.throwIfAborted();
    return sealed;
  } catch (error) {
    sealed.fill(0);
    throw error;
  } finally {
    aes.clear();
  }
}

/**
 * @param {Uint8Array} sealed @param {Uint8Array} key @param {Uint8Array} nonce
 * @param {Uint8Array} [aad] @param {AbortSignal} [signal]
 */
export async function openGcm(sealed, key, nonce, aad = new Uint8Array(), signal) {
  if (!(sealed instanceof Uint8Array) || sealed.length < BLOCK) throw new Error('Invalid encrypted data.');
  const ciphertext = sealed.subarray(0, -BLOCK);
  validateGcm(ciphertext, aad);
  signal?.throwIfAborted();
  const counter = initialCounter(nonce);
  const aes = createAes128(key);
  let plaintext;
  try {
    const tag = await authenticationTag(aes, counter, ciphertext, aad, signal);
    let difference = 0;
    for (let i = 0; i < BLOCK; i++) difference |= tag[i] ^ sealed[ciphertext.length + i];
    signal?.throwIfAborted();
    if (difference) throw new Error('AES-GCM authentication failed.');
    plaintext = new Uint8Array(ciphertext.length);
    await counterMode(aes, counter, ciphertext, plaintext, signal);
    signal?.throwIfAborted();
    return plaintext;
  } catch (error) {
    plaintext?.fill(0);
    throw error;
  } finally {
    aes.clear();
  }
}

/** @param {Uint8Array} plaintext @param {Uint8Array} rawKey */
export async function encryptBytes(plaintext, rawKey) {
  const iv = crypto.getRandomValues(new Uint8Array(NONCE_LENGTH));
  return { iv, ciphertext: await sealGcm(plaintext, rawKey, iv) };
}

/** @param {Uint8Array} ciphertext @param {Uint8Array} rawKey @param {Uint8Array} iv */
export async function decryptBytes(ciphertext, rawKey, iv) {
  return openGcm(ciphertext, rawKey, iv);
}
