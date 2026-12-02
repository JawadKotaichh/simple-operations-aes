import { decryptBlock, encryptBlock, parseAsciiBlock, serialize } from './aes.js';
import { animateByteFlow, clearByteMotion, hexByte } from './byte-motion.js';
import { createDiamond } from './baesball-field.js';

const PITCHES = [
  { name: 'Fastball', duration: 990, window: 125, windup: 720, curve: -9, acceleration: 1.1 },
  { name: 'Changeup', duration: 1220, window: 107, windup: 565, curve: 18, acceleration: 1.28 },
  { name: 'Cutter', duration: 790, window: 74, windup: 845, curve: -32, acceleration: 1.16, late: true },
  { name: 'Slider', duration: 1030, window: 67, windup: 625, curve: 43, acceleration: 1.24, late: true },
  { name: 'Curveball', duration: 1130, window: 75, windup: 715, curve: -71, acceleration: 1.42 },
  { name: 'Heater', duration: 730, window: 56, windup: 545, curve: 12, acceleration: 1.08 },
];

const MYSTERIES = [
  {
    details: [
      [['west dugout', 'Beneath a bench', 'Use west dugout'], ['east dugout', 'Beneath a bench', 'Use east dugout']],
      [['after the fifth', 'Wait for 3 outs', 'Inning five'], ['after the sixth', 'Wait for 3 outs', 'Inning six']],
      [['fox mascot', 'Costume reveal', 'Bring a fox tail'], ['owl mascot', 'Costume reveal', 'Bring owl wings']],
    ],
    answer: ([place, time, mascot]) => `Reveal the ${mascot} at the ${place} ${time} inning.`,
  },
  {
    details: [
      [['press box', 'Up the stairs', 'Try press box'], ['announcer booth', 'Up the stairs', 'Announcer booth']],
      [['before sunset', 'Watch the sky', 'Still daylight'], ['after sunset', 'Watch the sky', 'Wait until dark']],
      [['old team photo', 'Check the frame', 'Our team in 98'], ['championship photo', 'Check the frame', 'Trophy in photo']],
    ],
    answer: ([place, time, photo]) => `Hide the ${photo} in the ${place} ${time}.`,
  },
  {
    details: [
      [['left-field gate', 'Where fans exit', 'Left field gate'], ['right-field gate', 'Where fans exit', 'Right field gate']],
      [['on Friday', 'Late in the week', 'Friday is good'], ['on Saturday', 'Late in the week', 'Saturday works']],
      [['free caps', 'For the fans', 'Caps in the box'], ['free scarves', 'For the fans', 'Scarves in boxes']],
    ],
    answer: ([place, time, item]) => `Hand out ${item} at the ${place} ${time}.`,
  },
];

const OPERATIONS = {
  AddRoundKey: { stage: 'addRoundKey', symbol: '⊕' },
  InvShiftRows: { stage: 'invShiftRows', symbol: '↪' },
  InvSubBytes: { stage: 'invSubBytes', symbol: 'S⁻¹' },
  InvMixColumns: { stage: 'invMixColumns', symbol: '×' },
};

const STEP_MS = 122;
const PITCH_COUNT = PITCHES.length;
const decoder = new TextDecoder();

function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function deal() {
  const mystery = MYSTERIES[Math.floor(Math.random() * MYSTERIES.length)];
  const choices = mystery.details.map(() => Math.floor(Math.random() * 2));
  const keys = Array.from({ length: 3 }, () => crypto.getRandomValues(new Uint8Array(16)));
  const answer = picks => mystery.answer(picks.map((pick, i) => mystery.details[i][pick][0]));
  const correct = answer(choices);
  const decoys = choices.map((_, wrong) => answer(choices.map((pick, i) => i === wrong ? 1 - pick : pick)));
  const messages = shuffle(choices.flatMap((pick, i) => mystery.details[i][pick].slice(1)));
  const pitches = [...PITCHES.slice(0, 2), ...shuffle(PITCHES.slice(2))];
  return {
    keys, correct, answers: shuffle([correct, ...decoys]),
    balls: messages.map((phrase, i) => {
      const key = Math.floor(Math.random() * keys.length);
      const bytes = parseAsciiBlock(phrase.padEnd(16, ' '));
      return { ...pitches[i], phrase, key, cipher: encryptBlock(bytes, keys[key]).ciphertext };
    }),
  };
}

function setupMatrix(host, label) {
  const table = document.createElement('table');
  table.setAttribute('aria-label', label);
  const cells = [];
  for (let row = 0; row < 4; row++) {
    const tr = table.insertRow();
    for (let col = 0; col < 4; col++) {
      const index = 4 * col + row;
      const cell = tr.insertCell();
      cell.dataset.byteIndex = index;
      cells[index] = cell;
    }
  }
  host.append(table);
  return bytes => cells.forEach((cell, i) => { cell.textContent = hexByte(bytes[i]); });
}

function readableBytes(bytes) {
  return Array.from(bytes, byte => byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '·').join('');
}

export function mountBaesball(root) {
  const $ = id => root.querySelector('#baes-' + id);
  const canvas = $('diamond');
  const field = createDiamond(canvas);
  const action = $('action');
  const keys = [...$('key-choices').children];
  const log = $('log');
  const status = $('status');
  const answers = $('answers');
  const motion = { host: $('operation'), layer: $('motion'), input: $('input'), output: $('output') };
  const renderInput = setupMatrix(motion.input, 'Input state');
  const renderOutput = setupMatrix(motion.output, 'Output state');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const rows = Array.from({ length: PITCH_COUNT }, () => {
    const row = document.createElement('li');
    row.dataset.result = 'empty';
    row.append(document.createElement('span'), document.createElement('code'));
    log.append(row);
    return row;
  });

  let active = false;
  let game;
  let phase = 'idle';
  let index = 0, hits = 0, decoded = 0;
  let releaseAt = 0, landedAt = 0, strikeProgress = 0;
  let lastPitch, swingResult;
  let frame = 0, replayTimer;
  let replay;

  function ball() {
    return game.balls[index];
  }

  function transition(next, result = '', announcement = '') {
    phase = next;
    root.dataset.phase = phase;
    $('field-result').textContent = result;
    status.textContent = announcement;
    const label = { idle: 'Play ball', ready: index ? 'Next pitch' : 'First pitch', flying: 'Swing' };
    action.firstChild.nodeValue = (label[phase] ?? (phase === 'windup' ? 'Get ready' : 'Swing')) + ' ';
    action.disabled = false;
    action.setAttribute('aria-disabled', String(!label[phase]));
    action.hidden = ['key', 'replay', 'question', 'done'].includes(phase);
    $('field').hidden = ['replay', 'question', 'done'].includes(phase);
    $('replay').hidden = phase !== 'replay';
    $('question').hidden = phase !== 'question' && phase !== 'done';
    $('restart').hidden = phase === 'idle' || phase === 'done';
    $('timing').hidden = phase !== 'flying';
    $('sealed').hidden = phase !== 'key' && phase !== 'replay';
    keys.forEach(button => { button.disabled = phase !== 'key'; });
  }

  function updateScore(count) {
    $('count').textContent = `${count} / ${PITCH_COUNT}`;
    $('hits').textContent = hits;
    $('decoded').textContent = decoded;
  }

  function record(result, message) {
    const row = rows[index];
    row.dataset.result = result;
    row.lastChild.textContent = message;
  }

  function stopReplay() {
    clearTimeout(replayTimer);
    clearByteMotion(motion.host, motion.layer);
  }

  function startGame() {
    cancelAnimationFrame(frame);
    stopReplay();
    replay = undefined;
    game = deal();
    index = hits = decoded = 0;
    lastPitch = undefined;
    $('verdict').textContent = '';
    $('again').hidden = true;
    $('field-tag').textContent = 'ON DECK';
    rows.forEach((row, i) => {
      row.dataset.result = 'empty';
      row.firstChild.textContent = String(i + 1).padStart(2, '0');
      row.lastChild.textContent = '—';
    });
    keys.forEach((button, i) => { button.lastElementChild.textContent = serialize(game.keys[i]); });
    transition('ready', '', 'Three keys dealt. Swing when the ball crosses the ring.');
    updateScore(0);
    field.draw({});
    action.focus({ preventScroll: true });
  }

  function startPitch() {
    lastPitch = ball();
    releaseAt = performance.now() + lastPitch.windup;
    $('field-tag').textContent = 'WINDUP';
    updateScore(index + 1);
    transition('windup', '', 'Alice is winding up.');
    frame = requestAnimationFrame(tick);
  }

  function fly(now) {
    const pitch = lastPitch;
    const elapsed = now - releaseAt;
    const progress = elapsed / pitch.duration;
    if (elapsed > pitch.duration + pitch.window + 110) {
      land('Taken', now, progress);
      return;
    }
    const live = Math.abs(elapsed - pitch.duration) <= pitch.window;
    const end = pitch.duration + pitch.window + 110;
    $('timing').style.setProperty('--ball-time', `${Math.min(elapsed / end, 1) * 100}%`);
    $('timing').classList.toggle('on-time', live);
    field.draw({ pitch, progress, live, reduced: reducedMotion.matches });
  }

  function land(result, now, progress) {
    landedAt = now;
    strikeProgress = progress;
    swingResult = result;
    const hit = result === 'Hit';
    if (hit) hits++;
    updateScore(index + 1);
    transition('landing', hit ? 'Contact!' : result === 'Taken' ? 'Caught by Bob' : result);
    $('field-tag').textContent = result.toUpperCase();
  }

  function tick(now) {
    if (phase === 'windup') {
      if (now >= releaseAt) {
        const { duration, window: targetWindow } = lastPitch;
        const end = duration + targetWindow + 110;
        $('timing').style.setProperty('--window-left', `${(duration - targetWindow) / end * 100}%`);
        $('timing').style.setProperty('--window-width', `${targetWindow * 2 / end * 100}%`);
        $('field-tag').textContent = lastPitch.name.toUpperCase();
        transition('flying', '', 'Ball in flight.');
      } else {
        field.draw({ pitch: lastPitch, windup: Math.max(0, 1 - (releaseAt - now) / lastPitch.windup) });
      }
    }
    if (phase === 'flying') fly(now);
    if (phase === 'landing') {
      const elapsed = now - landedAt;
      const hit = swingResult === 'Hit';
      const length = reducedMotion.matches ? 135 : hit ? 485 : 330;
      if (elapsed >= length) {
        field.draw({ pitch: lastPitch, hit });
        if (hit) {
          $('cipher').textContent = serialize(ball().cipher);
          transition('key', 'Ball intercepted', 'Choose one key to decrypt it.');
          keys[0].focus();
        } else {
          record('miss', swingResult === 'Taken' ? 'Passed to Bob' : swingResult);
          nextBall();
        }
        return;
      }
      const flight = reducedMotion.matches ? 0 : elapsed / length;
      field.draw({ pitch: lastPitch, progress: hit ? strikeProgress : strikeProgress + flight * .18,
        swing: swingResult !== 'Taken', hit, flight, reduced: reducedMotion.matches });
    }
    frame = requestAnimationFrame(tick);
  }

  function swing() {
    const now = performance.now();
    const elapsed = now - releaseAt;
    const { duration, window: targetWindow } = lastPitch;
    const difference = elapsed - duration;
    const result = Math.abs(difference) <= targetWindow ? 'Hit' : difference < 0 ? 'Too early' : 'Too late';
    land(result, now, elapsed / duration);
  }

  function finishReplay() {
    if (phase !== 'replay') return;
    stopReplay();
    const { result, correct } = replay;
    if (correct) decoded++;
    const message = correct ? decoder.decode(result.plaintext).trimEnd() : readableBytes(result.plaintext);
    record(correct ? 'decoded' : 'wrong', message);
    $('field-tag').textContent = correct ? 'DECODED' : 'WRONG KEY';
    replay = undefined;
    nextBall(correct ? 'Message recovered' : 'Unreadable', correct ? message : '');
  }

  function playStep(stepIndex) {
    const { result } = replay;
    if (stepIndex === result.steps.length) {
      finishReplay();
      return;
    }
    const { round, operation, state } = result.steps[stepIndex];
    const { symbol, stage } = OPERATIONS[operation];
    $('replay-heading').textContent = `Decrypting · Round ${round}`;
    $('op-symbol').textContent = symbol;
    $('op-name').textContent = operation;
    $('replay-progress').value = stepIndex + 1;
    renderInput(stepIndex ? result.steps[stepIndex - 1].state : ball().cipher);
    renderOutput(state);
    animateByteFlow({ ...motion, stage, key: result.keys[round], duration: 73, stagger: .13 });
    replayTimer = setTimeout(() => playStep(stepIndex + 1), STEP_MS);
  }

  function chooseKey(key) {
    if (phase !== 'key') return;
    replay = { result: decryptBlock(ball().cipher, game.keys[key]), correct: key === ball().key };
    transition('replay', `K${key + 1}`, 'Running the AES-128 inverse trace.');
    if (reducedMotion.matches) {
      finishReplay();
      return;
    }
    $('replay-progress').max = replay.result.steps.length;
    $('skip').focus();
    playStep(0);
  }

  function nextBall(result = $('field-result').textContent, announcement = '') {
    updateScore(index + 1);
    index++;
    if (index === PITCH_COUNT) {
      showQuestion();
      return;
    }
    transition('ready', result, announcement);
    action.focus();
  }

  function showQuestion() {
    transition('question');
    answers.replaceChildren(...game.answers.map((answer, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      const letter = document.createElement('span');
      letter.textContent = String.fromCharCode(65 + i);
      button.append(letter, document.createTextNode(answer));
      button.addEventListener('click', () => answerQuestion(answer, button));
      return button;
    }));
    $('question-heading').focus({ preventScroll: true });
  }

  function answerQuestion(answer, selected) {
    if (phase !== 'question') return;
    transition('done');
    for (const button of answers.children) {
      button.setAttribute('aria-disabled', 'true');
      if (button.textContent.slice(1) === game.correct) button.dataset.answer = 'correct';
      else if (button === selected) button.dataset.answer = 'wrong';
    }
    $('verdict').textContent = answer === game.correct ? 'You cracked the conversation.' : `The answer was: ${game.correct}`;
    $('again').hidden = false;
    $('again').focus({ preventScroll: true });
  }

  function useAction() {
    if (phase === 'idle') startGame();
    else if (phase === 'ready') startPitch();
    else if (phase === 'flying') swing();
  }

  action.addEventListener('click', useAction);
  $('restart').addEventListener('click', startGame);
  $('again').addEventListener('click', startGame);
  $('skip').addEventListener('click', finishReplay);
  keys.forEach((button, i) => button.addEventListener('click', () => chooseKey(i)));
  canvas.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0 && phase === 'flying') swing();
  });
  document.addEventListener('keydown', event => {
    if (!active || event.code !== 'Space' || event.repeat || event.altKey || event.ctrlKey || event.metaKey || !['idle', 'ready', 'windup', 'flying', 'landing'].includes(phase)) return;
    if (event.target !== action && event.target.closest('a, button, input, select, textarea, summary, [contenteditable]')) return;
    event.preventDefault();
    useAction();
  });

  function suspend() {
    if (['windup', 'flying', 'landing'].includes(phase)) {
      cancelAnimationFrame(frame);
      if (phase === 'landing' && swingResult === 'Hit') hits--;
      updateScore(index);
      field.draw({});
      transition('ready', 'Pitch reset', 'Start the pitch when you are ready.');
    } else if (phase === 'replay') {
      finishReplay();
    }
  }
  document.addEventListener('visibilitychange', () => { if (active && document.hidden) suspend(); });
  rows.forEach((row, i) => {
    row.firstChild.textContent = String(i + 1).padStart(2, '0');
    row.lastChild.textContent = '—';
  });
  transition('idle', '', 'Swing as the ball crosses the strike ring.');

  return {
    setActive(visible) {
      active = visible;
      if (!visible) suspend();
    },
  };
}
