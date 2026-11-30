/** @typedef {{ name: string, type: 'text' | 'file', bytes: Uint8Array, mime?: string }} DraftEntry */
/** @typedef {Omit<DraftEntry, 'bytes'> & { bytes: Uint8Array | Blob }} PackageEntry */
/** @typedef {{ mode: 'key' | 'generated' | 'password', secret: string }} PackageAccess */
const MAX_FILE = 25 * 1024 * 1024;
const MAX_MANIFEST = 64 * 1024;
const MAX_PAYLOAD = MAX_FILE + MAX_MANIFEST + 4;
const MAX_HEADER = 2048;
const VERSION = 1;
const ITERATIONS = 600_000;
const MIN_ITERATIONS = 600_000;
const MAX_ITERATIONS = 1_000_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const headerDecoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const keyAlgorithm = 'A128KW';
const passwordAlgorithm = 'PBES2-HS256+A128KW';
/** @typedef {{typ:'AESX',v:1,enc:'A128GCM'} & ({alg:'A128KW'} | {alg:'PBES2-HS256+A128KW',p2s:string,p2c:number})} Header */
export const MAX_FILE_BYTES = MAX_FILE;
export const MAX_PACKAGE_BYTES = Math.ceil(MAX_PAYLOAD * 4 / 3) + MAX_HEADER + 100;
export const MAX_HEADER_PREFIX_BYTES = MAX_HEADER + 1;

/** Encode text while bounding the allocation and checking its actual UTF-8 size.
 * @param {string} text
 * @param {number} [limit]
 */
export function encodeBoundedText(text, limit = MAX_FILE_BYTES) {
  if (typeof text !== 'string' || !Number.isSafeInteger(limit) || limit < 0 || limit > MAX_FILE_BYTES) throw new Error('Invalid text size limit.');
  if (text.length > limit) throw new Error('Text exceeds the draft size limit.');
  const buffer = new Uint8Array(Math.min(limit + 1, text.length * 3));
  const { read, written } = encoder.encodeInto(text, buffer);
  if (read !== text.length || written > limit) {
    buffer.fill(0);
    throw new Error('Text exceeds the draft size limit.');
  }
  return buffer.subarray(0, written);
}

/** @param {Uint8Array} bytes */
function encode(bytes) {
  if (typeof bytes.toBase64 === 'function') {
    return bytes.toBase64({ alphabet: 'base64url', omitPadding: true });
  }
  const parts = [];
  for (let i = 0; i < bytes.length; i += 32768) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
  }
  return btoa(parts.join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/** @param {string} value */
function validateEncoding(value) {
  if (!/^[A-Za-z0-9_-]*$/.test(value) || value.length % 4 === 1) throw new Error('Invalid base64url.');
  const remainder = value.length % 4;
  if ((remainder === 2 && !/[AQgw]$/.test(value))
      || (remainder === 3 && !/[AEIMQUYcgkosw048]$/.test(value))) {
    throw new Error('Noncanonical base64url.');
  }
}

/** @param {string} value */
function decode(value) {
  validateEncoding(value);
  if (typeof Uint8Array.fromBase64 === 'function') {
    return Uint8Array.fromBase64(value, { alphabet: 'base64url' });
  }
  const binary = atob(value.replaceAll('-', '+').replaceAll('_', '/'));
  const result = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) result[i] = binary.charCodeAt(i);
  return result;
}

/**
 * Copy already validated base64url into the caller's buffer when the browser
 * supports it. This avoids allocating a full second ciphertext array.
 * @param {Uint8Array} target
 * @param {string} value
 */
function decodeInto(target, value) {
  if (typeof target.setFromBase64 === 'function') {
    const { read, written } = target.setFromBase64(value, { alphabet: 'base64url' });
    if (read !== value.length || written !== target.length) throw new Error('Truncated base64url.');
  } else {
    target.set(decode(value));
  }
}

/** @param {unknown} name */
export function isSafeEntryName(name) {
  return typeof name === 'string' && name.length > 0 && name.length <= 180
    && !/[<>:"/\\|?*\x00-\x1f\x7f]/u.test(name) && !/[. ]$/u.test(name)
    && !/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/iu.test(name);
}

/** @param {unknown} value */
function mediaTypeHint(value) {
  if (typeof value !== 'string' || value.length > 127) return undefined;
  const essence = value.split(';', 1)[0].trim().toLowerCase();
  return /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(essence) ? essence : undefined;
}

/** @param {PackageAccess} access @returns {Header} */
function accessHeader(access) {
  if (access.mode === 'password') {
    return { typ: 'AESX', v: VERSION, enc: 'A128GCM', alg: passwordAlgorithm,
      p2s: encode(crypto.getRandomValues(new Uint8Array(16))), p2c: ITERATIONS };
  }
  return { typ: 'AESX', v: VERSION, enc: 'A128GCM', alg: keyAlgorithm };
}

/** @param {'key' | 'password'} mode @param {unknown} secret */
export function validateAccessSecret(mode, secret) {
  if (mode === 'key') {
    if (typeof secret !== 'string' || !/^[0-9a-f]{32}$/i.test(secret)) throw new Error('Enter a 32-digit hexadecimal key.');
  } else if (mode === 'password') {
    if (typeof secret !== 'string' || !secret || secret.length > 1024) throw new Error('Enter a password up to 1024 characters.');
  } else {
    throw new Error('Unsupported unlock method.');
  }
}

/** @param {Header} header @param {string} secret @param {'wrapKey' | 'unwrapKey'} usage */
async function wrappingKey(header, secret, usage) {
  if (header.alg === keyAlgorithm) {
    validateAccessSecret('key', secret);
    const raw = Uint8Array.from(secret.match(/../g) ?? [], byte => Number.parseInt(byte, 16));
    try {
      return await crypto.subtle.importKey('raw', raw, 'AES-KW', false, [usage]);
    } finally {
      raw.fill(0);
    }
  }
  validateAccessSecret('password', secret);
  const password = encoder.encode(secret);
  try {
    const prefix = encoder.encode(passwordAlgorithm + '\0');
    const salt = new Uint8Array(prefix.length + 16);
    salt.set(prefix);
    salt.set(decode(header.p2s), prefix.length);
    const material = await crypto.subtle.importKey('raw', password, 'PBKDF2', false, ['deriveKey']);
    return await crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: header.p2c },
      material, { name: 'AES-KW', length: 128 }, false, [usage],
    );
  } finally {
    password.fill(0);
  }
}

export function generateAccessKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** @param {PackageEntry[]} entries @param {PackageAccess} access
 * @param {{signal?: AbortSignal, onProgress?: (message: string) => void}} [options]
 */
export async function buildPackage(entries, access, { signal, onProgress } = {}) {
  signal?.throwIfAborted();
  if (!entries.length || entries.length > 64) throw new Error('Select between 1 and 64 entries.');
  if (!access || !['key', 'generated', 'password'].includes(access.mode)) throw new Error('Unsupported unlock method.');
  validateAccessSecret(access.mode === 'password' ? 'password' : 'key', access.secret);
  let total = 0;
  const names = new Set();
  const metadata = entries.map(({ name, type, bytes, mime }) => {
    if (!isSafeEntryName(name) || !['text', 'file'].includes(type) || !(bytes instanceof Uint8Array || bytes instanceof Blob)) {
      throw new Error('Invalid entry name or type.');
    }
    const normalizedName = name.normalize('NFC').toLowerCase();
    if (names.has(normalizedName)) throw new Error('Entry names must be unique.');
    names.add(normalizedName);
    const length = bytes instanceof Uint8Array ? bytes.length : bytes.size;
    total += length;
    if (total > MAX_FILE) throw new Error('The draft package limit is 25 MiB total.');
    return { name, type, length, mime: mediaTypeHint(mime) };
  });
  const manifest = encoder.encode(JSON.stringify({ v: VERSION, entries: metadata }));
  if (manifest.length > MAX_MANIFEST) throw new Error('Manifest too large.');
  const payload = new Uint8Array(4 + manifest.length + total);
  new DataView(payload.buffer).setUint32(0, manifest.length);
  payload.set(manifest, 4);
  let offset = 4 + manifest.length;
  const header = accessHeader(access);
  const protectedHeader = encode(encoder.encode(JSON.stringify(header)));
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  try {
    for (const [index, { bytes }] of entries.entries()) {
      signal?.throwIfAborted();
      if (bytes instanceof Uint8Array) {
        payload.set(bytes, offset);
        offset += bytes.length;
      } else {
        onProgress?.(`Reading file ${index + 1} of ${entries.length}.`);
        signal?.throwIfAborted();
        const source = new Uint8Array(await bytes.arrayBuffer());
        try {
          signal?.throwIfAborted();
          if (source.length !== metadata[index].length) throw new Error('File size changed while reading.');
          payload.set(source, offset);
          offset += source.length;
        } finally { source.fill(0); }
      }
    }
    onProgress?.('Preparing the unlock method.');
    const wrapping = await wrappingKey(header, access.secret, 'wrapKey');
    signal?.throwIfAborted();
    const content = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 128 }, true, ['encrypt']);
    const wrapped = new Uint8Array(await crypto.subtle.wrapKey('raw', content, wrapping, 'AES-KW'));
    signal?.throwIfAborted();
    onProgress?.('Encrypting and authenticating the package.');
    signal?.throwIfAborted();
    const sealed = new Uint8Array(await crypto.subtle.encrypt({
      name: 'AES-GCM', iv: nonce, additionalData: encoder.encode(protectedHeader), tagLength: 128,
    }, content, payload));
    signal?.throwIfAborted();
    return [protectedHeader, encode(wrapped), encode(nonce),
      encode(sealed.subarray(0, -16)), encode(sealed.subarray(-16))].join('.');
  } finally {
    payload.fill(0);
  }
}

/**
 * AESX v1 permits only string or number values in a flat object. Read each
 * member separately so JSON.parse cannot silently overwrite duplicate names.
 * @param {string} source
 * @returns {Header}
 */
function parseHeader(source) {
  const string = String.raw`"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"`;
  const number = String.raw`-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?`;
  const whitespace = String.raw`[ \t\r\n]*`;
  const opening = new RegExp('^' + whitespace + '\\{' + whitespace).exec(source);
  if (!opening) throw new Error('Unsupported AESX header.');
  const member = new RegExp(`(${string})${whitespace}:${whitespace}(${string}|${number})${whitespace}([,}])${whitespace}`, 'y');
  member.lastIndex = opening[0].length;
  /** @type {Map<string, string | number>} */
  const fields = new Map();
  for (;;) {
    const match = member.exec(source);
    if (!match) throw new Error('Unsupported AESX header.');
    const name = JSON.parse(match[1]);
    if (fields.has(name)) throw new Error('Unsupported AESX header: duplicate field.');
    fields.set(name, JSON.parse(match[2]));
    if (match[3] === '}') break;
  }
  if (member.lastIndex !== source.length || fields.get('typ') !== 'AESX'
      || fields.get('v') !== VERSION || fields.get('enc') !== 'A128GCM') {
    throw new Error('Unsupported AESX header.');
  }
  const alg = fields.get('alg');
  if (alg === keyAlgorithm && fields.size === 4) {
    return { typ: 'AESX', v: VERSION, enc: 'A128GCM', alg };
  }
  const p2s = fields.get('p2s');
  const p2c = fields.get('p2c');
  if (alg !== passwordAlgorithm || fields.size !== 6 || typeof p2s !== 'string'
      || typeof p2c !== 'number' || !Number.isSafeInteger(p2c)
      || p2c < MIN_ITERATIONS || p2c > MAX_ITERATIONS || decode(p2s).length !== 16) {
    throw new Error('Unsupported AESX header or PBKDF2 parameters.');
  }
  return { typ: 'AESX', v: VERSION, enc: 'A128GCM', alg, p2s, p2c };
}

/** @param {string} encoded */
function readProtectedHeader(encoded) {
  const rawHeader = decode(encoded);
  let headerText;
  try {
    headerText = headerDecoder.decode(rawHeader);
  } catch {
    throw new Error('AESX header is not valid UTF-8.');
  }
  return parseHeader(headerText);
}

/** Inspect only a bounded header prefix; the result is unauthenticated.
 * @param {string} prefix
 */
export function inspectPackagePrefix(prefix) {
  if (typeof prefix !== 'string' || prefix.length > MAX_HEADER_PREFIX_BYTES) throw new Error('Invalid package header.');
  const end = prefix.indexOf('.');
  if (end < 1 || end > MAX_HEADER) throw new Error('Invalid package header.');
  const header = readProtectedHeader(prefix.slice(0, end));
  return { version: header.v, encryption: header.enc, access: header.alg === passwordAlgorithm ? 'password' : 'key' };
}

/** @param {string} serialized */
function envelope(serialized) {
  if (typeof serialized !== 'string' || serialized.length > MAX_PACKAGE_BYTES) throw new Error('Package exceeds its size limit.');
  const segments = serialized.split('.', 6);
  if (segments.length !== 5 || segments[0].length > MAX_HEADER ||
      segments[1].length !== 32 || segments[2].length !== 16 || segments[4].length !== 22) {
    throw new Error('Invalid package envelope.');
  }
  return { segments, header: readProtectedHeader(segments[0]) };
}

/** @param {string} serialized */
export function inspectPackage(serialized) {
  return envelope(serialized).header.alg === passwordAlgorithm ? 'password' : 'key';
}

/** @param {string} serialized @param {string} secret @param {AbortSignal} [signal] */
export async function openPackage(serialized, secret, signal) {
  signal?.throwIfAborted();
  const { header, segments: [protectedHeader, wrapped, nonce, ciphertext, tag] } = envelope(serialized);
  let payload;
  try {
    const ciphertextLength = Math.floor(ciphertext.length * 3 / 4);
    if (ciphertextLength > MAX_PAYLOAD) throw new Error('Ciphertext exceeds limit.');
    for (const segment of [wrapped, nonce, ciphertext, tag]) validateEncoding(segment);
    const wrapping = await wrappingKey(header, secret, 'unwrapKey');
    signal?.throwIfAborted();
    const content = await crypto.subtle.unwrapKey(
      'raw', decode(wrapped), wrapping, 'AES-KW', { name: 'AES-GCM', length: 128 }, false, ['decrypt'],
    );
    const sealed = new Uint8Array(ciphertextLength + 16);
    decodeInto(sealed.subarray(0, ciphertextLength), ciphertext);
    decodeInto(sealed.subarray(ciphertextLength), tag);
    payload = new Uint8Array(await crypto.subtle.decrypt({
      name: 'AES-GCM', iv: decode(nonce), additionalData: encoder.encode(protectedHeader), tagLength: 128,
    }, content, sealed));
  } catch {
    signal?.throwIfAborted();
    throw new Error('Could not authenticate the package. Check the unlock secret and file.');
  }
  try {
    signal?.throwIfAborted();
    const length = new DataView(payload.buffer).getUint32(0);
    if (length > MAX_MANIFEST || length > payload.length - 4) throw new Error('Invalid manifest length.');
    if (payload.length - 4 - length > MAX_FILE) throw new Error('Package content exceeds limit.');
    const manifest = JSON.parse(decoder.decode(payload.subarray(4, 4 + length)));
    if (manifest.v !== VERSION || !Array.isArray(manifest.entries) ||
        !manifest.entries.length || manifest.entries.length > 64) throw new Error('Invalid manifest.');
    let offset = 4 + length;
    const names = new Set();
    /** @type {{name:string,type:'file'|'text',length:number,mime?:unknown}[]} */
    const parsedEntries = manifest.entries;
    const metadata = parsedEntries.map(({ name, type, length: size, mime }) => {
      if (!isSafeEntryName(name) || !['text', 'file'].includes(type) ||
          !Number.isSafeInteger(size) || size < 0 || size > MAX_FILE || size > payload.length - offset) {
        throw new Error('Invalid package entry.');
      }
      const normalizedName = name.normalize('NFC').toLowerCase();
      if (names.has(normalizedName)) throw new Error('Duplicate package entry name.');
      names.add(normalizedName);
      const start = offset;
      offset += size;
      return { name, type, start, size, mime: mediaTypeHint(mime) };
    });
    if (offset !== payload.length) throw new Error('Manifest does not match content.');
    return metadata.map(({ name, type, start, size, mime }) => {
      const bytes = payload.slice(start, start + size);
      return mime ? { name, type, bytes, mime } : { name, type, bytes };
    });
  } finally {
    payload.fill(0);
  }
}
