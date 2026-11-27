import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generatedExercise, binaryExercise } from '../src/exercises.js';

test('binary-to-hex exercises cover every byte and reject invalid values', () => {
  const digits = '0123456789ABCDEF';
  for (let byte = 0; byte < 256; byte++) {
    const item = binaryExercise(byte);
    assert.equal(Number.parseInt(item.bits, 2), byte);
    assert.equal(item.answer, digits[Math.floor(byte / 16)] + digits[byte % 16]);
    assert.ok(item.explanation.includes(item.bits));
  }
  for (const invalid of [-1, 256, 0.5, NaN, '12']) assert.throws(() => binaryExercise(invalid));
});

function multiply(a, b) {
  let product = 0;
  for (let bit = 0; bit < 8; bit++) {
    if (b & 1) product ^= a;
    a = (a << 1) ^ (a & 0x80 ? 0x11b : 0);
    b >>>= 1;
  }
  return product;
}
function oracleSbox(value) {
  let inverse = 0;
  if (value) for (let candidate = 1; candidate < 256; candidate++) {
    if (multiply(value, candidate) === 1) { inverse = candidate; break; }
  }
  let result = 0;
  for (let bit = 0; bit < 8; bit++) {
    result |= (((inverse >> bit) ^ (inverse >> ((bit + 4) % 8)) ^
      (inverse >> ((bit + 5) % 8)) ^ (inverse >> ((bit + 6) % 8)) ^
      (inverse >> ((bit + 7) % 8)) ^ (0x63 >> bit)) & 1) << bit;
  }
  return result;
}
const hex = value => value.toString(16).padStart(2, '0').toUpperCase();
function schedule(key) {
  const words = Array.from({ length: 4 }, (_, i) => Array.from(key.slice(i * 4, i * 4 + 4)));
  let rcon = 1;
  for (let i = 4; i < 44; i++) {
    let temp = words[i - 1].slice();
    if (i % 4 === 0) {
      temp = [oracleSbox(temp[1]) ^ rcon, oracleSbox(temp[2]), oracleSbox(temp[3]), oracleSbox(temp[0])];
      rcon = multiply(rcon, 2);
    }
    words.push(temp.map((byte, offset) => byte ^ words[i - 4][offset]));
  }
  return words;
}
test('generated exercises match independent field, lookup and position calculations', () => {
  for (let i = 0; i < 256; i++) {
    const bytes = Uint8Array.from({ length: 16 }, (_, index) => (i * (index * 2 + 1) + index * 37) % 256);
    const [a,b,c,d] = bytes;
    assert.equal(generatedExercise(0, bytes).answer, String((a % 16) % 4));
    assert.equal(generatedExercise(1, bytes).answer, String(4 * (b % 4) + a % 4));
    assert.equal(generatedExercise(2, bytes).answer, hex(a ^ b));
    assert.equal(generatedExercise(3, bytes).answer, hex(oracleSbox(a)));
    assert.equal(generatedExercise(4, bytes).answer, hex(bytes[((a % 4) + (b % 4)) % 4]));
    assert.equal(generatedExercise(5, bytes).answer, hex(multiply(a, 2) ^ multiply(b, 3) ^ c ^ d));
    const key = bytes.slice(0, 16);
    const keyExercise = generatedExercise(6, bytes);
    assert.ok(keyExercise.question.includes(Array.from(key, hex).join('')));
    assert.equal(keyExercise.answer, schedule(key)[4 + (a % 40)].map(hex).join(''));
    assert.ok(keyExercise.explanation.includes(keyExercise.answer));
    assert.equal(generatedExercise(7, bytes).answer, 'K' + (1 + a % 10));
    assert.equal(generatedExercise(8, bytes).answer, 'K' + (a % 11));
  }
  assert.throws(() => generatedExercise(1, new Uint8Array(3)));
  assert.throws(() => generatedExercise(6, new Uint8Array(4)));
  assert.throws(() => generatedExercise(9, new Uint8Array(4)));
});
