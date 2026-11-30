import { navigateTo } from './navigation.js';

export const PILOT_ORIGIN = globalThis.location?.origin ?? '';
export const WORKSHOP_ORIGIN = globalThis.location?.origin ?? '';
export const WORKSHOP_CHANNEL = 'hexfield-workshop-v1';
export const PACKAGE_CHANNEL = 'hexfield-package-v1';
export const WORKSHOP_CATEGORIES = ['progress', 'experiment', 'preferences'];
export const WORKSHOP_KEYS = { progress: 'hexfield-learning-v1', experiment: 'hexfield-public-recipes-v1', preferences: 'hexfield-appearance' };
const noncePattern = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;

const topicCount = 9;
const bounded = (value, max) => Number.isSafeInteger(value) && value >= 0 && value <= max;
const indices = (value, cap) => Array.isArray(value) ?
  [...new Set(value.filter(index => bounded(index, cap)))].sort((a, b) => a - b) : [];
const counts = value => Array.from({ length: topicCount }, (_, index) => bounded(value?.[index], 10000) ? value[index] : 0);

export function workshopValue(kind, value) {
  if (value === null) return null;
  if (kind === 'preferences' && ['dark', 'light'].includes(value)) return value;
  if (kind === 'experiment' && Array.isArray(value)) {
    const recipes = value.filter(recipe => recipe?.fixture === 'fips-197-aes128-v1' &&
      ['message', 'key'].includes(recipe.target) && bounded(recipe.bit, 127)).slice(0, 12);
    return recipes.length ? recipes.map(({ fixture, target, bit }) => ({ fixture, target, bit })) : null;
  }
  if (kind === 'progress' && value && typeof value === 'object' && !Array.isArray(value)) {
    return {
      completed: indices(value.completed, topicCount - 1),
      reviewed: indices(value.reviewed, topicCount - 1),
      practiced: indices(value.practiced, topicCount - 1),
      practiceAttempts: counts(value.practiceAttempts),
      hintUses: counts(value.hintUses),
      challengeBest: bounded(value.challengeBest, 10) ? value.challengeBest : 0,
      lastChallengeMisses: Array.isArray(value.lastChallengeMisses) ? indices(value.lastChallengeMisses, 9) : null,
    };
  }
  throw new Error('Invalid workshop snapshot.');
}

export function setupWorkshopBridge(control, connections, { connectedOrigin = PILOT_ORIGIN, workshopOrigin = WORKSHOP_ORIGIN } = {}) {
  let pilot;
  for (const link of document.querySelectorAll('[data-connected-nav]')) {
    if (!connectedOrigin) continue;
    link.href = connectedOrigin + '/connected';
    link.hidden = false;
  }
  control.addEventListener('click', () => {
    const hint = document.getElementById('workshop-sync-status');
    if (!connectedOrigin) {
      hint.textContent = 'A connected workspace has not been configured for this site.';
      return;
    }
    if (location.origin !== workshopOrigin) {
      hint.textContent = 'Use the workshop at ' + workshopOrigin + ' to connect.';
      return;
    }
    if (connectedOrigin === location.origin) {
      navigateTo('workshop-sync-panel', document.getElementById('connected'));
      return;
    }
    pilot = window.open(connectedOrigin + '/connected#workshop', '_blank');
    window.dispatchEvent(new CustomEvent('hexfield:connection', { detail: false }));
    hint.textContent = pilot ? 'Switch to the connected workspace and unlock Workshop sync.' : 'Allow the connected workspace to open in a new tab.';
  });
  window.addEventListener('hexfield:workshop-updated', event => {
    const { kind, value } = event.detail;
    if (Object.hasOwn(connections, kind)) connections[kind].apply(workshopValue(kind, value));
  });
  window.addEventListener('message', event => {
    if (!pilot || event.source !== pilot || event.origin !== connectedOrigin) return;
    const { channel, nonce, kind, action, value, expected } = event.data ?? {};
    if (channel !== WORKSHOP_CHANNEL || typeof kind !== 'string' || !Object.hasOwn(connections, kind) ||
        typeof nonce !== 'string' || !noncePattern.test(nonce)) return;
    const connection = connections[kind];
    const reply = data => event.source.postMessage({ channel, nonce, ...data }, connectedOrigin);
    try {
      const stored = localStorage.getItem(connection.key);
      const current = workshopValue(kind, kind === 'preferences' ? stored : JSON.parse(stored));
      if (action === 'write') {
        if (JSON.stringify(current) !== expected) { reply({ conflict: true }); return; }
        const next = workshopValue(kind, value);
        if (next === null) localStorage.removeItem(connection.key);
        else localStorage.setItem(connection.key, kind === 'preferences' ? next : JSON.stringify(next));
        connection.apply(next);
      } else if (action !== 'read') return;
      reply({ value: current });
      window.dispatchEvent(new CustomEvent('hexfield:connection', { detail: true }));
    } catch {
      reply({ error: true });
    }
  });
  window.addEventListener('focus', () => {
    if (pilot?.closed) window.dispatchEvent(new CustomEvent('hexfield:connection', { detail: false }));
  });
}
