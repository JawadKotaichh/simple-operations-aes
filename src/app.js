import { binaryExercise, generatedExercise } from './exercises.js';
import { appBasePath, initializeNavigation, navigateTo, pageLink } from './navigation.js';
import { PILOT_ORIGIN, setupWorkshopBridge, workshopValue } from './workshop-sync.js';
import {parseAsciiBlock, parseBlock, serialize, stateMatrix, encryptBlock, decryptBlock, shiftRows, SBOX, INVERSE_SBOX, MUL2, MUL3, hammingDistance} from './aes.js';
const $ = id => document.getElementById(id);
const themeControl = $('theme-toggle');
let theme = 'dark';
try {
  if (localStorage.getItem('hexfield-appearance') === 'light') theme = 'light';
} catch {
  // Session preference only.
}
function applyTheme() {
  document.documentElement.dataset.theme = theme;
  const label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  themeControl.setAttribute('aria-label', label);
  themeControl.title = label;
}
applyTheme();
function workshopTheme(value) {
  theme = value === 'light' ? 'light' : 'dark';
  applyTheme();
}
themeControl.addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  applyTheme();
  try { localStorage.setItem('hexfield-appearance', theme); } catch { /* session preference only */ }
});
let trace, selectedRound=0, selectedKey=0, guideStep=0, labTraceRevision=0;
const encryptionGuide = [
 'Start with the standard message and key, then select Run AES. Each input is exactly 16 bytes.',
 'Round 0 adds the original key to the message with XOR. Select the other rounds to inspect their results.',
 'Select K0 through K10 to inspect the expanded key for each round. Expand the words section to see all 44 words.',
 'Select round 10. Its final ciphertext is shown above, and MixColumns is omitted in this final round.',
 'Try another message and key in Explore.'
];
const decryptionGuide = [
  'Enter a ciphertext block and the original key, then select Run AES.',
  'Round 10 starts by XORing the ciphertext with K10.',
  'The same expanded keys are used in reverse order, from K10 to K0.',
  'Round 0 applies K0 to recover the plaintext shown above.',
  'Use Watch to play the full trace or step through each inverse operation.'
];
const REFERENCE_MESSAGE = '00112233445566778899AABBCCDDEEFF';
const REFERENCE_KEY = '000102030405060708090A0B0C0D0E0F';
const REFERENCE_CIPHERTEXT = '69C4E0D86A7B0430D8CDB78070B4C55A';
const STAGE_LABELS = {
  input: 'Round input',
  subBytes: 'SubBytes',
  shiftRows: 'ShiftRows',
  mixColumns: 'MixColumns',
  addRoundKey: 'AddRoundKey',
  invSubBytes: 'InvSubBytes',
  invShiftRows: 'InvShiftRows',
  invMixColumns: 'InvMixColumns',
};
const INVERSE_STAGES = { AddRoundKey: 'addRoundKey', InvSubBytes: 'invSubBytes', InvShiftRows: 'invShiftRows', InvMixColumns: 'invMixColumns' };
const ROUND_NUMBERS = Array.from({ length: 11 }, (_, round) => round);
let selectedStage = 'addRoundKey';
let selectedByte = 0;
let selectedWord = 0;
let labInputBytes;
let decrypting = false;
let decryptOpened = false;
let playbackTimer;
let copyWordRun = 0;
let keyPlaybackTimer;
let lastKeyView = '';
let motionRevision = 0;
const labMode = $('lab-mode');
const playbackToggle = $('play-toggle');

function showPlaybackState(playing) {
  const action = playing ? 'Pause' : 'Play';
  playbackToggle.setAttribute('aria-label', action);
  playbackToggle.title = action;
  playbackToggle.setAttribute('aria-pressed', String(playing));
}

function pausePlayback() {
  clearTimeout(playbackTimer);
  playbackTimer = undefined;
  showPlaybackState(false);
}

function moveOperation(direction) {
  const path = trace.rounds.flatMap(({ round, stages }) =>
    ['input', ...Object.keys(stages)].map(stage => ({ round, stage })));
  const current = path.findIndex(({ round, stage }) => round === selectedRound && stage === selectedStage);
  const next = path[current + direction];
  if (!next) return false;
  selectedRound = next.round;
  selectedStage = next.stage;
  render();
  return true;
}

function labRoundIndex() {
  return trace.rounds.findIndex(({ round }) => round === selectedRound);
}

function playOperation() {
  playbackTimer = setTimeout(() => {
    if (moveOperation(1)) playOperation();
    else pausePlayback();
  }, Number($('play-speed').value));
}


function matrix(element, bytes, label, inspect) {
 const table=document.createElement('table'); table.setAttribute('aria-label',label);
 const head=document.createElement('tr'); ['','C0','C1','C2','C3'].forEach(t=>{const th=document.createElement('th');if(t)th.scope='col';th.textContent=t;head.append(th)}); table.append(head);
 stateMatrix(bytes).forEach((row,i)=>{const tr=document.createElement('tr');const th=document.createElement('th');th.scope='row';th.textContent=`R${i}`;tr.append(th);row.forEach((byte, column) => {
   const td = document.createElement('td');
   td.dataset.byteIndex = String(4 * column + i);
   if (!inspect) {
     td.textContent = hexByte(byte);
   } else {
     const index = 4 * column + i;
     const button = document.createElement('button');
     button.type = 'button';
     button.textContent = hexByte(byte);
     button.setAttribute('aria-label', `Row ${i}, column ${column}, ${hexByte(byte)}. ${label}`);
     button.setAttribute('aria-pressed', String(index === selectedByte));
     button.addEventListener('click', () => {
       selectedByte = index;
       table.querySelectorAll('button').forEach((cell, offset) =>
         cell.setAttribute('aria-pressed', String(offset === 4 * i + column)));
       inspect();
     });
     button.addEventListener('keydown', event => {
       const moves = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
       const move = moves[event.key];
       if (!move) return;
       event.preventDefault();
       const targetRow = Math.min(3, Math.max(0, i + move[0]));
       const targetColumn = Math.min(3, Math.max(0, column + move[1]));
       const target = table.querySelectorAll('button')[targetRow * 4 + targetColumn];
       target.focus();
       target.click();
     });
     td.append(button);
   }
   tr.append(td);
 });table.append(tr)}); element.replaceChildren(table);
}
function selectors(id, selected, prefix, action, rounds = ROUND_NUMBERS) {
  const container = $(id);
  container.replaceChildren(...rounds.map((round, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = prefix + round;
    button.setAttribute('aria-pressed', String(round === selected));
    button.addEventListener('click', () => {
      action(round);
      container.children[index].focus();
    });
    return button;
  }));
}
const hexByte = value => value.toString(16).padStart(2, '0').toUpperCase();

function sourceBytes(stage, index) {
  const row = index % 4;
  const column = Math.floor(index / 4);
  if (stage === 'shiftRows') return [4 * ((column + row) % 4) + row];
  if (stage === 'invShiftRows') return [4 * ((column + 4 - row) % 4) + row];
  if (stage === 'mixColumns' || stage === 'invMixColumns') return [0, 1, 2, 3].map(r => 4 * column + r);
  return stage === 'input' ? [] : [index];
}

function markSources(stage, index) {
  const sources = new Set(sourceBytes(stage, index));
  for (const cell of $('operation-input').querySelectorAll('td[data-byte-index]')) {
    const source = sources.has(Number(cell.dataset.byteIndex));
    cell.classList.toggle('source-byte', source);
    const row = Number(cell.dataset.byteIndex) % 4;
    const column = Math.floor(Number(cell.dataset.byteIndex) / 4);
    if (source) cell.setAttribute('aria-label', `Source row ${row}, column ${column}: ${cell.textContent}`);
    else cell.removeAttribute('aria-label');
  }
}

function clearMotion() {
  motionRevision++;
  $('operation-flow').getAnimations({ subtree: true }).forEach(animation => animation.cancel());
  $('byte-motion').replaceChildren();
}

function animateStage(stage) {
  clearMotion();
  const host = $('operation-flow');
  if (stage === 'input' || !host.getClientRects().length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const revision = motionRevision;
  const bounds = host.getBoundingClientRect();
  const gate = host.querySelector('.operation-gate').getBoundingClientRect();
  const sources = new Map([...$('operation-input').querySelectorAll('td')].map(cell => [Number(cell.dataset.byteIndex), cell]));
  const duration = Number($('play-speed').value) * .65;
  const middleX = gate.left + gate.width / 2 - bounds.left;
  const middleY = gate.top + gate.height / 2 - bounds.top;
  const shiftsRows = stage === 'shiftRows' || stage === 'invShiftRows';
  const mixesColumns = stage === 'mixColumns' || stage === 'invMixColumns';
  const substitutesBytes = stage === 'subBytes' || stage === 'invSubBytes';
  for (const target of $('round-matrix').querySelectorAll('td')) {
    const index = Number(target.dataset.byteIndex);
    const sourceIndex = shiftsRows ? sourceBytes(stage, index)[0] : index;
    const from = sources.get(sourceIndex).getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const row = index % 4;
    const column = Math.floor(index / 4);
    const delay = shiftsRows ? row * 60 : mixesColumns ? column * 100 : index * 9;
    const x = from.left - bounds.left, y = from.top - bounds.top;
    const endX = to.left - bounds.left, endY = to.top - bounds.top;
    const tile = document.createElement('span');
    tile.className = 'moving-byte';
    tile.style.width = from.width + 'px';
    tile.style.height = from.height + 'px';
    tile.textContent = sources.get(sourceIndex).textContent;
    $('byte-motion').append(tile);
    const middle = shiftsRows
      ? `translate(${(x + endX) / 2}px, ${y - 20 - row * 6}px)`
      : `translate(${middleX - from.width / 2}px, ${middleY - from.height / 2}px) scale(.65)`;
    const animation = tile.animate([
      { transform: `translate(${x}px, ${y}px)`, opacity: 1 },
      { transform: middle, offset: .48, opacity: .95 },
      { transform: middle + (substitutesBytes ? ' rotateY(180deg)' : ''), offset: .56, opacity: .95 },
      { transform: `translate(${endX}px, ${endY}px)`, opacity: 1 },
    ], { duration, delay, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' });
    const swap = () => {
      if (revision !== motionRevision || animation.playState === 'idle') return;
      if (Number(animation.currentTime) >= delay + duration * .55) tile.textContent = target.textContent;
      if (animation.playState === 'running') requestAnimationFrame(swap);
    };
    requestAnimationFrame(swap);
    animation.finished.then(() => tile.remove()).catch(() => {});
    target.animate([{ opacity: .12 }, { opacity: .12, offset: .85 }, { opacity: 1 }], { duration: duration + delay, fill: 'backwards' });
    if (stage === 'addRoundKey') {
      const keyTile = tile.cloneNode();
      keyTile.classList.add('key-byte');
      keyTile.textContent = hexByte(trace.keys[selectedRound][index]);
      $('byte-motion').append(keyTile);
      const merge = keyTile.animate([
        { transform: `translate(${x}px, ${y - 36}px)`, opacity: 0 },
        { transform: `translate(${x}px, ${y - 36}px)`, opacity: 1, offset: .15 },
        { transform: middle, opacity: 1, offset: .48 },
        { transform: middle + ' scale(.1)', opacity: 0, offset: .6 },
        { transform: middle + ' scale(.1)', opacity: 0 },
      ], { duration, delay, fill: 'both', easing: 'ease-in-out' });
      merge.finished.then(() => keyTile.remove()).catch(() => {});
    }
  }
}
$('replay-operation').addEventListener('click', () => animateStage(selectedStage));

function stopKeyPlayback() {
  clearTimeout(keyPlaybackTimer);
  keyPlaybackTimer = undefined;
  $('key-play').setAttribute('aria-pressed', 'false');
  $('key-play').setAttribute('aria-label', 'Play key expansion');
  $('key-play').title = 'Play key expansion';
}
function stepKeyPlayback() {
  if (selectedKey === 10) { stopKeyPlayback(); return; }
  selectedKey++;
  selectedWord = selectedKey * 4;
  render();
  keyPlaybackTimer = setTimeout(stepKeyPlayback, 3000);
}
$('key-play').addEventListener('click', () => {
  if (keyPlaybackTimer) { stopKeyPlayback(); return; }
  if (selectedKey === 10) selectedKey = 0;
  $('key-play').setAttribute('aria-pressed', 'true');
  $('key-play').setAttribute('aria-label', 'Pause key expansion');
  $('key-play').title = 'Pause key expansion';
  stepKeyPlayback();
});

function renderKeyFlow() {
  const host = $('key-flow');
  const signature = selectedKey + ':' + serialize(trace.keys[0]);
  if (lastKeyView === signature) return;
  lastKeyView = signature;
  host.replaceChildren();
  if (selectedKey === 0) return;
  const wordCard = (name, bytes) => {
    const card = document.createElement('div'); card.className = 'word-card';
    const label = document.createElement('span'); label.textContent = name;
    const values = document.createElement('div');
    for (const byte of bytes) { const value = document.createElement('b'); value.textContent = hexByte(byte); values.append(value); }
    card.append(label, values); return card;
  };
  const index = selectedKey * 4;
  const previous = trace.words[index - 1];
  const rotated = Uint8Array.of(previous[1], previous[2], previous[3], previous[0]);
  const substituted = Uint8Array.from(rotated, byte => SBOX[byte]);
  const transformed = substituted.slice();
  const rcon = [0, 1, 2, 4, 8, 16, 32, 64, 128, 27, 54][selectedKey];
  transformed[0] ^= rcon;
  const pipeline = document.createElement('div'); pipeline.className = 'key-pipeline';
  pipeline.append(wordCard('RotWord', rotated), wordCard('SubWord', substituted), wordCard('Rcon ⊕ ' + hexByte(rcon), transformed));
  host.append(pipeline);
  for (let offset = 0; offset < 4; offset++) {
    const i = index + offset;
    const row = document.createElement('div'); row.className = 'key-xor';
    const xor = document.createElement('span'); xor.textContent = '⊕';
    const equal = document.createElement('span'); equal.textContent = '=';
    row.append(wordCard('w' + (i - 4), trace.words[i - 4]), xor,
      wordCard(offset ? 'w' + (i - 1) : 'g(w' + (i - 1) + ')', offset ? trace.words[i - 1] : transformed), equal, wordCard('w' + i, trace.words[i]));
    host.append(row);
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !host.getClientRects().length) return;
  [...pipeline.children, ...host.querySelectorAll('.key-xor')].forEach((node, i) => {
    node.animate([{ opacity: 0, transform: 'translate(-15px, -12px)' }, { opacity: 1, transform: 'none' }], { duration: 450, delay: i * 170, fill: 'backwards' });
  });
  const rotatedCells = [...pipeline.children[0].querySelectorAll('b')];
  rotatedCells.forEach((cell, i) => {
    const source = rotatedCells[(i + 1) % 4];
    const delta = source.getBoundingClientRect().left - cell.getBoundingClientRect().left;
    cell.animate([
      { transform: `translate(${delta}px, -12px)` },
      { transform: `translate(${delta / 2}px, -16px)`, offset: .5 },
      { transform: 'translate(0, 0)' },
    ], { duration: 600, delay: 300, fill: 'backwards', easing: 'ease-in-out' });
  });
  const substitutedCells = [...pipeline.children[1].querySelectorAll('b')];
  substitutedCells.forEach((cell, i) => {
    cell.textContent = hexByte(rotated[i]);
    const flip = cell.animate([
      { transform: 'rotateX(0)' }, { transform: 'rotateX(90deg)', offset: .5 }, { transform: 'rotateX(0)' },
    ], { duration: 500, delay: 850 + i * 30, fill: 'backwards' });
    const swap = () => {
      if (lastKeyView !== signature) return;
      if (Number(flip.currentTime) >= 1100 + i * 30) cell.textContent = hexByte(substituted[i]);
      if (flip.playState === 'running') requestAnimationFrame(swap);
    };
    requestAnimationFrame(swap);
    flip.finished.then(() => { cell.textContent = hexByte(substituted[i]); }).catch(() => {});
  });
  const rconCell = pipeline.children[2].querySelector('b');
  rconCell.animate([{ transform: 'translateY(-16px)', background: 'var(--lime)', color: 'var(--on-lime)' }, { transform: 'none', background: 'var(--surface)', color: 'var(--lime)' }], { duration: 500, delay: 1300, fill: 'backwards' });
  for (const cell of $('key-matrix').querySelectorAll('td')) cell.animate([
    { opacity: .1, transform: 'translateY(-20px)' }, { opacity: 1, transform: 'none' },
  ], { duration: 450, delay: 1700 + Math.floor(Number(cell.dataset.byteIndex) / 4) * 170, fill: 'backwards' });
}

function roundStages() {
  const index = labRoundIndex();
  const input = index === 0 ? labInputBytes : trace.rounds[index - 1].state;
  return { input, ...trace.rounds[index].stages };
}

function mixColumnProduct(value, factor) {
  const doubled = MUL2[value];
  const quadrupled = MUL2[doubled];
  const octupled = MUL2[quadrupled];
  return (factor & 1 ? value : 0) ^ (factor & 2 ? doubled : 0) ^
    (factor & 4 ? quadrupled : 0) ^ (factor & 8 ? octupled : 0);
}

function inspectByte(stages, names) {
  const index = selectedByte;
  const row = index % 4;
  const column = Math.floor(index / 4);
  const output = hexByte(stages[selectedStage][index]);
  const previous = stages[names[names.indexOf(selectedStage) - 1]];
  let explanation = `Input byte ${output}.`;
  const substitutes = selectedStage === 'subBytes' || selectedStage === 'invSubBytes';
  if (substitutes) {
    explanation = `${decrypting ? 'Inverse S-box' : 'S-box'}[${hexByte(previous[index])}] = ${output}.`;
  } else if (selectedStage === 'shiftRows' || selectedStage === 'invShiftRows') {
    const [source] = sourceBytes(selectedStage, index);
    explanation = `Rotate row ${row} ${decrypting ? 'right' : 'left'} by ${row}. Source column ${Math.floor(source / 4)} supplies byte ${output}.`;
  } else if (selectedStage === 'mixColumns' || selectedStage === 'invMixColumns') {
    const coefficients = decrypting ? [14, 11, 13, 9] : [2, 3, 1, 1];
    const terms = Array.from({ length: 4 }, (_, sourceRow) => {
      const value = previous[4 * column + sourceRow];
      const factor = coefficients[(sourceRow - row + 4) % 4];
      const product = mixColumnProduct(value, factor);
      return `${hexByte(factor)} × ${hexByte(value)} = ${hexByte(product)}`;
    });
    explanation = `Field products: ${terms.join(', ')}. XOR gives ${output}.`;
  } else if (selectedStage === 'addRoundKey') {
    const key = trace.keys[selectedRound][index];
    explanation = `${hexByte(previous[index])} XOR ${hexByte(key)} (K${selectedRound}) = ${output}.`;
  }
  const xorInspector = $('xor-inspector');
  xorInspector.hidden = selectedStage !== 'addRoundKey';
  if (!xorInspector.hidden) {
    const table = document.createElement('table');
    const caption = table.createCaption();
    caption.textContent = 'XOR';
    const header = table.createTHead().insertRow();
    for (const label of ['Bit', '7', '6', '5', '4', '3', '2', '1', '0']) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = label;
      header.append(th);
    }
    const body = table.createTBody();
    for (const [label, value] of [['State', previous[index]], ['Key', trace.keys[selectedRound][index]], ['Result', stages[selectedStage][index]]]) {
      const rowElement = body.insertRow();
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = label;
      rowElement.append(th);
      for (let bit = 7; bit >= 0; bit--) rowElement.insertCell().textContent = String((value >> bit) & 1);
    }
    xorInspector.replaceChildren(table);
  } else {
    xorInspector.replaceChildren();
  }
  if (substitutes) renderSbox(previous[index]);
  markSources(selectedStage, index);
  $('inspected-byte-value').textContent = output;
  $('byte-inspector').textContent = explanation;
  $('round-matrix').closest('.lab-instrument').querySelector('summary').textContent = `Byte [${row}, ${column}] · ${output}`;
}

let sboxCells, inverseSboxShown;
function renderSbox(index) {
  if (!sboxCells || inverseSboxShown !== decrypting) {
    inverseSboxShown = decrypting;
    const values = decrypting ? INVERSE_SBOX : SBOX;
    const table = document.createElement('table');
    const caption = table.createCaption();
    caption.textContent = `${decrypting ? 'Inverse S-box' : 'S-box'} values by high and low hexadecimal digit`;
    const header = table.createTHead().insertRow();
    for (let i = -1; i < 16; i++) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = i < 0 ? 'High / low' : hexByte(i).slice(-1);
      header.append(cell);
    }
    const body = table.createTBody();
    sboxCells = Array.from({ length: 16 }, (_, row) => {
      const tr = body.insertRow();
      const label = document.createElement('th');
      label.scope = 'row';
      label.textContent = hexByte(row).slice(-1);
      tr.append(label);
      return Array.from({ length: 16 }, (_, col) => {
        const cell = tr.insertCell();
        cell.textContent = hexByte(values[row * 16 + col]);
        return cell;
      });
    }).flat();
    $('sbox-grid').replaceChildren(table);
  }
  sboxCells.forEach((cell, offset) => {
    cell.classList.toggle('changed-byte', offset === index);
    if (offset === index) cell.setAttribute('aria-current', 'true');
    else cell.removeAttribute('aria-current');
  });
}
function selectRound(round) {
  pausePlayback();
  selectedRound = round;
  selectedStage = 'addRoundKey';
  render();
}

function renderSelectedWord() {
  const i = selectedWord;
  const word = value => Array.from(value, hexByte).join('');
  const lines = ['Selected word w' + i + ' / K' + Math.floor(i / 4)];
  if (i < 4) {
    lines.push('w' + i + ' is an original key word: ' + word(trace.words[i]));
  } else {
    const previous = trace.words[i - 1];
    let transformed = previous;
    lines.push('Previous word w' + (i - 1) + ': ' + word(previous));
    lines.push('Four words earlier w' + (i - 4) + ': ' + word(trace.words[i - 4]));
    if (i % 4 === 0) {
      const rotated = Uint8Array.of(previous[1], previous[2], previous[3], previous[0]);
      const substituted = Uint8Array.from(rotated, byte => SBOX[byte]);
      const rcon = [0, 1, 2, 4, 8, 16, 32, 64, 128, 27, 54][i / 4];
      transformed = substituted.slice();
      transformed[0] ^= rcon;
      lines.push('RotWord: ' + word(rotated));
      lines.push('SubWord: ' + word(substituted));
      lines.push('Rcon: ' + hexByte(rcon) + '000000');
      lines.push('After Rcon: ' + word(transformed));
    }
    lines.push('w' + (i - 4) + ' XOR ' + word(transformed) + ' = ' + word(trace.words[i]));
  }
  $('selected-word').replaceChildren(...lines.map(line => {
    const p = document.createElement('p');
    p.textContent = line;
    return p;
  }));
}

function renderWords() {
  const nodes = trace.words.map((word, index) => {
    const wrapper = document.createElement('div');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `w${String(index).padStart(2, '0')}  ${Array.from(word, hexByte).join('')}`;
    button.setAttribute('aria-pressed', String(index === selectedWord));
    button.addEventListener('click', () => {
      selectedWord = index;
      selectedKey = Math.floor(index / 4);
      render();
      $('words').querySelectorAll('button')[index].focus();
    });
    wrapper.append(button);
    return wrapper;
  });
  const grouped = $('word-layout').value === 'rounds';
  $('words').classList.toggle('words-grouped', grouped);
  if (!grouped) {
    $('words').replaceChildren(...nodes);
    return;
  }
  const groups = Array.from({ length: 11 }, (_, round) => {
    const section = document.createElement('section');
    section.setAttribute('aria-label', `Round key K${round}, words ${round * 4} to ${round * 4 + 3}`);
    const heading = document.createElement('h5');
    heading.textContent = `K${round} · w${round * 4}–w${round * 4 + 3}`;
    const content = document.createElement('div');
    content.className = 'word-group';
    content.append(...nodes.slice(round * 4, round * 4 + 4));
    section.append(heading, content);
    return section;
  });
  $('words').replaceChildren(...groups);
}
$('word-layout').addEventListener('change', () => { if (trace) renderWords(); });

$('copy-word').addEventListener('click', async () => {
  const run = ++copyWordRun;
  try {
    if (serialize(readLabBlock('key')) !== serialize(trace.keys[0]) ||
        serialize(readLabBlock(decrypting ? 'decrypt-ciphertext' : 'message')) !== serialize(labInputBytes)) throw new Error('stale');
  } catch {
    $('copy-word-status').textContent = 'Run AES first.';
    return;
  }
  const isPublicReference = serialize(trace.keys[0]) === REFERENCE_KEY;
  if (!isPublicReference && !confirm('This word is derived from your key. Copying it places key material on the clipboard. Continue?')) {
    $('copy-word-status').textContent = 'Copy cancelled.';
    return;
  }
  const value = Array.from(trace.words[selectedWord], hexByte).join('');
  try {
    await navigator.clipboard.writeText(value);
    if (run === copyWordRun) $('copy-word-status').textContent = 'Selected word copied to the clipboard.';
  } catch {
    if (run === copyWordRun) $('copy-word-status').textContent = 'Clipboard access is unavailable. Select the displayed value to copy it.';
  }
});

function renderStage() {
  const stages = roundStages();
  const names = Object.keys(stages);
  if (!(selectedStage in stages)) selectedStage = 'addRoundKey';
  const stageControl = $('stage-select');
  stageControl.replaceChildren(...names.map(name => new Option(STAGE_LABELS[name], name)));
  stageControl.value = selectedStage;
  const bytes = stages[selectedStage];
  const label = STAGE_LABELS[selectedStage];
  $('round-label').textContent = `Round ${selectedRound}`;
  matrix($('round-matrix'), bytes, `Round ${selectedRound} ${label}`, () => inspectByte(stages, names));
  $('round-hex').textContent = serialize(bytes);
  const before = stages[names[names.indexOf(selectedStage) - 1]];
  matrix($('operation-input'), before ?? bytes, 'Input to ' + label);
  $('operation-name').textContent = STAGE_LABELS[selectedStage];
  $('operation-symbol').textContent = {
    input: '→', subBytes: 'S', shiftRows: '⇆', mixColumns: '×', addRoundKey: '⊕',
    invSubBytes: 'S⁻¹', invShiftRows: '⇄', invMixColumns: '×',
  }[selectedStage];
  $('sbox-reference').hidden = selectedStage !== 'subBytes' && selectedStage !== 'invSubBytes';
  inspectByte(stages, names);
  animateStage(selectedStage);
}

function render() {
 copyWordRun++;
 $('copy-word-status').textContent = '';
 selectors('round-buttons', selectedRound, '', selectRound, trace.rounds.map(({ round }) => round));
 selectors('key-buttons',selectedKey,'K',i=>{stopKeyPlayback();selectedKey=i;selectedWord=i*4;render()});
 $('round-prev').disabled = labRoundIndex() === 0;
 $('round-next').disabled = labRoundIndex() === trace.rounds.length - 1;
 renderStage();
 $('active-round-key-label').textContent = `Key used in round ${selectedRound}: K${selectedRound}`;
 $('active-round-key').textContent = serialize(trace.keys[selectedRound]);
 $('operations').textContent = Object.keys(trace.rounds[labRoundIndex()].stages).map(stage => STAGE_LABELS[stage]).join(' → ');
 $('key-label').textContent=`K${selectedKey}`;matrix($('key-matrix'),trace.keys[selectedKey],`Round key ${selectedKey}`);$('key-hex').textContent=serialize(trace.keys[selectedKey]);
 renderKeyFlow();
 const wordHex = word => Array.from(word,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
 $('derivation').replaceChildren(...trace.words.slice(selectedKey*4,selectedKey*4+4).map((word,j)=>{const i=selectedKey*4+j, div=document.createElement('div'); if(i<4) div.textContent=`w${i} = original key word ${wordHex(word)}`; else { const prev=trace.words[i-1], rotated=Uint8Array.of(prev[1],prev[2],prev[3],prev[0]); const rcon=[0,1,2,4,8,16,32,64,128,27,54]; const transformed=i%4===0?Uint8Array.from(rotated,(b,k)=>SBOX[b]^(k===0?rcon[i/4]:0)):prev; div.textContent=`w${i} = w${i-4} (${wordHex(trace.words[i-4])}) XOR ${i%4===0?'SubWord(RotWord(w'+(i-1)+')) XOR Rcon':'w'+(i-1)} (${wordHex(transformed)}) = ${wordHex(word)}`; } return div}));
 renderWords();
 renderSelectedWord();
}

function renderLabOutput() {
  if (!trace) return;
  const bytes = trace.plaintext ?? trace.ciphertext;
  $('ciphertext').textContent = $('lab-output-format').value === 'hex' ? serialize(bytes) :
    Array.from(bytes, byte => {
      if (byte < 0x20 || byte > 0x7e) return '\\x' + hexByte(byte);
      if (byte === 0x5c) return '\\\\';
      return String.fromCharCode(byte);
    }).join('');
}
$('lab-output-format').addEventListener('change', renderLabOutput);

function labUsesAscii(id) {
  return $(id + '-format').value === 'ascii';
}

function readLabBlock(id) {
  return labUsesAscii(id) ? parseAsciiBlock($(id + '-ascii').value) : parseBlock($(id).value);
}

function renderAsciiPreview(id) {
  const preview = $(id + '-ascii-preview');
  const text = $(id + '-ascii').value;
  if (/[^ -~]/.test(text)) {
    preview.textContent = 'Use printable ASCII: letters, digits, spaces, and punctuation.';
    return;
  }
  const count = `${text.length} / 16 bytes`;
  preview.textContent = text.length === 16
    ? count + ' · ' + Array.from(parseAsciiBlock(text), hexByte).join(' ')
    : count;
}

function updateLabFormat(id) {
  const ascii = labUsesAscii(id);
  $(id + '-hex-field').hidden = $(id).disabled = ascii;
  $(id + '-ascii-field').hidden = $(id + '-ascii').disabled = !ascii;
  $(id + '-ascii-preview').hidden = !ascii;
  $(id).removeAttribute('aria-invalid');
  $(id + '-ascii').removeAttribute('aria-invalid');
  $(id + '-error').textContent = '';
  if (ascii) renderAsciiPreview(id);
}

function loadLabHex(id, value) {
  $(id + '-format').value = 'hex';
  $(id).value = value;
  updateLabFormat(id);
}

function loadHexIntoLab(message, key) {
  loadLabHex('message', message);
  loadLabHex('key', key);
}

function invalidateLabTrace() {
  copyWordRun++;
  labTraceRevision++;
  pausePlayback();
  stopKeyPlayback();
  $('copy-word-status').textContent = '';
  if (trace) {
    $('results').dataset.stale = 'true';
    $('form').querySelector('[type=submit]').classList.add('needs-run');
  }
}

for (const id of ['message', 'decrypt-ciphertext', 'key']) {
  updateLabFormat(id);
  $(id + '-format').addEventListener('change', () => {
    updateLabFormat(id);
    invalidateLabTrace();
  });
  for (const input of [$(id), $(id + '-ascii')]) {
    input.addEventListener('input', () => {
      input.removeAttribute('aria-invalid');
      $(id + '-error').textContent = '';
      if (labUsesAscii(id)) renderAsciiPreview(id);
      invalidateLabTrace();
    });
  }
}

function computeDecryption(ciphertext, key) {
  const decoded = decryptBlock(ciphertext, key);
  const rounds = [];
  for (const { round, operation, state } of decoded.steps) {
    if (rounds.at(-1)?.round !== round) rounds.push({ round, stages: {} });
    const entry = rounds.at(-1);
    entry.stages[INVERSE_STAGES[operation]] = state;
    entry.state = state;
  }
  return { ...decoded, rounds };
}

function runLab({ reportErrors = true } = {}) {
  const blocks = [];
  let firstInvalidInput;
  for (const id of [decrypting ? 'decrypt-ciphertext' : 'message', 'key']) {
    const input = labUsesAscii(id) ? $(id + '-ascii') : $(id);
    try {
      blocks.push(readLabBlock(id));
      $(id + '-error').textContent = '';
      input.removeAttribute('aria-invalid');
    } catch (error) {
      if (!reportErrors) return;
      $(id + '-error').textContent = labUsesAscii(id) ? error.message : 'Enter exactly 32 hexadecimal characters (0–9, A–F).';
      input.setAttribute('aria-invalid', 'true');
      firstInvalidInput ??= input;
    }
  }
  if (firstInvalidInput) {
    invalidateLabTrace();
    $('status').textContent = '';
    firstInvalidInput.focus();
    return;
  }
  pausePlayback();
  stopKeyPlayback();
  trace = decrypting ? computeDecryption(...blocks) : encryptBlock(...blocks);
  labInputBytes = blocks[0];
  selectedStage = 'addRoundKey';
  selectedRound = trace.rounds[0].round;
  selectedKey = selectedRound;
  selectedWord = selectedKey * 4;
  labTraceRevision++;
  $('results').hidden = false;
  renderLabOutput();
  render();
  $('status').textContent = '';
  delete $('results').dataset.stale;
  $('form').querySelector('[type=submit]').classList.remove('needs-run');
}

function setLabDirection(reverse) {
  if (decrypting === reverse) return;
  pausePlayback();
  stopKeyPlayback();
  clearMotion();
  decrypting = reverse;
  trace = undefined;
  labTraceRevision++;
  copyWordRun++;
  guideStep = 0;
  $('lab-encrypt').setAttribute('aria-pressed', String(!reverse));
  $('lab-decrypt').setAttribute('aria-pressed', String(reverse));
  $('lab-message-input').hidden = reverse;
  $('lab-ciphertext-input').hidden = !reverse;
  $('lab-output-label').textContent = reverse ? 'Plaintext' : 'Ciphertext';
  $('lab-trace-title').textContent = reverse ? 'Decryption' : 'Encryption';
  $('sbox-reference').querySelector('summary').textContent = reverse ? 'Inverse S-box' : 'S-box';
  $('results').hidden = true;
  $('ciphertext').textContent = '';
  $('status').textContent = '';
  delete $('results').dataset.stale;
  $('form').querySelector('[type=submit]').classList.remove('needs-run');
  updateGuide();
}

$('form').addEventListener('submit', event => {
  event.preventDefault();
  runLab();
});

$('lab-encrypt').addEventListener('click', () => {
  if (!decrypting) return;
  setLabDirection(false);
  runLab({ reportErrors: false });
});
$('lab-decrypt').addEventListener('click', () => {
  if (decrypting) return;
  if (!decryptOpened && trace && !$('results').hasAttribute('data-stale')) {
    loadLabHex('decrypt-ciphertext', serialize(trace.ciphertext));
  }
  decryptOpened = true;
  setLabDirection(true);
  runLab({ reportErrors: false });
});

function setMode(on){$('guided').setAttribute('aria-pressed',String(on));$('free').setAttribute('aria-pressed',String(!on));$('guide').hidden=!on;updateGuide()}
function updateGuide(){
 const guide = decrypting ? decryptionGuide : encryptionGuide;
 $('guide-text').textContent=`${guideStep+1} / ${guide.length} — ${guide[guideStep]}`;
 $('guide-prev').disabled=guideStep===0;$('guide-next').disabled=guideStep===guide.length-1;
 if(!$('guide').hidden && trace){
  if (guideStep === 1) {
    selectRound(trace.rounds[0].round);
  } else if (guideStep === 2) {
    selectedKey = decrypting ? 10 : 1;
    selectedWord = selectedKey * 4;
    render();
  } else if (guideStep === 3) {
    selectedKey = trace.rounds.at(-1).round;
    selectedWord = selectedKey * 4;
    selectRound(selectedKey);
  }
 }
}
$('guided').addEventListener('click',()=>setMode(true));$('free').addEventListener('click',()=>setMode(false));$('guide-prev').addEventListener('click',()=>{guideStep--;updateGuide()});$('guide-next').addEventListener('click',()=>{guideStep++;updateGuide()});
labMode.addEventListener('change', () => {
  pausePlayback();
  $('playback').hidden = labMode.value !== 'Watch';
  renderStage();
});
playbackToggle.addEventListener('click', () => {
  if (playbackTimer) { pausePlayback(); return; }
  const last = trace.rounds.at(-1);
  if (selectedRound === last.round && selectedStage === Object.keys(last.stages).at(-1)) {
    selectedRound = trace.rounds[0].round;
    selectedStage = 'input';
    render();
  }
  showPlaybackState(true);
  playOperation();
});
$('play-speed').addEventListener('change', () => {
  if (!playbackTimer) return;
  clearTimeout(playbackTimer);
  playOperation();
});
$('play-back').addEventListener('click', () => {
  pausePlayback();
  moveOperation(-1);
});
$('play-forward').addEventListener('click', () => {
  pausePlayback();
  moveOperation(1);
});
$('play-reset').addEventListener('click', () => {
  pausePlayback();
  selectedRound = trace.rounds[0].round;
  selectedStage = 'input';
  render();
});
$('stage-select').addEventListener('change', event => {pausePlayback();selectedStage=event.target.value;renderStage();});
for (const [button, offset] of [['round-prev', -1], ['round-next', 1]]) {
  $(button).addEventListener('click', () => {
    const target = trace.rounds[labRoundIndex() + offset];
    if (target) selectRound(target.round);
  });
}
function resetLabReference() {
  if (decrypting) {
    loadLabHex('key', REFERENCE_KEY);
    loadLabHex('decrypt-ciphertext', REFERENCE_CIPHERTEXT);
    decryptOpened = true;
  } else loadHexIntoLab(REFERENCE_MESSAGE, REFERENCE_KEY);
  selectedByte = 0;
  runLab();
}
$('reset-reference').addEventListener('click', resetLabReference);
$('form').requestSubmit();

let comparison, comparisonInputs, compareRound=0, compareStage='addRoundKey';

let comparisonStale = true;
function setComparisonStale(stale) {
  comparisonStale = stale;
  if (stale) $('redacted-replay-status').textContent = 'Compare traces to update report reproducibility.';
  $('export-report').disabled = stale;
  $('export-full-report').disabled = stale;
  $('compare-inspect').setAttribute('aria-disabled', String(stale));
  $('compare-inspect-b').setAttribute('aria-disabled', String(stale));
}
function comparisonIsCurrent() {
  if (!comparison || comparisonStale) return false;
  try {
    if (['msg-a', 'key-a', 'msg-b', 'key-b'].every((id, index) =>
      serialize(parseBlock($(id).value)) === serialize(comparisonInputs[index]))) return true;
  } catch { /* Invalid current input is also stale. */ }
  setComparisonStale(true);
  $('compare-status').textContent = '';
  return false;
}
function renderComparison() {
 const [a,b]=comparison; const distances=a.rounds.map((r,i)=>hammingDistance(r.state,b.rounds[i].state));
 $('final-distance').textContent = `${hammingDistance(a.ciphertext, b.ciphertext)} / 128`;
 $('final-distance').setAttribute('aria-label', `${hammingDistance(a.ciphertext, b.ciphertext)} of 128 ciphertext bits differ`);
 if (!comparisonStale) $('redacted-replay-status').textContent = comparisonSource || currentPublicRecipe()
   ? 'This public comparison can be reproduced from the redacted report.'
   : 'The redacted report cannot reproduce this comparison because its inputs are omitted.';
 const stagesA = a.rounds[compareRound].stages;
 const stagesB = b.rounds[compareRound].stages;
 if (!(compareStage in stagesA)) compareStage = 'addRoundKey';
 $('compare-stage').replaceChildren(...Object.keys(stagesA).map(stage => new Option(STAGE_LABELS[stage], stage)));
 $('compare-stage').value = compareStage;
 const stateA = stagesA[compareStage];
 const stateB = stagesB[compareStage];
 document.querySelectorAll('.compare-round').forEach(el => el.textContent = compareRound);
 matrix($('matrix-a'), stateA, `Execution A round ${compareRound}, ${STAGE_LABELS[compareStage]}`);
 matrix($('matrix-b'), stateB, `Execution B round ${compareRound}, ${STAGE_LABELS[compareStage]}`);
 $('hex-a').textContent = serialize(stateA);
 $('hex-b').textContent = serialize(stateB);
  $('compare-stage-distance').textContent = `${hammingDistance(stateA, stateB)} / 128 bits`;
 $('stage-distance-table').caption.textContent = `Round ${compareRound} bits differing by operation`;
 $('stage-distance-table').tBodies[0].replaceChildren(...Object.entries(stagesA).map(([stage, state]) => {
   const row = document.createElement('tr');
   const operation = document.createElement('th');
   operation.scope = 'row';
   operation.textContent = STAGE_LABELS[stage];
   const count = document.createElement('td');
   count.textContent = String(hammingDistance(state, stagesB[stage]));
   row.append(operation, count);
   return row;
 }));
 const rowsA = $('matrix-a').querySelectorAll('td');
 const rowsB = $('matrix-b').querySelectorAll('td');
 rowsA.forEach((cell, index) => {
   if (cell.textContent !== rowsB[index].textContent) {
     cell.classList.add('changed-byte');
     rowsB[index].classList.add('changed-byte');
   }
 });
 selectors('compare-rounds', compareRound, '', i => { compareRound = i; renderComparison(); });
 $('distance-chart').replaceChildren(...distances.map((distance, i) => {
   const row = document.createElement('div'); row.className = 'distance-row';
   row.setAttribute('aria-label', `Round ${i}: ${distance} of 128 bits differ`);
   row.title = `Round ${i}: ${distance} / 128`;
   const label = document.createElement('span'); label.textContent = i;
   const track = document.createElement('div'); track.className = 'track';
   const bar = document.createElement('div'); bar.style.height = `${distance / 128 * 100}%`;
   track.append(bar); row.append(label, track); return row;
 }));
 $('distance-table').tBodies[0].replaceChildren(...distances.map((distance, i) => {
   const row = document.createElement('tr');
   const round = document.createElement('th');
   round.scope = 'row';
   round.textContent = String(i);
   const count = document.createElement('td');
   count.textContent = String(distance);
   row.append(round, count);
   return row;
 }));
}
let comparisonSource;
function computeComparison(bitFlip, source) {
  const values = [];
  let firstInvalid;
  for (const id of ['msg-a', 'key-a', 'msg-b', 'key-b']) {
    try {
      values.push(parseBlock($(id).value));
      $(id).removeAttribute('aria-invalid');
    } catch {
      $(id).setAttribute('aria-invalid', 'true');
      firstInvalid ??= $(id);
    }
  }
  if (firstInvalid) {
    setComparisonStale(true);
    $('compare-status').textContent = 'Each highlighted field must contain exactly 32 hexadecimal characters. The previous comparison is unchanged.';
    firstInvalid.focus();
    return;
  }
  comparisonInputs = values;
  comparison = [encryptBlock(values[0], values[1]), encryptBlock(values[2], values[3])];
  comparisonSource = source;
  compareStage = 'addRoundKey';
  compareRound = 0;
  setComparisonStale(false);
  renderComparison();
  $('comparison').hidden = false;
  $('compare-status').textContent = '';
}
const runSingle = document.createElement('button');
runSingle.type = 'button';
runSingle.className = 'secondary';
runSingle.textContent = 'Open A in Lab ↗';
$('comparison').append(runSingle);
function readExecutionA() {
  let invalid;
  const inputs = [];
  for (const id of ['msg-a', 'key-a']) {
    try { inputs.push(parseBlock($(id).value)); $(id).removeAttribute('aria-invalid'); }
    catch { $(id).setAttribute('aria-invalid', 'true'); invalid ??= $(id); }
  }
  if (invalid) {
    $('compare-status').textContent = 'Message A and key A must each contain exactly 32 hexadecimal characters.';
    invalid.focus();
    return;
  }
  return inputs;
}

let returnToExperiment;
function openExperimentInLab(inputs, round, stage, returnTarget) {
  setLabDirection(false);
  loadHexIntoLab(serialize(inputs[0]), serialize(inputs[1]));
  $('form').requestSubmit();
  selectedRound = round;
  selectedStage = stage;
  selectedKey = round;
  selectedWord = round * 4;
  render();
  returnToExperiment = returnTarget;
  const returnLink = $('return-comparison');
  returnLink.textContent = returnTarget === $('single-title') ? 'Return to single run' : 'Return to comparison';
  returnLink.hidden = false;
  navigateTo('round-label');
}
runSingle.addEventListener('click', () => {
  const inputs = readExecutionA();
  if (inputs) openExperimentInLab(inputs, 0, 'addRoundKey', runSingle);
});

let singleExecution;
let singleRound = 0;
let singleStage = 'addRoundKey';
function renderSingle() {
  const { result } = singleExecution;
  const { stages } = result.rounds[singleRound];
  if (!(singleStage in stages)) singleStage = 'addRoundKey';
  $('single-stage').replaceChildren(...Object.keys(stages).map(stage => new Option(STAGE_LABELS[stage], stage)));
  $('single-stage').value = singleStage;
  $('single-ciphertext').textContent = serialize(result.ciphertext);
  selectors('single-rounds', singleRound, 'R', round => {
    if (!singleIsCurrent()) return;
    singleRound = round;
    renderSingle();
  });
  matrix($('single-matrix'), stages[singleStage], `Round ${singleRound}, ${STAGE_LABELS[singleStage]}`);
  $('single-state').textContent = serialize(stages[singleStage]);
  $('single-key-title').textContent = `Round key K${singleRound}`;
  matrix($('single-key-matrix'), result.keys[singleRound], `Round key K${singleRound}`);
  $('single-key').textContent = serialize(result.keys[singleRound]);
}
function clearSingle() {
  singleExecution = undefined;
  $('single-run').hidden = true;
  for (const id of ['single-ciphertext', 'single-matrix', 'single-state', 'single-key-matrix', 'single-key']) {
    $(id).replaceChildren();
  }
}
function singleIsCurrent() {
  if (!singleExecution) return false;
  try {
    if (['msg-a', 'key-a'].every((id, index) => serialize(parseBlock($(id).value)) === serialize(singleExecution.inputs[index]))) return true;
  } catch { /* Treat invalid inputs as a changed execution. */ }
  clearSingle();
  $('compare-status').textContent = '';
  return false;
}
$('single-stage').addEventListener('change', event => {
  if (!singleIsCurrent()) return;
  singleStage = event.target.value;
  renderSingle();
});
$('inspect-single').addEventListener('click', () => {
  if (singleIsCurrent()) openExperimentInLab(singleExecution.inputs, singleRound, singleStage, $('single-title'));
});
$('export-single').addEventListener('click', () => {
  if (!singleIsCurrent()) return;
  const report = {
    format: 'HEXFIELD ciphertext report v1', algorithm: 'AES-128', implementation: 'hexfield-0.1.0',
    layout: 'column-major', ciphertext: serialize(singleExecution.result.ciphertext),
    explanation: 'AES-128 applies an initial AddRoundKey, nine full rounds, and a final round without MixColumns.',
  };
  downloadReport(report, 'hexfield-single-ciphertext.json');
});

function flipSelectedBit() {
  const bit = $('flip-index').valueAsNumber;
  if (!Number.isInteger(bit) || bit < 0 || bit > 127) {
    $('compare-status').textContent = 'Choose a bit index from 0 to 127.';
    $('flip-index').setAttribute('aria-invalid', 'true');
    $('flip-index').focus();
    return;
  }
  $('flip-index').removeAttribute('aria-invalid');
  const inMessage = $('flip-target').value === 'message';
  const baseId = inMessage ? 'msg-a' : 'key-a';
  const counterpart = inMessage ? 'key-a' : 'msg-a';
  let changed;
  let firstInvalid = null;
  for (const id of [baseId, counterpart]) {
    try {
      const bytes = parseBlock($(id).value);
      if (id === baseId) changed = bytes;
      $(id).removeAttribute('aria-invalid');
    } catch {
      $(id).setAttribute('aria-invalid', 'true');
      firstInvalid ??= $(id);
    }
  }
  if (firstInvalid) {
    $('compare-status').textContent = 'Enter a valid Message A and Key A first; each needs 32 hexadecimal characters.';
    firstInvalid.focus();
    return;
  }
  changed[Math.floor(bit / 8)] ^= 0x80 >> (bit % 8);
  $('msg-b').value = inMessage ? serialize(changed) : $('msg-a').value;
  $('key-b').value = inMessage ? $('key-a').value : serialize(changed);
  computeComparison({ bit, target: $('flip-target').value });
}
$('flip-bit').addEventListener('click', flipSelectedBit);
for (const id of ['msg-a', 'msg-b', 'key-a', 'key-b']) {
  $(id).addEventListener('input', () => {
    $(id).removeAttribute('aria-invalid');
    if (id === 'msg-a' || id === 'key-a') {
      clearSingle();
    }
    setComparisonStale(true);
    $('compare-status').textContent = '';
    compareSubmit.classList.add('needs-run');
  });
}
const experimentMode = $('experiment-mode');
const compareSubmit = $('compare-form').querySelector('button[type="submit"]');
const bitFlipTools = $('flip-index').closest('.bit-flip-tools');
experimentMode.addEventListener('change', () => {
  const single = experimentMode.value === 'single';
  $('execution-b').hidden = single;
  document.querySelectorAll('[data-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === experimentMode.value)));
  compareSubmit.textContent = single ? 'Run AES' : 'Compare';
  bitFlipTools.hidden = single;
  runSingle.hidden = single;
  $('single-run').hidden = !single || !singleExecution;
  if (single && singleExecution) singleIsCurrent();
  $('comparison').hidden = single || !comparison;
});
document.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => {
  experimentMode.value = button.dataset.mode;
  experimentMode.dispatchEvent(new Event('change'));
}));
$('compare-form').addEventListener('submit', event => {
  const mode = experimentMode.value;
  event.preventDefault();
  compareSubmit.classList.remove('needs-run');
  if (mode === 'compare') {
    computeComparison();
    return;
  }
  const inputs = readExecutionA();
  if (!inputs) { clearSingle(); return; }
  singleExecution = { inputs, result: encryptBlock(...inputs) };
  singleRound = 0;
  singleStage = 'addRoundKey';
  renderSingle();
  $('single-run').hidden = false;
  $('compare-status').textContent = '';
});
function clearBitError() {
  $('flip-index').removeAttribute('aria-invalid');
}
$('flip-index').addEventListener('input', clearBitError);
$('flip-target').addEventListener('change', clearBitError);
$('compare-stage').addEventListener('change', event => {
  compareStage = event.target.value;
  renderComparison();
});
for (const [index, id] of ['compare-inspect', 'compare-inspect-b'].entries()) {
  $(id).addEventListener('click', event => {
    event.preventDefault();
    if (comparisonIsCurrent()) openExperimentInLab(comparisonInputs.slice(index * 2, index * 2 + 2), compareRound, compareStage, $('comparison-title'));
  });
}
$('return-comparison').addEventListener('click', event => {
  event.preventDefault();
  $('return-comparison').hidden = true;
  const target = returnToExperiment?.closest('[hidden]') ? $('experiment-mode') : returnToExperiment;
  navigateTo('playground', target);
});
function downloadReport(report, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportComparison(includeInputs) {
  if (!comparisonIsCurrent()) return;
  if (includeInputs && !window.confirm('This report contains both messages and both AES keys in plaintext. Anyone with the file can read them. Export it?')) return;
  const [a, b] = comparison;
  const publicDemo = [
    REFERENCE_MESSAGE, REFERENCE_KEY, '01112233445566778899AABBCCDDEEFF', REFERENCE_KEY,
  ];
  const report = {
    format: 'HEXFIELD redacted comparison v2',
    algorithm: 'AES-128',
    implementation: 'hexfield-0.1.0',
    layout: 'column-major',
    comparison: comparisonInputs.every((value, index) => serialize(value) === publicDemo[index])
      ? { fixture: 'hexfield-standard-low-bit-v1' }
      : comparisonSource || currentPublicRecipe() || { fixture: null, note: 'Custom inputs, keys and state values omitted.' },
    rounds: a.rounds.map((round, i) => ({
      round: i,
      differingBits: hammingDistance(round.state, b.rounds[i].state),
      stages: Object.fromEntries(Object.entries(round.stages).map(([name, state]) =>
        [name, hammingDistance(state, b.rounds[i].stages[name])])),
    })),
  };
  if (includeInputs) {
    report.format = 'HEXFIELD comparison with inputs v1';
    report.comparison = {
      messageA: serialize(comparisonInputs[0]), keyA: serialize(comparisonInputs[1]),
      messageB: serialize(comparisonInputs[2]), keyB: serialize(comparisonInputs[3]),
    };
  }
  downloadReport(report, includeInputs ? 'hexfield-comparison-with-inputs.json' : 'hexfield-comparison-redacted.json');
}
$('export-report').addEventListener('click', () => exportComparison(false));
$('export-full-report').addEventListener('click', () => exportComparison(true));
const recipeKey = 'hexfield-public-recipes-v1';

function currentPublicRecipe() {
  if (serialize(comparisonInputs[0]) !== REFERENCE_MESSAGE || serialize(comparisonInputs[1]) !== REFERENCE_KEY) return null;
  const changed = [];
  for (let field = 0; field < 2; field++) {
    for (let bit = 0; bit < 128; bit++) {
      const index = Math.floor(bit / 8);
      if ((comparisonInputs[field][index] ^ comparisonInputs[field + 2][index]) & (0x80 >> (bit % 8))) {
        changed.push({ fixture: 'fips-197-aes128-v1', target: field === 0 ? 'message' : 'key', bit });
      }
    }
  }
  return changed.length === 1 ? changed[0] : null;
}


$('compare-form').requestSubmit();

const lessons=[
 {title:'Blocks and bytes',body:'AES-128 encrypts one 128-bit block at a time using a 128-bit key. Each block contains 16 bytes; each byte contains eight bits.',example:'A byte such as 3F has two hexadecimal digits.',question:'How many bytes are in an AES block?',choices:['8','16','32'],answer:1,explanation:'128 bits divided by 8 bits per byte gives 16 bytes.'},
 {title:'Mathematics and the state matrix',body:'AES represents each byte as eight binary bits or two hexadecimal digits. Its state holds 16 bytes in four columns, with consecutive input bytes filling each column from top to bottom.',example:'Byte index 4 appears in row 0, column 1. AddRoundKey combines matching state and key bytes using XOR.',question:'Where does byte index 4 go?',choices:['Row 1, column 0','Row 0, column 1','Row 0, column 0'],answer:1,explanation:'The position is row = index mod 4, column = floor(index / 4).'},
 {title:'AddRoundKey (Keys and XOR)',body:'AddRoundKey combines each state byte with the matching round-key byte using XOR. XOR yields 1 when two input bits differ.',example:'In binary, 1010 XOR 1100 = 0110.',question:'What is 1 XOR 1?',choices:['0','1','2'],answer:0,explanation:'Equal bits produce 0 under XOR.'},
 {title:'SubBytes',body:'SubBytes replaces each byte independently using the Rijndael S-box, a fixed nonlinear lookup table.',example:'The S-box maps 00 to 63.',question:'What does SubBytes replace?',choices:['Every byte using an S-box','Only the first column','The key with the message'],answer:0,explanation:'Each of the 16 state bytes is substituted independently.'},
 {title:'ShiftRows',body:'ShiftRows rotates each row left by its row index. The first row stays in place; the fourth row shifts by three positions.',example:'Row 1 [a,b,c,d] becomes [b,c,d,a].',question:'How many positions does row 2 shift left?',choices:['0','2','4'],answer:1,explanation:'Rows are numbered from zero, and each shifts by its index.'},
 {title:'MixColumns',body:'MixColumns combines the four bytes in each column using multiplication and addition in the AES finite field. It spreads changes within a column.',example:'The final AES encryption round omits MixColumns.',question:'Which encryption round omits MixColumns?',choices:['Round 1','Round 9','Round 10'],answer:2,explanation:'Rounds 1–9 use MixColumns; round 10 does not.'},
 {title:'Key expansion',body:'AES-128 expands the original 16-byte key into 44 four-byte words. Four consecutive words form each of the 11 round keys.',example:'K0 contains words w0 through w3.',question:'How many round keys are used for AES-128 encryption?',choices:['10','11','44'],answer:1,explanation:'K0 is used initially, followed by K1 through K10.'},
 {title:'Encryption rounds',body:'AES begins with AddRoundKey. Rounds 1–9 apply SubBytes, ShiftRows, MixColumns and AddRoundKey; round 10 leaves out MixColumns.',example:'The result of round 10 is the ciphertext block.',question:'Which operation occurs before round 1?',choices:['AddRoundKey','MixColumns','ShiftRows'],answer:0,explanation:'The initial AddRoundKey combines plaintext with K0.'},
 {title:'AES decryption',body:'AES decryption reverses each operation in reverse order. Start with K10 and finish with K0. The inverse S-box restores the original byte, and the inverse row operation rotates right.',example:'The first inverse step XORs ciphertext with K10. InvShiftRows and InvSubBytes then reverse round 10.',question:'Which operation first reverses the standard AES-128 ciphertext?',choices:['XOR with K10','InvMixColumns','XOR with K0'],answer:0,explanation:'The last forward operation is AddRoundKey with K10. XORing with K10 again undoes it.'}
];
const lessonDetails = [
  ['A hexadecimal digit represents four bits. The byte 3F combines 0011 and 1111 to give 00111111.', 'Plaintext is the input block. Ciphertext is the encrypted output. The Lab handles one 16-byte block without padding, using the same separate 16-byte key for encryption and decryption.'],
  ['For byte index i, divide i by 4. The quotient is the column and the remainder is the row. Index 13 lands in row 1, column 3.', 'XOR gives 0 for equal bits and 1 for different bits.', 'In the AES field, doubling 0x80 yields 0x100 before reduction. XOR with the AES polynomial 0x11B reduces that value to 0x1B.'],
  ['Combine bytes at the same row and column. In the reference input, state byte 11 and key byte 01 produce 10.', 'XOR the result 10 with the same key byte 01 to restore 11. XOR checks each pair of bits independently.'],
  ['Split a byte into two hex digits. For 53, row 5 and column 3 of the S-box give ED.', 'The inverse S-box takes ED back to 53. Both substitutions leave the byte position unchanged.'],
  ['Rows 0, 1, 2 and 3 rotate left by 0, 1, 2 and 3 positions respectively.', 'In row 2, [a,b,c,d] becomes [c,d,a,b]. Follow the byte a as it wraps from the first position to the third.'],
  ['The first output byte uses coefficients 02, 03, 01 and 01 on the four input bytes in order. The other rows use 01 02 03 01, 01 01 02 03 and 03 01 01 02.', 'Compute a 03 product by XORing the 02 product with the original byte. For 80, that is 1B XOR 80 = 9B. XOR all four products to get one output byte.'],
  ['At w4, transform w3 with RotWord, SubWord and Rcon, then XOR with w0. At w5, XOR w4 with w1 directly.', 'Four consecutive words form one round key. K1 contains w4 through w7.'],
  ['Initial AddRoundKey uses K0. Rounds 1–9 apply SubBytes, ShiftRows, MixColumns and AddRoundKey.', 'Round 10 uses K10 after SubBytes and ShiftRows. Start from the result of round 9 and skip MixColumns. The last key addition produces the ciphertext.'],
  ['Reverse the last operation first. XOR the ciphertext with K10, rotate the rows right, then apply the inverse S-box.', 'The inverse block operation recovers the input to the block cipher. AES-GCM separately verifies the authentication tag before releasing data.'],
];
const lessonMisconceptions = [
  'A 128-bit block is 16 bytes, not 128 bytes; the key is a separate input.',
  'AES fills the state by columns, not by rows.',
  'XOR has no carries; it is not ordinary integer addition.',
  'SubBytes changes byte values independently; it does not move their positions.',
  'ShiftRows moves existing bytes; it does not substitute their values.',
  'Field multiplication is not ordinary byte multiplication, and round 10 omits MixColumns.',
  'AES-128 uses 11 round keys: K0 plus K1 through K10.',
  'The initial AddRoundKey precedes round 1; it is not a full round.',
  'Decrypting a block is not authentication; AES-GCM verifies a tag separately.',
];
const lessonOrder = [0, 1, 3, 4, 5, 2, 6, 7, 8];
let lessonIndex = 0;
const completedLessons = new Set();
const reviewedLessons = new Set();
const practicedLessons = new Set();
const practiceAttempts = Array(lessons.length).fill(0);
const hintUses = Array(lessons.length).fill(0);
let challengeBest = 0;
let lastChallengeMisses = null;
const storageKey = 'hexfield-learning-v1';
function readTopicIndices(target, source) {
  if (!Array.isArray(source)) return;
  for (const index of source) {
    if (Number.isInteger(index) && index >= 0 && index < lessons.length) target.add(index);
  }
}
function assignWorkshopProgress(value) {
  for (const [target, source] of [[completedLessons, value.completed], [reviewedLessons, value.reviewed], [practicedLessons, value.practiced]]) {
    target.clear();
    readTopicIndices(target, source);
  }
  practiceAttempts.splice(0, practiceAttempts.length, ...value.practiceAttempts);
  hintUses.splice(0, hintUses.length, ...value.hintUses);
  challengeBest = value.challengeBest;
  lastChallengeMisses = value.lastChallengeMisses;
}
setupWorkshopBridge($('connect-workshop-sync'), {
  preferences: { key: 'hexfield-appearance', apply: workshopTheme },
  experiment: {
    key: recipeKey,
    apply() { /* Existing synced recipes are retained without a Playground editor. */ },
  },
  progress: {
    key: storageKey,
    apply(value) {
      if (value) {
        assignWorkshopProgress(workshopValue('progress', value));
        renderLesson();
        renderRemediation();
      } else resetLearningProgress();
      $('progress-status').textContent = 'Progress updated from Cloud Vault.';
    },
  },
});
try {
  const stored = JSON.parse(localStorage.getItem(storageKey) || 'null');
  if (stored && typeof stored === 'object') {
    readTopicIndices(completedLessons, stored.completed);
    readTopicIndices(reviewedLessons, stored.reviewed);
    readTopicIndices(practicedLessons, stored.practiced);
    for (const [target, values] of [[practiceAttempts, stored.practiceAttempts], [hintUses, stored.hintUses]]) {
      if (Array.isArray(values)) values.slice(0, lessons.length).forEach((value, index) => {
        if (Number.isSafeInteger(value) && value >= 0 && value <= 10000) target[index] = value;
      });
    }
    if (Number.isInteger(stored.challengeBest) && stored.challengeBest >= 0 && stored.challengeBest <= 10) {
      challengeBest = stored.challengeBest;
    }
    if (Array.isArray(stored.lastChallengeMisses) && stored.lastChallengeMisses.length <= 10 && stored.lastChallengeMisses.every(index => Number.isInteger(index) && index >= 0 && index < 10)) {
      lastChallengeMisses = [...new Set(stored.lastChallengeMisses)];
    }
  }
} catch {
  // A blocked or invalid progress store does not disable local exercises.
}
function saveProgress() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({
      completed: [...completedLessons], reviewed: [...reviewedLessons],
      practiced: [...practicedLessons], practiceAttempts, hintUses, challengeBest, lastChallengeMisses,
    }));
    $('progress-status').textContent = 'Progress saved on this device.';
  } catch {
    $('progress-status').textContent = 'Could not update local storage.';
  }
}
function resetLearningProgress() {
  completedLessons.clear();
  reviewedLessons.clear();
  practicedLessons.clear();
  practiceAttempts.fill(0);
  hintUses.fill(0);
  challengeBest = 0;
  lastChallengeMisses = null;
  answerFeedback = '';
  renderLesson();
  resetStateBuilder();
  newBinaryPractice();
  newFieldExample();
  resetShiftPractice();
  newSboxPractice();
  newInversePractice();
  newRoundOrder();
  newTraceDiagnosis();
  startFreshChallenge(false);
  renderRemediation();
}
window.addEventListener('storage', event => {
  if (event.storageArea !== localStorage) return;
  if (event.key === 'hexfield-appearance' || event.key === null) workshopTheme(event.newValue);
  if (event.key !== storageKey && event.key !== null) return;
  if (event.newValue === null) {
    resetLearningProgress();
    $('progress-status').textContent = 'Saved progress was removed in another tab.';
    return;
  }
  try {
    const value = workshopValue('progress', JSON.parse(event.newValue));
    if (!value) return;
    assignWorkshopProgress(value);
    renderLesson();
    renderRemediation();
    $('progress-status').textContent = 'Progress updated from another tab.';
  } catch { /* A malformed write in another tab leaves the current progress visible. */ }
});
$('clear-progress').addEventListener('click', () => {
  resetLearningProgress();
  try {
    localStorage.removeItem(storageKey);
    $('progress-status').textContent = 'Saved progress cleared.';
  } catch {
    $('progress-status').textContent = 'Could not clear local storage.';
  }
});
const lessonHints = [
  'Divide the block size in bits by the number of bits in one byte.',
  'The first four bytes fill column 0 from top to bottom.',
  'XOR produces 1 when its input bits differ.',
  'Consider whether the substitution is applied to positions, bytes, or keys.',
  'Rows are numbered starting at zero, and the rotation equals the row number.',
  'Compare the final round with the nine full rounds.',
  'Count the initial key and the key used in each of the ten rounds.',
  'The plaintext is combined with K0 before the first full round.',
  'Reverse the final forward operation first.',
];
$('quiz-hint').addEventListener('click', () => {
  $('hint-text').textContent = lessonHints[lessonIndex];
  hintUses[lessonIndex] = Math.min(10000, hintUses[lessonIndex] + 1);
  saveProgress();
});
function reportMastery() {
  const metrics = [[completedLessons.size, 'Checks'], [reviewedLessons.size, 'Reviewed'], [practicedLessons.size, 'Practice']];
  $('academy-score').replaceChildren(...metrics.map(([count, name]) => {
    const stat = document.createElement('div'); stat.className = 'progress-stat';
    const value = document.createElement('strong'); value.textContent = count;
    const label = document.createElement('span'); label.textContent = name;
    const meter = document.createElement('progress'); meter.max = lessons.length; meter.value = count;
    meter.setAttribute('aria-label', `${name}: ${count} / ${lessons.length}`);
    stat.append(value, label, meter); return stat;
  }));
}
const referenceTrace = encryptBlock(parseBlock(REFERENCE_MESSAGE), parseBlock(REFERENCE_KEY));
const stateBuilderBytes = parseBlock(REFERENCE_MESSAGE);
let stateBuilderPosition = 0;
const stateBuilderCells = [];
const stateBuilderTable = document.createElement('table');
const stateBuilderCaption = stateBuilderTable.createCaption();
stateBuilderCaption.textContent = 'Place the plaintext bytes in the AES state';
const stateBuilderHead = stateBuilderTable.createTHead().insertRow();
for (const label of ['Row / column', '0', '1', '2', '3']) {
  const th = document.createElement('th');
  th.scope = 'col';
  th.textContent = label;
  stateBuilderHead.append(th);
}
const stateBuilderBody = stateBuilderTable.createTBody();
for (let row = 0; row < 4; row++) {
  const tr = stateBuilderBody.insertRow();
  const th = document.createElement('th');
  th.scope = 'row';
  th.textContent = String(row);
  tr.append(th);
  for (let column = 0; column < 4; column++) {
    const td = tr.insertCell();
    const button = document.createElement('button');
    button.type = 'button';
    const cell = { row, column, button, filled: false };
    button.addEventListener('click', () => {
      if (stateBuilderPosition === 16) return;
      if (cell.filled || 4 * column + row !== stateBuilderPosition) {
        $('state-builder-next').textContent = `Row ${row}, column ${column} ${cell.filled ? 'is already filled' : 'is not the next cell'}. Try another cell. Fill down a column before moving right. Next: byte ${stateBuilderPosition}, ${hexByte(stateBuilderBytes[stateBuilderPosition])}.`;
        return;
      }
      const value = hexByte(stateBuilderBytes[stateBuilderPosition++]);
      cell.filled = true;
      button.textContent = value;
      button.setAttribute('aria-label', `Row ${row}, column ${column}, ${value}, placed`);
      if (stateBuilderPosition === 16) {
        $('state-builder-next').textContent = 'All 16 bytes are in their correct state positions.';
        practicedLessons.add(0);
        reportMastery();
        saveProgress();
      } else {
        $('state-builder-next').textContent = `Next: byte ${stateBuilderPosition}, ${hexByte(stateBuilderBytes[stateBuilderPosition])}.`;
      }
    });
    td.append(button);
    stateBuilderCells.push(cell);
  }
}
$('state-builder-grid').append(stateBuilderTable);
function resetStateBuilder() {
  stateBuilderPosition = 0;
  for (const cell of stateBuilderCells) {
    cell.filled = false;
    cell.button.textContent = '—';
    cell.button.setAttribute('aria-label', `Row ${cell.row}, column ${cell.column}, empty`);
  }
  $('state-builder-next').textContent = `Next: byte 0, ${hexByte(stateBuilderBytes[0])}.`;
}
$('state-builder-reset').addEventListener('click', resetStateBuilder);
resetStateBuilder();
let binaryItem;
let binarySolutionRevealed = false;
function newBinaryPractice() {
  binaryItem = binaryExercise(crypto.getRandomValues(new Uint8Array(1))[0]);
  binarySolutionRevealed = false;
  $('binary-question').textContent = `Convert ${binaryItem.bits} to two hexadecimal digits.`;
  $('binary-answer').value = '';
  $('binary-answer').removeAttribute('aria-invalid');
  $('binary-hint').textContent = '';
  $('binary-result').textContent = '';
}
$('binary-new').addEventListener('click', newBinaryPractice);
$('binary-answer').addEventListener('input', () => {
  $('binary-answer').removeAttribute('aria-invalid');
  $('binary-result').textContent = '';
});
$('binary-hint-button').addEventListener('click', () => {
  $('binary-hint').textContent = 'Split the byte into two groups of four bits. Convert each group separately.';
  hintUses[lessonIndex] = Math.min(10000, hintUses[lessonIndex] + 1);
  saveProgress();
});
$('binary-solution').addEventListener('click', () => {
  binarySolutionRevealed = true;
  $('binary-result').textContent = `Answer: ${binaryItem.answer}. ${binaryItem.explanation} Choose a new example to practise independently.`;
});
$('binary-practice').addEventListener('submit', event => {
  event.preventDefault();
  const input = $('binary-answer');
  const correct = input.value.trim().toUpperCase() === binaryItem.answer;
  input.setAttribute('aria-invalid', String(!correct));
  practiceAttempts[lessonIndex] = Math.min(10000, practiceAttempts[lessonIndex] + 1);
  if (correct && !binarySolutionRevealed) practicedLessons.add(lessonIndex);
  reportMastery();
  saveProgress();
  $('binary-result').textContent = correct
    ? (binarySolutionRevealed ? 'Correct, but the revealed example does not count as independent practice. ' : 'Correct. ') + binaryItem.explanation
    : 'Try again. Enter two hexadecimal digits.';
  if (!correct) input.focus();
});
newBinaryPractice();
let fieldByte = 0;
let fieldSolutionRevealed = false;
const fieldFactor = () => $('field-factor').value === '3' ? 3 : 2;
const fieldProduct = () => fieldFactor() === 3 ? MUL3[fieldByte] : MUL2[fieldByte];
function newFieldExample() {
  fieldByte = crypto.getRandomValues(new Uint8Array(1))[0];
  fieldSolutionRevealed = false;
  $('field-question').textContent = `Compute 0${fieldFactor()} × ${hexByte(fieldByte)} in the AES field. Enter two hexadecimal digits.`;
  $('field-answer').value = '';
  $('field-answer').removeAttribute('aria-invalid');
  $('field-hint').textContent = '';
  $('field-result').textContent = '';
}
function fieldExplanation() {
  const shifted = (fieldByte << 1) & 0xff;
  const doubled = fieldByte & 0x80
    ? `Shift left to ${hexByte(shifted)} and XOR 1B because the original high bit was set; 02 × ${hexByte(fieldByte)} is ${hexByte(MUL2[fieldByte])}.`
    : `Shift left to ${hexByte(shifted)}. The original high bit was clear, so no reduction is needed.`;
  return fieldFactor() === 3 ? `${doubled} Then XOR ${hexByte(MUL2[fieldByte])} with the original ${hexByte(fieldByte)} to get ${hexByte(fieldProduct())}.` : doubled;
}
$('field-new').addEventListener('click', newFieldExample);
$('field-factor').addEventListener('change', newFieldExample);
$('field-answer').addEventListener('input', () => {
  $('field-answer').removeAttribute('aria-invalid');
  $('field-result').textContent = '';
});
$('field-show-hint').addEventListener('click', () => {
  $('field-hint').textContent = 'Shift left by one bit. If the original high bit was one, XOR the low byte with 1B.' + (fieldFactor() === 3 ? ' For 03, XOR that product with the original byte.' : '');
  hintUses[lessonIndex] = Math.min(10000, hintUses[lessonIndex] + 1);
  saveProgress();
});
$('field-solution').addEventListener('click', () => {
  fieldSolutionRevealed = true;
  $('field-result').textContent = `Answer: ${hexByte(fieldProduct())}. ${fieldExplanation()}`;
});
$('field-practice').addEventListener('submit', event => {
  event.preventDefault();
  const input = $('field-answer');
  const answer = input.value.trim();
  if (!answer) {
    $('field-result').textContent = 'Enter two hexadecimal digits first.';
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    return;
  }
  const correct = answer.toUpperCase() === hexByte(fieldProduct());
  practiceAttempts[lessonIndex] = Math.min(10000, practiceAttempts[lessonIndex] + 1);
  if (correct && !fieldSolutionRevealed) practicedLessons.add(lessonIndex);
  reportMastery();
  saveProgress();
  input.setAttribute('aria-invalid', String(!correct));
  $('field-result').textContent = correct
    ? (fieldSolutionRevealed ? 'Correct, but the revealed example does not count as independent practice. ' : 'Correct. ') + fieldExplanation()
    : 'Try again. Use the hint to check the shift and reduction.';
});
newFieldExample();
let shiftSolutionRevealed = false;
const shiftControls = Array.from({ length: 4 }, (_, row) => {
  const label = document.createElement('label');
  label.textContent = `Row ${row} left rotation`;
  const select = document.createElement('select');
  select.setAttribute('aria-describedby', 'shift-hint shift-result');
  select.append(new Option('Choose positions', ''), ...[0, 1, 2, 3].map(value => new Option(String(value), String(value))));
  select.addEventListener('change', () => select.removeAttribute('aria-invalid'));
  label.append(select);
  $('shift-controls').append(label);
  return select;
});
function resetShiftPractice() {
  shiftSolutionRevealed = false;
  for (const select of shiftControls) { select.value = ''; select.removeAttribute('aria-invalid'); }
  $('shift-hint').textContent = '';
  $('shift-result').textContent = '';
  $('shift-output').replaceChildren();
}
$('shift-reset').addEventListener('click', resetShiftPractice);
$('shift-hint-button').addEventListener('click', () => {
  $('shift-hint').textContent = 'Rows are numbered from zero; each row shifts left by its own row number.';
  hintUses[4] = Math.min(10000, hintUses[4] + 1);
  saveProgress();
});
$('shift-solution').addEventListener('click', () => {
  shiftSolutionRevealed = true;
  shiftControls.forEach((select, row) => { select.value = String(row); select.removeAttribute('aria-invalid'); });
  $('shift-result').textContent = 'The rotations are 0, 1, 2 and 3 positions. Reset to try independently.';
  matrix($('shift-output'), shiftRows(stateBuilderBytes), 'Reference plaintext after ShiftRows');
});
$('shift-practice').addEventListener('submit', event => {
  event.preventDefault();
  const incorrectRows = [];
  shiftControls.forEach((select, row) => {
    const valid = select.value === String(row);
    select.setAttribute('aria-invalid', String(!valid));
    if (!valid) incorrectRows.push(row);
  });
  const correct = !incorrectRows.length;
  practiceAttempts[4] = Math.min(10000, practiceAttempts[4] + 1);
  if (correct && !shiftSolutionRevealed) practicedLessons.add(4);
  reportMastery();
  saveProgress();
  if (!correct) {
    $('shift-result').textContent = `Review the highlighted rows: ${incorrectRows.join(', ')}. Try again.`;
    $('shift-output').replaceChildren();
    shiftControls.find(select => select.getAttribute('aria-invalid') === 'true').focus();
    return;
  }
  $('shift-result').textContent = shiftSolutionRevealed
    ? 'Correct, but the revealed example does not count as independent practice.'
    : 'Correct. The reference state after these rotations is shown below.';
  matrix($('shift-output'), shiftRows(stateBuilderBytes), 'Reference plaintext after ShiftRows');
});
let sboxSolutionRevealed = false;
let sboxPracticeInputs = [];
function newSboxPractice() {
  sboxSolutionRevealed = false;
  sboxPracticeInputs = [];
  const indices = Array.from({ length: 16 }, (_, index) => index);
  const random = crypto.getRandomValues(new Uint8Array(16));
  for (let i = 15; i > 0; i--) {
    const j = random[i] % (i + 1);
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const missing = new Set(indices.slice(0, 4));
  const table = document.createElement('table');
  table.createCaption().textContent = 'SubBytes output for the reference plaintext';
  const head = table.createTHead().insertRow();
  for (const label of ['Row / column', '0', '1', '2', '3']) {
    const th = document.createElement('th'); th.scope = 'col'; th.textContent = label; head.append(th);
  }
  const body = table.createTBody();
  for (let row = 0; row < 4; row++) {
    const tr = body.insertRow();
    const th = document.createElement('th'); th.scope = 'row'; th.textContent = String(row); tr.append(th);
    for (let column = 0; column < 4; column++) {
      const index = 4 * column + row;
      const td = tr.insertCell();
      if (!missing.has(index)) { td.textContent = hexByte(SBOX[stateBuilderBytes[index]]); continue; }
      const input = document.createElement('input');
      input.maxLength = 2;
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.dataset.sourceByte = hexByte(stateBuilderBytes[index]);
      input.setAttribute('aria-label', `Row ${row}, column ${column}, original byte ${input.dataset.sourceByte}`);
      input.setAttribute('aria-describedby', 'sbox-practice-hint sbox-practice-result');
      input.addEventListener('input', () => input.removeAttribute('aria-invalid'));
      sboxPracticeInputs.push({ input, expected: hexByte(SBOX[stateBuilderBytes[index]]) });
      td.append(input);
    }
  }
  $('sbox-practice-grid').replaceChildren(table);
  $('sbox-practice-hint').textContent = '';
  $('sbox-practice-result').textContent = '';
}
$('sbox-practice-new').addEventListener('click', newSboxPractice);
$('sbox-practice-hint-button').addEventListener('click', () => {
  $('sbox-practice-hint').textContent = 'Use the original byte’s high hexadecimal digit for the S-box row and its low digit for the column.';
  hintUses[3] = Math.min(10000, hintUses[3] + 1);
  saveProgress();
});
$('sbox-practice-solution').addEventListener('click', () => {
  sboxSolutionRevealed = true;
  for (const { input, expected } of sboxPracticeInputs) { input.value = expected; input.removeAttribute('aria-invalid'); }
  $('sbox-practice-result').textContent = 'The missing outputs are shown. Choose new cells to practise independently.';
});
$('sbox-practice').addEventListener('submit', event => {
  event.preventDefault();
  let correct = true;
  for (const { input, expected } of sboxPracticeInputs) {
    const valid = input.value.trim().toUpperCase() === expected;
    input.setAttribute('aria-invalid', String(!valid));
    if (!valid) correct = false;
  }
  practiceAttempts[3] = Math.min(10000, practiceAttempts[3] + 1);
  if (correct && !sboxSolutionRevealed) practicedLessons.add(3);
  reportMastery();
  saveProgress();
  $('sbox-practice-result').textContent = correct
    ? (sboxSolutionRevealed ? 'Correct, but the revealed example does not count as independent practice.' : 'Correct. Each output uses the S-box entry for its original byte.')
    : 'Review the highlighted cells and try again.';
  if (!correct) sboxPracticeInputs.find(({ input }) => input.getAttribute('aria-invalid') === 'true').input.focus();
});
newSboxPractice();
const inversePairs = [
  ['AddRoundKey', 'AddRoundKey'], ['SubBytes', 'InvSubBytes'],
  ['ShiftRows', 'InvShiftRows'], ['MixColumns', 'InvMixColumns'],
];
let inverseExercise = inversePairs[0];
let inverseSolutionRevealed = false;
function newInversePractice() {
  inverseExercise = inversePairs[crypto.getRandomValues(new Uint8Array(1))[0] % inversePairs.length];
  inverseSolutionRevealed = false;
  $('inverse-question').textContent = `Which operation undoes ${inverseExercise[0]}?`;
  $('inverse-answer').value = '';
  $('inverse-answer').removeAttribute('aria-invalid');
  $('inverse-hint').textContent = '';
  $('inverse-result').textContent = '';
}
$('inverse-new').addEventListener('click', newInversePractice);
$('inverse-answer').addEventListener('change', () => {
  $('inverse-answer').removeAttribute('aria-invalid');
  $('inverse-result').textContent = '';
});
$('inverse-hint-button').addEventListener('click', () => {
  $('inverse-hint').textContent = 'Reverse each transformation. XOR with the same key is its own inverse.';
  hintUses[8] = Math.min(10000, hintUses[8] + 1);
  saveProgress();
});
$('inverse-solution').addEventListener('click', () => {
  inverseSolutionRevealed = true;
  $('inverse-answer').value = inverseExercise[1];
  $('inverse-answer').removeAttribute('aria-invalid');
  $('inverse-result').textContent = `${inverseExercise[1]} undoes ${inverseExercise[0]}. Choose a new example to practise independently.`;
});
$('inverse-practice').addEventListener('submit', event => {
  event.preventDefault();
  const answer = $('inverse-answer');
  const correct = answer.value === inverseExercise[1];
  answer.setAttribute('aria-invalid', String(!correct));
  practiceAttempts[8] = Math.min(10000, practiceAttempts[8] + 1);
  if (correct && !inverseSolutionRevealed) practicedLessons.add(8);
  reportMastery();
  saveProgress();
  $('inverse-result').textContent = correct
    ? (inverseSolutionRevealed ? 'Correct, but the revealed example does not count as independent practice. ' : 'Correct. ') + `${inverseExercise[1]} undoes ${inverseExercise[0]}.`
    : 'Try again. Reverse the named transformation.';
  if (!correct) answer.focus();
});
newInversePractice();
let orderExpected = [];
let orderControls = [];
let orderSolutionRevealed = false;
function newRoundOrder() {
  const finalRound = Boolean(crypto.getRandomValues(new Uint8Array(1))[0] & 1);
  orderExpected = finalRound ? ['SubBytes', 'ShiftRows', 'AddRoundKey']
    : ['SubBytes', 'ShiftRows', 'MixColumns', 'AddRoundKey'];
  orderSolutionRevealed = false;
  $('order-question').textContent = `Choose the operations in order for ${finalRound ? 'round 10' : 'a full round (1–9)'}.`;
  $('order-controls').replaceChildren();
  orderControls = orderExpected.map((_, index) => {
    const label = document.createElement('label');
    label.textContent = `Operation ${index + 1}`;
    const select = document.createElement('select');
    select.setAttribute('aria-describedby', 'order-hint order-result');
    select.append(new Option('Choose an operation', ''), ...['SubBytes', 'ShiftRows', 'MixColumns', 'AddRoundKey'].map(value => new Option(value, value)));
    select.addEventListener('change', () => select.removeAttribute('aria-invalid'));
    label.append(select);
    $('order-controls').append(label);
    return select;
  });
  $('order-hint').textContent = '';
  $('order-result').textContent = '';
}
$('order-new').addEventListener('click', newRoundOrder);
$('order-hint-button').addEventListener('click', () => {
  $('order-hint').textContent = 'Begin with byte substitution and row shifting. The final round omits column mixing; each round ends by combining its key.';
  hintUses[7] = Math.min(10000, hintUses[7] + 1);
  saveProgress();
});
$('order-solution').addEventListener('click', () => {
  orderSolutionRevealed = true;
  orderControls.forEach((select, index) => { select.value = orderExpected[index]; select.removeAttribute('aria-invalid'); });
  $('order-result').textContent = `The order is ${orderExpected.join(' → ')}. Choose a new example to practise independently.`;
});
$('order-practice').addEventListener('submit', event => {
  event.preventDefault();
  const incorrectPositions = [];
  orderControls.forEach((select, index) => {
    const valid = select.value === orderExpected[index];
    select.setAttribute('aria-invalid', String(!valid));
    if (!valid) incorrectPositions.push(index + 1);
  });
  const correct = !incorrectPositions.length;
  practiceAttempts[7] = Math.min(10000, practiceAttempts[7] + 1);
  if (correct && !orderSolutionRevealed) practicedLessons.add(7);
  reportMastery();
  saveProgress();
  $('order-result').textContent = correct
    ? (orderSolutionRevealed ? 'Correct, but the revealed example does not count as independent practice.' : `Correct. The order is ${orderExpected.join(' → ')}.`)
    : `Review the highlighted positions: ${incorrectPositions.join(', ')}. Try again.`;
  if (!correct) orderControls.find(select => select.getAttribute('aria-invalid') === 'true').focus();
});
newRoundOrder();
let diagnosisIndex = 0;
let diagnosisSolutionRevealed = false;
function newTraceDiagnosis() {
  const random = crypto.getRandomValues(new Uint8Array(2));
  diagnosisIndex = random[0] % 16;
  const expected = referenceTrace.rounds[1].state;
  const submitted = expected.slice();
  submitted[diagnosisIndex] ^= 1 << (random[1] % 8);
  diagnosisSolutionRevealed = false;
  $('diagnosis-expected').textContent = serialize(expected);
  $('diagnosis-submitted').textContent = serialize(submitted);
  $('diagnosis-answer').value = '';
  $('diagnosis-answer').removeAttribute('aria-invalid');
  $('diagnosis-hint').textContent = '';
  $('diagnosis-result').textContent = '';
}
$('diagnosis-new').addEventListener('click', newTraceDiagnosis);
$('diagnosis-answer').addEventListener('input', () => $('diagnosis-answer').removeAttribute('aria-invalid'));
$('diagnosis-hint-button').addEventListener('click', () => {
  $('diagnosis-hint').textContent = 'Group each state into pairs of hexadecimal digits, then compare the pairs from index zero.';
  hintUses[7] = Math.min(10000, hintUses[7] + 1);
  saveProgress();
});
$('diagnosis-solution').addEventListener('click', () => {
  diagnosisSolutionRevealed = true;
  $('diagnosis-answer').value = String(diagnosisIndex);
  $('diagnosis-answer').removeAttribute('aria-invalid');
  $('diagnosis-result').textContent = `Byte ${diagnosisIndex} differs. Choose a new example to practise independently.`;
});
$('diagnosis-practice').addEventListener('submit', event => {
  event.preventDefault();
  const input = $('diagnosis-answer');
  const correct = input.value !== '' && input.valueAsNumber === diagnosisIndex;
  input.setAttribute('aria-invalid', String(!correct));
  practiceAttempts[7] = Math.min(10000, practiceAttempts[7] + 1);
  if (correct && !diagnosisSolutionRevealed) practicedLessons.add(7);
  reportMastery();
  saveProgress();
  $('diagnosis-result').textContent = correct
    ? (diagnosisSolutionRevealed ? 'Correct, but the revealed example does not count as independent practice.' : `Correct. Byte ${diagnosisIndex} differs.`)
    : 'Try again. Compare two hexadecimal digits per byte.';
  if (!correct) input.focus();
});
newTraceDiagnosis();
const practice = [
  ['In the standard message, which byte is at row 2, column 3?', 'EE', 'Byte index 4 × 3 + 2 is 14, which is EE.'],
  ['Which column contains byte index 10? Enter a number from 0 to 3.', '2', 'The column is floor(10 / 4), or 2.'],
  ['Compute 5F XOR D6 as two hexadecimal digits.', '89', 'The XOR result is 89.'],
  ['Find S-box input 53. Enter the resulting two hex digits.', 'ED', 'The high nibble 5 selects the row, and 3 selects the column.'],
  ['Row 1 is 11 55 99 DD. Which byte occupies column 0 after ShiftRows?', '55', 'Row 1 shifts left one position.'],
  ['Apply MixColumns to DB 13 53 45. Enter the first result byte.', '8E', '02×DB XOR 03×13 XOR 53 XOR 45 gives 8E in the AES field.'],
  ['For the standard reference key, enter the first word of K1.', 'D6AA74FD', 'Rotate and substitute w3, XOR Rcon, then XOR w0.'],
  ['Which operation is omitted from AES-128 encryption round 10?', 'mixcolumns', 'The final round omits MixColumns.'],
  ['Which round key is applied first when decrypting AES-128?', 'k10', 'Decryption starts by undoing the final AddRoundKey with K10.'],
];
let generatedPractice;
let practiceSolutionRevealed = false;
let practiceHintOverride = '';
const xorPractice = document.createElement('button');
xorPractice.type = 'button';
xorPractice.className = 'secondary';
xorPractice.textContent = 'New XOR example';
$('practice-form').append(xorPractice);
const practiceHints = [
  'The state fills down each column before moving to the next column.',
  'The byte index is four times the column number plus the row number.',
  'Compare each pair of bits: equal bits give zero and different bits give one.',
  'The high hexadecimal digit selects the S-box row; the low digit selects its column.',
  'Rotate the whole row left by its row number, then read the requested column.',
  'Multiply the column by the first row of AES MixColumns coefficients and XOR the field products.',
  'Combine the word four positions earlier with the previous word; every fourth word also uses RotWord, SubWord and Rcon.',
  'Compare the operations in the last round with the earlier rounds, and the round number with its key number.',
  'Decryption reverses encryption, using the same round key to undo each XOR.',
];
function newGeneratedPractice() {
  generatedPractice = generatedExercise(lessonIndex, crypto.getRandomValues(new Uint8Array(16)));
  practiceHintOverride = '';
  practiceSolutionRevealed = false;
  $('practice-question').textContent = generatedPractice.question;
  $('practice-answer').value = '';
  $('practice-answer').removeAttribute('aria-invalid');
  $('practice-result').textContent = '';
  $('practice-hint-text').textContent = '';
}
$('new-practice').addEventListener('click', newGeneratedPractice);
xorPractice.addEventListener('click', () => {
  generatedPractice = generatedExercise(2, crypto.getRandomValues(new Uint8Array(16)));
  practiceHintOverride = 'Compare each pair of bits: equal bits give zero and different bits give one.';
  practiceSolutionRevealed = false;
  $('practice-question').textContent = generatedPractice.question;
  $('practice-answer').value = '';
  $('practice-answer').removeAttribute('aria-invalid');
  $('practice-result').textContent = '';
  $('practice-hint-text').textContent = '';
  $('practice-answer').focus();
});
$('practice-answer').addEventListener('input', () => {
  $('practice-answer').removeAttribute('aria-invalid');
  $('practice-result').textContent = '';
});
$('practice-hint').addEventListener('click', () => {
  $('practice-hint-text').textContent = practiceHintOverride || practiceHints[lessonIndex];
  hintUses[lessonIndex] = Math.min(10000, hintUses[lessonIndex] + 1);
  saveProgress();
});
$('practice-solution').addEventListener('click', () => {
  practiceSolutionRevealed = true;
  const [, fixedAnswer, fixedExplanation] = practice[lessonIndex];
  const answer = generatedPractice?.answer ?? fixedAnswer;
  const explanation = generatedPractice?.explanation ?? fixedExplanation;
  $('practice-result').textContent = `Answer: ${answer}. ${explanation}`;
});
$('practice-form').addEventListener('submit', event => {
  event.preventDefault();
  let [, expected, explanation] = practice[lessonIndex];
  if (generatedPractice) {
    expected = generatedPractice.answer;
    explanation = generatedPractice.explanation;
  }
  const answer = $('practice-answer').value.trim().toLowerCase();
  if (!answer) {
    $('practice-result').textContent = 'Enter an answer first.';
    $('practice-answer').setAttribute('aria-invalid', 'true');
    $('practice-answer').focus();
    return;
  }
  const correct = answer === expected.toLowerCase();
  practiceAttempts[lessonIndex] = Math.min(10000, practiceAttempts[lessonIndex] + 1);
  if (correct && !practiceSolutionRevealed) practicedLessons.add(lessonIndex);
  reportMastery();
  saveProgress();
  $('practice-answer').setAttribute('aria-invalid', String(!correct));
  $('practice-result').textContent = correct ? (practiceSolutionRevealed ? 'Correct, but this example does not count towards practice because its solution was revealed. Choose a new example to practise independently. ' : 'Correct. ') + explanation : 'Try again. Review the lesson and hint.';
});
const inverseTrace = decryptBlock(referenceTrace.ciphertext, parseBlock(REFERENCE_KEY));
const inverseStep = $('inverse-step');
inverseStep.replaceChildren(...inverseTrace.steps.map(({ round, operation }, index) =>
  new Option(`Undo round ${round} · ${operation}`, String(index))));
function showInverseStep() {
  const { round, operation, state } = inverseTrace.steps[Number(inverseStep.value)];
  matrix($('inverse-matrix'), state, `After ${operation} for round ${round}`);
}
inverseStep.addEventListener('change', showInverseStep);
$('round-trip').addEventListener('click', () => {
  const recovered = serialize(inverseTrace.plaintext);
  $('round-trip-result').textContent = recovered === REFERENCE_MESSAGE
    ? `Round trip passed. Recovered ${recovered}.`
    : 'Round trip failed.';
});
const labStages = ['input', 'addRoundKey', 'addRoundKey', 'subBytes', 'shiftRows',
  'mixColumns', 'addRoundKey', 'addRoundKey', 'addRoundKey'];
const labRounds = [0, 0, 0, 1, 1, 1, 1, 10, 10];
const lessonRound = $('lesson-round');
lessonRound.replaceChildren(...referenceTrace.rounds.map(({ round }) =>
  new Option(round === 0 ? 'Round 0 · initial key addition' : round === 10 ? 'Round 10 · final round' : `Round ${round}`, String(round))));
let lessonPart = 'learn';
let answerFeedback = '';

function renderLessonExample() {
  if (lessonIndex === 8) return;
  const operation = labStages[lessonIndex];
  const round = lessonIndex === 7 ? Number(lessonRound.value) : labRounds[lessonIndex];
  const state = lessonIndex === 6 ? referenceTrace.keys[1]
    : operation === 'input' ? parseBlock(REFERENCE_MESSAGE) : referenceTrace.rounds[round].stages[operation];
  const label = lessonIndex === 6 ? 'Expanded K1' : `Round ${round} / ${STAGE_LABELS[operation]}`;
  $('lesson-computed').textContent = `${label} for the standard example: ${serialize(state)}`;
  matrix($('lesson-matrix'), state, label);
}
lessonRound.addEventListener('change', renderLessonExample);

function renderLessonPart() {
  const parts = ['learn', 'watch', 'try', 'review'];
  for (const step of $('lesson-stages').querySelectorAll('[data-part]')) {
    step.classList.toggle('current', step.dataset.part === lessonPart);
    step.classList.toggle('done', parts.indexOf(step.dataset.part) < parts.indexOf(lessonPart));
    if (step.dataset.part === lessonPart) step.setAttribute('aria-current', 'step');
    else step.removeAttribute('aria-current');
  }
  $('lesson-previous').disabled = lessonPart === 'learn' && lessonOrder.indexOf(lessonIndex) === 0;
  $('lesson-body').hidden = lessonPart !== 'learn';
  $('lesson-detail').hidden = lessonPart !== 'learn';
  $('lesson-watch').hidden = lessonPart !== 'watch';
  $('quiz').hidden = lessonPart !== 'try';
  $('practice-form').hidden = lessonPart !== 'try';
  xorPractice.hidden = lessonIndex !== 1;
  $('state-builder').hidden = lessonPart !== 'try' || lessonIndex !== 0;
  $('binary-practice').hidden = lessonPart !== 'try' || ![0, 1].includes(lessonIndex);
  $('field-practice').hidden = lessonPart !== 'try' || ![1, 5].includes(lessonIndex);
  $('shift-practice').hidden = lessonPart !== 'try' || lessonIndex !== 4;
  $('sbox-practice').hidden = lessonPart !== 'try' || lessonIndex !== 3;
  $('inverse-practice').hidden = lessonPart !== 'try' || lessonIndex !== 8;
  $('order-practice').hidden = lessonPart !== 'try' || lessonIndex !== 7;
  $('diagnosis-practice').hidden = lessonPart !== 'try' || lessonIndex !== 7;
  $('lesson-review').hidden = lessonPart !== 'review';
  $('lesson-review-practice').hidden = lessonPart !== 'review';
  const lessonPosition = lessonOrder.indexOf(lessonIndex);
  $('lesson-next').hidden = false;
  $('lesson-challenge').hidden = true;
  $('lesson-next').textContent = lessonPart === 'review' && lessonPosition === lessonOrder.length - 1 ? 'Challenge →' : 'Next →';
  $('lesson-review').textContent = completedLessons.has(lessonIndex) ? '✓ Topic complete' : 'Ready to practice?';
}

function renderLesson() {
  reportMastery();
  const lesson = lessons[lessonIndex];
  $('lesson-list').replaceChildren(...lessonOrder.map((i, position) => {
    const entry = lessons[i];
    const button = document.createElement('button');
    button.type = 'button';
    const number = document.createElement('span'); number.className = 'lesson-index'; number.textContent = String(position + 1).padStart(2, '0');
    const title = document.createElement('span'); title.className = 'lesson-name'; title.textContent = entry.title;
    const check = document.createElement('span'); check.className = 'lesson-completed'; check.textContent = completedLessons.has(i) ? '✓' : '';
    button.append(number, title, check);
    button.setAttribute('aria-label', entry.title);
    button.dataset.lessonIndex = String(i);
    button.setAttribute('aria-pressed', String(i === lessonIndex));
    button.addEventListener('click', () => {
      lessonIndex = i;
      lessonPart = 'learn';
      answerFeedback = '';
      renderLesson();
      $('lesson-list').querySelector(`[data-lesson-index="${i}"]`).focus();
    });
    return button;
  }));
  $('lesson-number').textContent = '';
  $('lesson-title').textContent = lesson.title;
  $('lesson-body').textContent = lesson.body;
  $('lesson-detail').open = false;
  $('lesson-detail-content').replaceChildren(...lessonDetails[lessonIndex].map(text => {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    return paragraph;
  }));
  const misconception = document.createElement('p');
  misconception.textContent = 'Common misconception: ' + lessonMisconceptions[lessonIndex];
  $('lesson-detail-content').append(misconception);
  $('lesson-example').textContent = lesson.example;
  $('lesson-round-picker').hidden = lessonIndex !== 7;
  lessonRound.value = '10';
  $('inverse-lesson').hidden = lessonIndex !== 8;
  $('lesson-lab').hidden = false;
  $('lesson-lab').textContent = lessonIndex === 8 ? 'Open reference decryption in Lab' : 'Inspect in Lab';
  $('lesson-computed').hidden = lessonIndex === 8;
  $('lesson-matrix').hidden = lessonIndex === 8;
  if (lessonIndex === 8) {
    inverseStep.selectedIndex = 0;
    showInverseStep();
    $('round-trip-result').textContent = '';
  }
  renderLessonExample();
  $('quiz-question').textContent = lesson.question;
  $('quiz-answers').replaceChildren(...lesson.choices.map((choice, i) => {
    const label = document.createElement('label');
    label.className = 'quiz-choice';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'answer';
    input.value = String(i);
    label.append(input, document.createTextNode(choice));
    return label;
  }));
  $('quiz-result').textContent = '';
  $('hint-text').textContent = '';
  $('practice-question').textContent = practice[lessonIndex][0];
  generatedPractice = undefined;
  practiceHintOverride = '';
  practiceSolutionRevealed = false;
  $('new-practice').hidden = false;
  $('practice-answer').value = '';
  $('practice-answer').removeAttribute('aria-invalid');
  $('practice-result').textContent = '';
  $('practice-hint-text').textContent = '';
  renderLessonPart();
}
$('lesson-review-practice').addEventListener('click', () => {
  lessonPart = 'try';
  renderLessonPart();
  $('quiz').querySelector('input[name="answer"]').focus();
});
function advanceLesson(direction) {
  const parts = ['learn', 'watch', 'try', 'review'];
  const next = parts.indexOf(lessonPart) + direction;
  const position = lessonOrder.indexOf(lessonIndex);
  if (next >= 0 && next < parts.length) {
    lessonPart = parts[next];
    if (lessonPart === 'review') { reviewedLessons.add(lessonIndex); reportMastery(); saveProgress(); }
    renderLessonPart();
  } else if (position + direction >= 0 && position + direction < lessonOrder.length) {
    lessonIndex = lessonOrder[position + direction];
    lessonPart = direction > 0 ? 'learn' : 'review';
    answerFeedback = '';
    renderLesson();
  } else if (direction > 0) {
    const heading = $('mastery-challenge').querySelector('h3');
    heading.tabIndex = -1;
    navigateTo('mastery-challenge', heading);
  }
}
$('lesson-next').addEventListener('click', () => advanceLesson(1));
$('lesson-previous').addEventListener('click', () => advanceLesson(-1));
$('lesson-challenge').addEventListener('click', event => {
  event.preventDefault();
  const heading = $('mastery-challenge').querySelector('h3');
  navigateTo('mastery-challenge', heading);
});
let savedLabView;
function openLessonFromLab(topic) {
  pausePlayback();
  savedLabView = { run: labTraceRevision, round: selectedRound, stage: selectedStage,
    byte: selectedByte, key: selectedKey, word: selectedWord, mode: labMode.value };
  lessonIndex = topic;
  lessonPart = 'try';
  answerFeedback = '';
  renderLesson();
  $('lesson-return-lab').hidden = false;
  navigateTo('academy', $('lesson-title'));
}
$('lab-try-concept').addEventListener('click', event => {
  event.preventDefault();
  const topicForStage = { input: 1, subBytes: 3, shiftRows: 4, mixColumns: 5, addRoundKey: 2 };
  openLessonFromLab(decrypting ? 8 : topicForStage[selectedStage]);
});
$('lab-try-keys').addEventListener('click', event => {
  event.preventDefault();
  openLessonFromLab(6);
});
$('lesson-return-lab').addEventListener('click', event => {
  if (!savedLabView) return;
  event.preventDefault();
  pausePlayback();
  if (savedLabView.run === labTraceRevision) {
    selectedRound = savedLabView.round;
    selectedStage = savedLabView.stage;
    selectedByte = savedLabView.byte;
    selectedKey = savedLabView.key;
    selectedWord = savedLabView.word;
    labMode.value = savedLabView.mode;
    $('playback').hidden = labMode.value !== 'Watch';
    render();
  } else {
    $('status').textContent = 'The trace changed while you were learning. Showing the current trace.';
  }
  savedLabView = undefined;
  $('lesson-return-lab').hidden = true;
  navigateTo('round-label');
});
$('lesson-lab').addEventListener('click', () => {
  if (lessonIndex === 8) {
    setLabDirection(true);
    resetLabReference();
    const step = inverseTrace.steps[Number(inverseStep.value)];
    selectedRound = step.round;
    selectedStage = INVERSE_STAGES[step.operation];
    selectedKey = step.round;
    selectedWord = step.round * 4;
    render();
    return;
  }
  if (decrypting) {
    setLabDirection(false);
    runLab({ reportErrors: false });
  }
  if (!trace) return;
  if (serialize(labInputBytes) !== REFERENCE_MESSAGE || serialize(trace.keys[0]) !== REFERENCE_KEY) {
    $('status').textContent = 'Showing your computed trace. Select Reset reference to match the lesson example.';
  }
  pausePlayback();
  selectedRound = lessonIndex === 7 ? Number(lessonRound.value) : labRounds[lessonIndex];
  selectedStage = labStages[lessonIndex];
  if (lessonIndex === 6) { selectedKey = 1; selectedWord = 4; }
  render();
});
$('quiz').addEventListener('submit', event => {
  event.preventDefault();
  const selected = $('quiz').querySelector('input[name="answer"]:checked');
  if (!selected) {
    $('quiz-result').textContent = 'Choose an answer first.';
    return;
  }
  const lesson = lessons[lessonIndex];
  const correct = Number(selected.value) === lesson.answer;
  if (correct) {
    completedLessons.add(lessonIndex);
    reportMastery();
    saveProgress();
    const button = $('lesson-list').querySelector(`[data-lesson-index="${lessonIndex}"]`);
    button.querySelector('.lesson-completed').textContent = '✓';
  }
  answerFeedback = (correct ? 'Correct. ' : 'Try again. ') + lesson.explanation;
  $('quiz-result').textContent = answerFeedback;
});
renderLesson();
let offlineRegistrationFailed = false;
if ('serviceWorker' in navigator) navigator.serviceWorker.register(appBasePath + 'sw.js').catch(() => {
  offlineRegistrationFailed = true;
  showConnectivity();
});
document.querySelector('.mobile-nav details').addEventListener('keydown', event => {
  if (event.key === 'Escape' && event.currentTarget.open) {
    event.preventDefault();
    event.currentTarget.open = false;
    event.currentTarget.querySelector('summary').focus();
  }
});
let connectedAddress;
window.addEventListener('hexfield:navigation', ({ detail }) => {
  if (detail.path !== '/connected') {
    connectedAddress = undefined;
    return;
  }
  const address = location.href;
  if (connectedAddress === address) return;
  connectedAddress = address;
  if (PILOT_ORIGIN !== location.origin) {
    if (PILOT_ORIGIN) location.replace(PILOT_ORIGIN + '/connected' + location.search + location.hash);
    else $('connected-status').textContent = 'Connected is unavailable in the offline Workshop.';
    return;
  }
  void import(appBasePath + 'connected/client.mjs').then(module => {
    if (location.href === address) return module.activateConnected();
  }).catch(() => {
    if (location.href !== address) return;
    connectedAddress = undefined;
    $('connected-status').textContent = 'Connected is unavailable. Check your connection and try again.';
  });
});
initializeNavigation(path => {
  if (path !== '/lab') { pausePlayback(); stopKeyPlayback(); clearMotion(); }
  else requestAnimationFrame(renderStage);
});

let connectivityCheck = 0;
async function showConnectivity() {
  const run = ++connectivityCheck;
  const connection = navigator.onLine ? 'Online' : 'Offline';
  const output = $('connectivity');
  if (!navigator.serviceWorker || (offlineRegistrationFailed && !navigator.serviceWorker.controller)) {
    output.textContent = `${connection}. Offline support is unavailable. Sync is not configured.`;
    return;
  }
  if (!navigator.serviceWorker?.controller) {
    output.textContent = `${connection}. Offline app still preparing. Sync is not configured.`;
    return;
  }
  output.textContent = `${connection}. Checking offline availability. Sync is not configured.`;
  try {
    // Keep this cache name and shell list aligned with the service worker.
    const names = await caches.keys();
    const cacheName = 'hexfield-shell-v61' + (appBasePath === '/' ? '' : ':' + appBasePath);
    if (!names.includes(cacheName)) throw new Error('Shell cache missing');
    const cache = await caches.open(cacheName);
    const required = ['', 'index.html', 'style.css', 'src/app.js', 'src/navigation.js', 'src/exercises.js', 'src/aes.js', 'src/aesx-draft.js', 'src/protect-preview.js'].map(path => appBasePath + path);
    const cached = await Promise.all(required.map(path => cache.match(new URL(path, location.origin).href)));
    if (run !== connectivityCheck) return;
    output.textContent = `${connection}. ${cached.every(Boolean) ? 'Offline app available.' : 'Offline app not ready; cached resources are missing.'} Sync is not configured.`;
  } catch {
    if (run === connectivityCheck) output.textContent = `${connection}. Offline app availability could not be verified. Sync is not configured.`;
  }
}
for (const event of ['online', 'offline']) window.addEventListener(event, showConnectivity);
navigator.serviceWorker?.addEventListener('controllerchange', showConnectivity);
showConnectivity();


const referenceChallenge = [
  ['State layout', 'Which plaintext byte is at zero-based row 2, column 3?', 'EE', 'Count to byte index 4 × 3 + 2 = 14.'],
  ['Key expansion', 'What is the first word of K1? Enter eight hex digits.', 'D6AA74FD', 'Rotate and substitute 0C0D0E0F, XOR round constant 01 into its first byte, then XOR w0.'],
  ['SubBytes', 'What does the S-box return for input 53?', 'ED', 'Read row 5 and column 3 of the S-box.'],
  ['ShiftRows', 'After ShiftRows, which byte from row 1 (11 55 99 DD) occupies column 0?', '55', 'Row 1 shifts left by one position.'],
  ['MixColumns', 'What is the first output byte for the column DB 13 53 45?', '8E', 'Compute 02×DB, 03×13, 53 and 45 in the AES field, then XOR them.'],
  ['AddRoundKey', 'What is 5F XOR D6?', '89', 'XOR sets each bit where the input bits differ.'],
  ['Round order', 'Which operation is absent from round 10?', 'MixColumns', 'The final round substitutes and shifts bytes, then applies K10.'],
  ['Trace diagnosis', 'The reference round 1 starts at 89D810E8. A submitted trace starts at 88D810E8. What is the correct first byte?', '89', 'Compare the first two hex digits, which encode byte 0.'],
  ['Ciphertext verification', 'The published ciphertext for the standard example is 69C4E0D86A7B0430D8CDB78070B4C55A. Does the ciphertext in Lab match when you run the standard example? Enter yes or no.', 'yes', 'Compare all 32 hexadecimal digits against the expected reference.'],
  ['Authentication', 'When may Receive display package plaintext? Enter after or before authentication.', 'after', 'The tag must verify before content is released.'],
];
let challenge = referenceChallenge.map(item => [...item]);
let challengeScored = false;
let challengeFields = [];
let challengePosition = 0;
function showChallengeQuestion() {
  const rows = [...$('challenge-questions').children];
  rows.forEach((row, index) => { row.hidden = index !== challengePosition; });
  $('challenge-position').textContent = `${challengePosition + 1} / ${challenge.length}`;
  $('challenge-previous').disabled = challengePosition === 0;
  $('challenge-next').hidden = challengePosition === challenge.length - 1;
  $('score-challenge').hidden = challengePosition !== challenge.length - 1 || challengeScored;
  $('challenge-progress').replaceChildren(...rows.map((row, index) => {
    const step = document.createElement('span');
    step.classList.toggle('active', index === challengePosition);
    step.classList.toggle('answered', !!row.querySelector('input').value.trim());
    return step;
  }));
}
$('challenge-previous').addEventListener('click', () => { challengePosition--; showChallengeQuestion(); });
$('challenge-next').addEventListener('click', () => { challengePosition++; showChallengeQuestion(); });
const challengeHints = [
  'State bytes fill each column from top to bottom.',
  'Use the previous word and the word four positions earlier; every fourth word also needs RotWord, SubWord and Rcon.',
  'Use the high hexadecimal digit as the S-box row and the low digit as the column.',
  'Shift each row left by its row number.',
  'Use the first row of MixColumns coefficients and XOR the finite-field products.',
  'Equal bits produce zero; different bits produce one.',
  'Compare the final round with earlier rounds, and relate round numbers to round-key numbers.',
  'Each byte is represented by two consecutive hexadecimal digits.',
  'Compare all 16 bytes, including any at the end of the value.',
  'Consider whether the authentication tag has been verified successfully.',
];
function renderChallenge() {
 $('challenge-questions').replaceChildren();
 challengeFields = challenge.map(([skill, prompt], index) => {
  const row = document.createElement('div');
  const label = document.createElement('label');
  const input = document.createElement('input');
  const feedback = document.createElement('p');
  const hint = document.createElement('p');
  const hintButton = document.createElement('button');
  input.type = 'text';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.maxLength = 48;
  feedback.id = 'challenge-feedback-' + index;
  hint.id = 'challenge-hint-' + index;
  hint.setAttribute('role', 'status');
  hintButton.type = 'button';
  hintButton.className = 'secondary';
  hintButton.textContent = '?';
  hintButton.classList.add('hint-button');
  hintButton.setAttribute('aria-label', `Hint for question ${index + 1}`);
  hintButton.title = 'Hint';
  hintButton.addEventListener('click', () => {
    hint.textContent = challengeHints[index];
    const lesson = challengeLessons[index];
    if (lesson !== null) {
      hintUses[lesson] = Math.min(10000, hintUses[lesson] + 1);
      saveProgress();
    }
  });
  input.setAttribute('aria-describedby', `${hint.id} ${feedback.id}`);
  const topic = document.createElement('h4'); topic.textContent = skill;
  row.append(topic);
  label.append(prompt, input);
  row.append(label, hintButton, hint, feedback);
  $('challenge-questions').append(row);
  return { input, feedback };
 });
 challengePosition = 0;
 showChallengeQuestion();
}
renderChallenge();
const challengeLessons = [1, 6, 3, 4, 5, 2, 7, 7, 7, null];
function renderRemediation() {
  const container = $('academy-remediation');
  container.replaceChildren();
  if (!lastChallengeMisses?.length) return;
  const description = document.createElement('p');
  description.textContent = 'Review';
  container.append(description);
  const topics = [...new Set(lastChallengeMisses.map(index => challengeLessons[index]))];
  for (const topic of topics) {
    const link = document.createElement('a');
    link.href = pageLink(topic === null ? 'authentication-help' : 'academy');
    link.className = 'remediation-link';
    link.textContent = topic === null ? 'Review authenticated decryption' : `Practise ${lessons[topic].title}`;
    link.addEventListener('click', event => {
      event.preventDefault();
      if (topic === null) {
        $('authentication-help').open = true;
        navigateTo('authentication-help', $('authentication-help').querySelector('summary'));
        return;
      }
      lessonIndex = topic;
      lessonPart = 'try';
      answerFeedback = '';
      renderLesson();
      $('lesson-title').setAttribute('tabindex', '-1');
      $('lesson-title').focus();
    });
    container.append(link);
  }
}
renderRemediation();
function startFreshChallenge(focus = true) {
  const topics = [1, 6, 3, 4, 5, 2];
  challenge = referenceChallenge.map(item => [...item]);
  topics.forEach((topic, index) => {
    const item = generatedExercise(topic, crypto.getRandomValues(new Uint8Array(16)));
    challenge[index] = [referenceChallenge[index][0], item.question, item.answer, item.explanation];
  });
  const random = crypto.getRandomValues(new Uint8Array(3));
  if (random[1] & 1) {
    challenge[9] = ['Authentication', 'If package authentication fails, may Receive display the plaintext? Enter yes or no.', 'no', 'A failed tag must never release decrypted content.'];
  }
  const expectedState = referenceTrace.rounds[1].state;
  const byteIndex = random[0] % 16;
  const observedState = expectedState.slice();
  observedState[byteIndex] ^= 1 << (random[1] % 8);
  challenge[7] = ['Trace diagnosis', `Expected round 1 state: ${serialize(expectedState)}. A submitted state is ${serialize(observedState)}. What is the correct byte at zero-based index ${byteIndex}?`, hexByte(expectedState[byteIndex]), `Each byte occupies two hexadecimal digits. Byte ${byteIndex} is ${hexByte(expectedState[byteIndex])}.`];
  const expectedCiphertext = referenceTrace.ciphertext;
  const candidate = expectedCiphertext.slice();
  if (random[2] & 1) candidate[random[0] % 16] ^= 1 << (random[1] % 8);
  const matches = serialize(candidate) === serialize(expectedCiphertext);
  challenge[8] = ['Ciphertext verification', `Expected ciphertext: ${serialize(expectedCiphertext)}. Candidate ciphertext: ${serialize(candidate)}. Do they match exactly? Enter yes or no.`, matches ? 'yes' : 'no', 'Compare all 16 bytes, not only the first few digits.'];
  challengeScored = false;
  $('score-challenge').disabled = false;
  $('challenge-score').textContent = '';
  renderChallenge();
  if (focus) challengeFields[0].input.focus();
}
$('new-challenge').addEventListener('click', () => startFreshChallenge());
$('challenge-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!challengeScored && challengePosition < challenge.length - 1) {
    challengePosition++;
    showChallengeQuestion();
    challengeFields[challengePosition].input.focus();
    return;
  }
  if (challengeScored) return;
  challengeScored = true;
  $('score-challenge').disabled = true;
  let score = 0;
  const missed = [];
  challengeFields.forEach(({ input, feedback }, index) => {
    const [, , answer, explanation] = challenge[index];
    const correct = input.value.trim().toLowerCase() === answer.toLowerCase();
    if (correct) score++;
    else missed.push(index);
    input.setAttribute('aria-invalid', String(!correct));
    feedback.replaceChildren(document.createTextNode((correct ? 'Correct. ' : `Expected ${answer}. `) + explanation));
    if (!correct) {
      const link = document.createElement('a');
      const lesson = challengeLessons[index];
      link.href = pageLink(lesson === null ? 'authentication-help' : 'academy');
      link.textContent = lesson === null ? 'Review authenticated decryption' : `Review ${lessons[lesson].title}`;
      link.addEventListener('click', event => {
        if (lesson === null) {
          event.preventDefault();
          $('authentication-help').open = true;
          navigateTo('authentication-help', $('authentication-help').querySelector('summary'));
          return;
        }
        event.preventDefault();
        lessonIndex = lesson;
        lessonPart = 'learn';
        answerFeedback = '';
        renderLesson();
        $('lesson-title').setAttribute('tabindex', '-1');
        $('lesson-title').focus();
      });
      feedback.append(document.createTextNode(' '), link);
    }
  });
  challengeBest = Math.max(challengeBest, score);
  lastChallengeMisses = missed;
  renderRemediation();
  reportMastery();
  saveProgress();
  const mastery = score / challenge.length >= 0.85;
  $('challenge-score').textContent = `${score} / ${challenge.length}${mastery ? ' · Mastered ✓' : ''}`;
});
