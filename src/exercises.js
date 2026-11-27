import { SBOX, MUL2, MUL3, expandKey } from './aes.js';

/** @param {number} byte */
export function binaryExercise(byte) {
  if (!Number.isInteger(byte) || byte < 0 || byte > 255) throw new Error('A byte from 0 to 255 is required.');
  const bits = byte.toString(2).padStart(8, '0');
  const answer = byte.toString(16).padStart(2, '0').toUpperCase();
  return { bits, answer, explanation: `Split ${bits} into ${bits.slice(0, 4)} and ${bits.slice(4)}. These nibbles are ${answer[0]} and ${answer[1]} in hexadecimal.` };
}

/**
 * Create a practice item from caller-provided random bytes.
 * @param {number} lesson
 * @param {Uint8Array} bytes
 * @returns {{question: string, answer: string, explanation: string}}
 */
export function generatedExercise(lesson, bytes) {
  /** @param {number} value */
  const hex = value => value.toString(16).padStart(2, '0').toUpperCase();
  if (!(bytes instanceof Uint8Array) || bytes.length < 4) throw new Error('Four random bytes are required.');
  const [a, b, c, d] = bytes;
  switch (lesson) {
    case 0: {
      const index = a % 16;
      return { question: `A 16-byte AES block is numbered 0 to 15. Which row contains byte ${index}? Enter 0 to 3.`, answer: String(index % 4), explanation: `Bytes fill columns first, so row = ${index} mod 4 = ${index % 4}.` };
    }
    case 1: {
      const row = a % 4, column = b % 4, index = 4 * column + row;
      return { question: `Which byte index is at row ${row}, column ${column}? Enter 0 to 15.`, answer: String(index), explanation: `Column-major index = 4 × ${column} + ${row} = ${index}.` };
    }
    case 2:
      return { question: `Compute ${hex(a)} XOR ${hex(b)} as two hexadecimal digits.`, answer: hex(a ^ b), explanation: `${hex(a)} XOR ${hex(b)} = ${hex(a ^ b)}.` };
    case 3:
      return { question: `Find S-box input ${hex(a)}. Enter two hex digits.`, answer: hex(SBOX[a]), explanation: `Use high nibble ${hex(a)[0]} as row and low nibble ${hex(a)[1]} as column.` };
    case 4: {
      const row = a % 4, column = b % 4, input = [hex(a), hex(b), hex(c), hex(d)];
      return { question: `Row ${row} contains ${input.join(' ')}. Which byte is at column ${column} after ShiftRows?`, answer: input[(column + row) % 4], explanation: `Row ${row} shifts left ${row} positions, so source column ${(column + row) % 4} supplies the byte.` };
    }
    case 5: {
      const product = MUL2[a] ^ MUL3[b] ^ c ^ d;
      return { question: `Apply MixColumns to ${[a,b,c,d].map(hex).join(' ')}. Enter the first result byte.`, answer: hex(product), explanation: `02×${hex(a)} XOR 03×${hex(b)} XOR ${hex(c)} XOR ${hex(d)} = ${hex(product)} in the AES field.` };
    }
    case 6: {
      if (bytes.length < 16) throw new Error('Sixteen random bytes are required for a key schedule exercise.');
      const key = bytes.slice(0, 16);
      const wordIndex = 4 + (a % 40);
      const { words } = expandKey(key);
      /** @param {Uint8Array} value */
      const word = value => Array.from(value, hex).join('');
      const transformed = Uint8Array.from(words[wordIndex], (value, index) => value ^ words[wordIndex - 4][index]);
      const step = wordIndex % 4 === 0 ? ' after RotWord, SubWord and Rcon' : '';
      return { question: `For key ${word(key)}, enter expanded word w${wordIndex} as eight hexadecimal digits.`, answer: word(words[wordIndex]), explanation: `w${wordIndex - 4} is ${word(words[wordIndex - 4])}; w${wordIndex - 1} is ${word(words[wordIndex - 1])}${step}, giving ${word(transformed)}. XOR gives ${word(words[wordIndex])}.` };
    }
    case 7: {
      const round = 1 + a % 10;
      return { question: `Which key is used in encryption round ${round}? Enter K followed by its number.`, answer: `K${round}`, explanation: `Encryption round ${round} uses K${round}. The initial AddRoundKey uses K0.` };
    }
    case 8: {
      const round = a % 11;
      return { question: `During decryption, which key undoes encryption round ${round}? Enter K followed by its number.`, answer: `K${round}`, explanation: `XOR with K${round} reverses AddRoundKey for round ${round}. Decryption visits the keys in reverse order.` };
    }
    default: throw new Error('This lesson has no generated exercise.');
  }
}
