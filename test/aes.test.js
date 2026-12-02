import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SBOX, MUL2, MUL3, parseAsciiBlock, parseBlock, serialize, stateMatrix } from '../src/aes.js';

test('strict block input and serialization', () => {
  const hex = '00112233445566778899AABBCCDDEEFF';
  assert.equal(serialize(parseBlock(hex.toLowerCase())), hex);
  for (const input of ['', hex.slice(1), hex + '0', 'G' + hex.slice(1), ' ' + hex, null]) assert.throws(() => parseBlock(input));
});
test('ASCII block input preserves spaces and accepts only 16 printable one-byte characters', () => {
  assert.equal(serialize(parseAsciiBlock('Hello from Lab! ')), '48656C6C6F2066726F6D204C61622120');
  assert.deepEqual(parseAsciiBlock(' '.repeat(16)), new Uint8Array(16).fill(32));
  for (const invalid of ['short', 'a'.repeat(17), 'a'.repeat(15) + 'é', 'a'.repeat(15) + '\t', 'a'.repeat(15) + '\n', '🙂'.repeat(8), null]) {
    assert.throws(() => parseAsciiBlock(invalid), /16 printable ASCII/);
  }
});
test('column-major matrices for two blocks', () => {
  assert.deepEqual(stateMatrix(parseBlock('00112233445566778899AABBCCDDEEFF')), [[0,68,136,204],[17,85,153,221],[34,102,170,238],[51,119,187,255]]);
  assert.deepEqual(stateMatrix(parseBlock('000102030405060708090A0B0C0D0E0F')), [[0,4,8,12],[1,5,9,13],[2,6,10,14],[3,7,11,15]]);
});
function multiply(a,b) { let out=0; for(let i=0;i<8;i++){if(b & (1<<i)) out ^= a; a = (a & 128) ? ((a<<1)^0x11b) : a<<1;} return out; }
function inverse(x) { if (!x) return 0; for(let y=1;y<256;y++) if(multiply(x,y)===1) return y; }
function sbox(x) { const y=inverse(x); let z=0; for(let i=0;i<8;i++) { const bit = ((y>>i)^(y>>((i+4)%8))^(y>>((i+5)%8))^(y>>((i+6)%8))^(y>>((i+7)%8))^(0x63>>i))&1; z |= bit<<i; } return z; }
test('all lookup table entries match independent field arithmetic', () => {
  assert.equal(SBOX.length,256); assert.equal(MUL2.length,256); assert.equal(MUL3.length,256);
  for(let x=0;x<256;x++){ assert.equal(SBOX[x],sbox(x)); assert.equal(MUL2[x],multiply(x,2)); assert.equal(MUL3[x],multiply(x,3)); }
});
import { randomBytes } from 'node:crypto';
import { createAes128, encryptBlock, expandKey, subBytes, shiftRows, mixColumns } from '../src/aes.js';
test('FIPS intermediate operations and key schedule', () => {
  const h = x => serialize(x);
  const input=parseBlock('00102030405060708090A0B0C0D0E0F0');
  assert.equal(h(subBytes(input)), '63CAB7040953D051CD60E0E7BA70E18C');
  assert.equal(h(shiftRows(subBytes(input))), '6353E08C0960E104CD70B751BACAD0E7');
  assert.equal(h(mixColumns(shiftRows(subBytes(input)))), '5F72641557F5BC92F7BE3B291DB9F91A');
  const schedule=expandKey(parseBlock('000102030405060708090A0B0C0D0E0F'));
  assert.equal(schedule.words.length,44); assert.equal(schedule.keys.length,11);
  assert.equal(h(schedule.keys[1]),'D6AA74FDD2AF72FADAA678F1D6AB76FE');
  assert.equal(h(schedule.keys[10]),'13111D7FE3944A17F307A78B4D2B30C5');
});
test('all AES-128 round keys match NIST FIPS 197 Appendix A.1', () => {
  // https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.197-upd1.pdf, Appendix A.1.
  const expected = [
    '2B7E151628AED2A6ABF7158809CF4F3C', 'A0FAFE1788542CB123A339392A6C7605',
    'F2C295F27A96B9435935807A7359F67F', '3D80477D4716FE3E1E237E446D7A883B',
    'EF44A541A8525B7FB671253BDB0BAD00', 'D4D1C6F87C839D87CAF2B8BC11F915BC',
    '6D88A37A110B3EFDDBF98641CA0093FD', '4E54F70E5F5FC9F384A64FB24EA6DC4F',
    'EAD27321B58DBAD2312BF5607F8D292F', 'AC7766F319FADC2128D12941575C006E',
    'D014F9A8C9EE2589E13F0CC8B6630CA6',
  ];
  const schedule = expandKey(parseBlock(expected[0]));
  assert.deepEqual(schedule.keys.map(serialize), expected);
});
test('known vectors and round trace', () => {
 const trace=encryptBlock(parseBlock('00112233445566778899AABBCCDDEEFF'),parseBlock('000102030405060708090A0B0C0D0E0F'));
 assert.equal(serialize(trace.ciphertext),'69C4E0D86A7B0430D8CDB78070B4C55A');
 assert.equal(serialize(trace.rounds[1].state),'89D810E8855ACE682D1843D8CB128FE4');
 assert.equal(trace.rounds.length,11); assert.equal('mixColumns' in trace.rounds[10].stages,false);
 assert.equal(serialize(encryptBlock(new Uint8Array(16),new Uint8Array(16)).ciphertext),'66E94BD4EF8A2C3B884CFA59CA342B2E');
});
import { firstMismatch, referenceMismatch } from '../src/aes.js';
test('verification identifies the first mismatch including length differences', () => {
 assert.equal(firstMismatch(Uint8Array.of(1,2), Uint8Array.of(1,2)), -1);
 assert.equal(firstMismatch(Uint8Array.of(1,9,3), Uint8Array.of(1,2,3)), 1);
 assert.equal(firstMismatch(Uint8Array.of(1), Uint8Array.of(1,2)), 1);
});
test('reference mismatch reports the first actual and expected byte', () => {
 const expected = parseBlock('00112233445566778899AABBCCDDEEFF');
 assert.equal(referenceMismatch(expected, expected.slice()), null);
 const actual = expected.slice(); actual[3] ^= 0xff; actual[8] ^= 1;
 assert.deepEqual(referenceMismatch(actual, expected), { index: 3, actual: 0xcc, expected: 0x33 });
 assert.throws(() => referenceMismatch(new Uint8Array(15), expected), /16 bytes/);
});
import { hammingDistance } from '../src/aes.js';
test('Hamming distance counts actual differing bits', () => {
 assert.equal(hammingDistance(Uint8Array.of(0,255),Uint8Array.of(0,255)),0);
 assert.equal(hammingDistance(Uint8Array.of(0,255),Uint8Array.of(128,0)),9);
 assert.throws(()=>hammingDistance(Uint8Array.of(1),new Uint8Array(2)));
 const key=parseBlock('000102030405060708090A0B0C0D0E0F');
 const a=encryptBlock(parseBlock('00112233445566778899AABBCCDDEEFF'),key);
 const b=encryptBlock(parseBlock('80112233445566778899AABBCCDDEEFF'),key);
 assert.equal(hammingDistance(a.rounds[0].state,b.rounds[0].state),1);
 assert.ok(hammingDistance(a.ciphertext,b.ciphertext)>1);
});
import { encryptBytes, decryptBytes, openGcm, sealGcm, unwrapKey, wrapKey } from '../src/secure.js';

test('AES Key Wrap matches RFC 3394 section 4.1 in both directions', () => {
  const key = parseBlock('000102030405060708090A0B0C0D0E0F');
  const content = parseBlock('00112233445566778899AABBCCDDEEFF');
  const expected = Uint8Array.from(Buffer.from('1fa68b0a8112b447aef34bd8fb5a7b829d3e862371d2cfe5', 'hex'));
  assert.deepEqual(wrapKey(content, key), expected);
  assert.deepEqual(unwrapKey(expected, key), content);
});

test('AES-GCM matches published NIST examples for zero key and nonce', async () => {
  const key = new Uint8Array(16);
  const nonce = new Uint8Array(12);
  const block = new Uint8Array(16);
  const expected = Uint8Array.from(Buffer.from('0388dace60b6a392f328c2b971b2fe78ab6e47d42cec13bdf53a67b21257bddf', 'hex'));
  assert.equal(serialize(await sealGcm(new Uint8Array(), key, nonce)), '58E2FCCEFA7E3061367F1D57A4E7455A');
  assert.deepEqual(await sealGcm(block, key, nonce), expected);
  assert.deepEqual(await openGcm(expected, key, nonce), block);
});

test('AES-GCM can cancel while processing a large file', async () => {
  const controller = new AbortController();
  const sealing = sealGcm(new Uint8Array(512 * 1024), new Uint8Array(16), new Uint8Array(12),
    new Uint8Array(), controller.signal);
  controller.abort();
  await assert.rejects(sealing, { name: 'AbortError' });
});

test('AES-GCM round trip and authentication failure', async () => {
 const key=crypto.getRandomValues(new Uint8Array(16)), message=new TextEncoder().encode('HEXFIELD test');
 const a=await encryptBytes(message,key),b=await encryptBytes(message,key);
 assert.notDeepEqual(a.iv,b.iv);assert.deepEqual(await decryptBytes(a.ciphertext,key,a.iv),message);
 const tampered=a.ciphertext.slice();tampered[0]^=1;
 await assert.rejects(decryptBytes(tampered,key,a.iv));
 const wrong=key.slice();wrong[0]^=1;await assert.rejects(decryptBytes(a.ciphertext,wrong,a.iv));
 await assert.rejects(decryptBytes(new Uint8Array(4),key,a.iv));
});
// An independent arithmetic key schedule checks all 44 words for arbitrary keys.
function oracleSbox(x) { const y=inverse(x); let z=0; for(let i=0;i<8;i++) z|=((((y>>i)^(y>>((i+4)%8))^(y>>((i+5)%8))^(y>>((i+6)%8))^(y>>((i+7)%8))^(0x63>>i))&1)<<i); return z; }
function oracleSchedule(key) {
 const bytes=Array.from(key); let rcon=1;
 for(let i=16;i<176;i+=4){let temp=bytes.slice(i-4,i);if(i%16===0){temp=[oracleSbox(temp[1])^rcon,oracleSbox(temp[2]),oracleSbox(temp[3]),oracleSbox(temp[0])];rcon=multiply(rcon,2);}for(let j=0;j<4;j++)bytes.push(bytes[i-16+j]^temp[j]);}
 return bytes;
}
test('all expanded keys match independent arithmetic schedule for random keys',()=>{
 for(let i=0;i<20;i++){const key=randomBytes(16), actual=expandKey(key);assert.deepEqual(actual.keys.flatMap(k=>Array.from(k)),oracleSchedule(key));}
});
// Fixed seed makes oracle failures reproducible without storing user input.
test('seeded AES oracle comparisons', () => {
 let state=0x4a17c0de;
 const nextByte=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return state&255;};
 for (let i = 0; i < 200; i++) {
   const key = Uint8Array.from({ length: 16 }, nextByte);
   const message = Uint8Array.from({ length: 16 }, nextByte);
   const expected = Uint8Array.from(oracleTrace(message, key)[10]);
   const aes = createAes128(key);
   const block = message.slice();
   aes.encryptInPlace(block);
   assert.deepEqual(block, expected, 'Encryption case ' + i);
   aes.decryptInPlace(block);
   assert.deepEqual(block, message, 'Decryption case ' + i);
   aes.clear();
 }

});
function oracleTrace(message,key) {
 const schedule=oracleSchedule(key), results=[];let state=Array.from(message,(b,i)=>b^schedule[i]);results.push(state.slice());
 for(let r=1;r<=10;r++){
  state=state.map(oracleSbox);const shifted=Array(16);for(let row=0;row<4;row++)for(let col=0;col<4;col++)shifted[4*col+row]=state[4*((col+row)%4)+row];state=shifted;
  if(r!==10){const mixed=Array(16);for(let c=0;c<4;c++){const [a,b,d,e]=state.slice(c*4,c*4+4);mixed.splice(c*4,4,multiply(a,2)^multiply(b,3)^d^e,a^multiply(b,2)^multiply(d,3)^e,a^b^multiply(d,2)^multiply(e,3),multiply(a,3)^b^d^multiply(e,2));}state=mixed;}
  state=state.map((b,i)=>b^schedule[r*16+i]);results.push(state.slice());
 }return results;
}
test('every round matches an independent arithmetic AES implementation',()=>{
 for(let i=0;i<20;i++){const message=randomBytes(16),key=randomBytes(16),expected=oracleTrace(message,key),actual=encryptBlock(message,key);for(let round=0;round<=10;round++)assert.deepEqual(Array.from(actual.rounds[round].state),expected[round],`round ${round}`);}
});
import { addRoundKey } from '../src/aes.js';
test('round primitives reject malformed state and key lengths',()=>{
 const good=new Uint8Array(16),short=new Uint8Array(15);
 for(const transform of [subBytes,shiftRows,mixColumns]){assert.throws(()=>transform(short));assert.throws(()=>transform([]));}
 assert.throws(()=>addRoundKey(short,good));assert.throws(()=>addRoundKey(good,short));
});
