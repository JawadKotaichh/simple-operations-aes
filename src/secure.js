// Separate native cryptography service; the educational AES engine is never used here.
const IV_LENGTH=12;
/** @param {Uint8Array<ArrayBuffer>} raw */
export async function importAesKey(raw) {
 if (!(raw instanceof Uint8Array) || raw.length!==16) throw new Error('A 16-byte key is required.');
 return crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']);
}
/** @param {Uint8Array<ArrayBuffer>} plaintext @param {Uint8Array<ArrayBuffer>} rawKey */
export async function encryptBytes(plaintext,rawKey) {
 const key=await importAesKey(rawKey);const iv=crypto.getRandomValues(new Uint8Array(IV_LENGTH));
 const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,tagLength:128},key,plaintext));
 return {iv,ciphertext};
}
/** @param {Uint8Array<ArrayBuffer>} ciphertext @param {Uint8Array<ArrayBuffer>} rawKey @param {Uint8Array<ArrayBuffer>} iv */
export async function decryptBytes(ciphertext,rawKey,iv) {
 if (!(iv instanceof Uint8Array)||iv.length!==IV_LENGTH||!(ciphertext instanceof Uint8Array)||ciphertext.length<16) throw new Error('Invalid encrypted data.');
 const key=await importAesKey(rawKey);
 return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,tagLength:128},key,ciphertext));
}
