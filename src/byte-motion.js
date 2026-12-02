export const hexByte = value => value.toString(16).padStart(2, '0').toUpperCase();

export function sourceBytes(stage, index) {
  const row = index % 4;
  const column = Math.floor(index / 4);
  if (stage === 'shiftRows') return [4 * ((column + row) % 4) + row];
  if (stage === 'invShiftRows') return [4 * ((column + 4 - row) % 4) + row];
  if (stage === 'mixColumns' || stage === 'invMixColumns') return [0, 1, 2, 3].map(r => 4 * column + r);
  return stage === 'input' ? [] : [index];
}

export function clearByteMotion(host, layer) {
  host.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
  layer.replaceChildren();
}

export function animateByteFlow({ host, layer, input, output, stage, key, duration, stagger = 1 }) {
  clearByteMotion(host, layer);
  if (stage === 'input' || !host.getClientRects().length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const bounds = host.getBoundingClientRect();
  const gate = host.querySelector('.operation-gate').getBoundingClientRect();
  const middleX = gate.left + gate.width / 2 - bounds.left;
  const middleY = gate.top + gate.height / 2 - bounds.top;
  const shiftsRows = stage === 'shiftRows' || stage === 'invShiftRows';
  const mixesColumns = stage === 'mixColumns' || stage === 'invMixColumns';
  const substitutesBytes = stage === 'subBytes' || stage === 'invSubBytes';
  const sources = new Map([...input.querySelectorAll('td')].map(cell => [
    Number(cell.dataset.byteIndex), { bounds: cell.getBoundingClientRect(), text: cell.textContent },
  ]));
  const targets = [...output.querySelectorAll('td')].map(cell => ({ cell, bounds: cell.getBoundingClientRect() }));
  const swaps = [];

  for (const { cell, bounds: to } of targets) {
    const index = Number(cell.dataset.byteIndex);
    const source = sources.get(shiftsRows ? sourceBytes(stage, index)[0] : index);
    const from = source.bounds;
    const row = index % 4, column = Math.floor(index / 4);
    const delay = (shiftsRows ? row * 60 : mixesColumns ? column * 100 : index * 9) * stagger;
    const x = from.left - bounds.left, y = from.top - bounds.top;
    const endX = to.left - bounds.left, endY = to.top - bounds.top;
    const middle = shiftsRows
      ? `translate(${(x + endX) / 2}px, ${y - 20 - row * 6}px)`
      : `translate(${middleX - from.width / 2}px, ${middleY - from.height / 2}px) scale(.65)`;
    const tile = document.createElement('span');
    tile.className = 'moving-byte';
    tile.style.width = from.width + 'px';
    tile.style.height = from.height + 'px';
    tile.textContent = source.text;
    layer.append(tile);
    const animation = tile.animate([
      { transform: `translate(${x}px, ${y}px)`, opacity: 1 },
      { transform: middle, offset: .48, opacity: .95 },
      { transform: middle + (substitutesBytes ? ' rotateY(180deg)' : ''), offset: .56, opacity: .95 },
      { transform: `translate(${endX}px, ${endY}px)`, opacity: 1 },
    ], { duration, delay, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' });
    swaps.push({ tile, animation, text: cell.textContent, at: delay + duration * .55 });
    animation.finished.then(() => tile.remove()).catch(() => {});
    cell.animate([{ opacity: .12 }, { opacity: .12, offset: .85 }, { opacity: 1 }], { duration: duration + delay, fill: 'backwards' });
    if (stage === 'addRoundKey') {
      const keyTile = tile.cloneNode();
      keyTile.classList.add('key-byte');
      keyTile.textContent = hexByte(key[index]);
      layer.append(keyTile);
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
  function swapBytes() {
    let pending = false;
    for (const swap of swaps) {
      if (!swap.tile.isConnected || swap.animation.playState === 'idle') continue;
      if (Number(swap.animation.currentTime) >= swap.at) swap.tile.textContent = swap.text;
      else pending = true;
    }
    if (pending) requestAnimationFrame(swapBytes);
  }
  requestAnimationFrame(swapBytes);
}
