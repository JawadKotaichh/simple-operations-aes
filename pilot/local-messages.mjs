const prefix = 'hexfield.pilot.messages.';
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

export function localMessages() {
  let keyPromise;
  let pending = Promise.resolve();

  async function draftKey() {
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return new Promise((resolve, reject) => {
      const open = indexedDB.open('hexfield-pilot-drafts', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('keys');
      open.onerror = () => reject(open.error);
      open.onblocked = () => reject(new Error('Draft storage is blocked by another tab.'));
      open.onsuccess = () => {
        const db = open.result;
        const transaction = db.transaction('keys', 'readwrite');
        const store = transaction.objectStore('keys');
        const request = store.get('draft');
        let result;
        request.onsuccess = () => {
          result = request.result ?? key;
          if (!request.result) store.add(key, 'draft');
        };
        transaction.oncomplete = () => { db.close(); resolve(result); };
        transaction.onabort = () => { db.close(); reject(transaction.error); };
      };
    });
  }

  async function cipherKey() {
    keyPromise ??= draftKey().catch(error => {
      keyPromise = undefined;
      throw error;
    });
    return keyPromise;
  }

  const scope = client => prefix + encodeURIComponent(client.getUserId()) + '.' + encodeURIComponent(client.getDeviceId()) + ':';
  const draft = (client, room) => scope(client) + 'draft:' + room;
  const hidden = (client, room) => scope(client) + 'hidden:' + room;
  function enqueue(action) {
    const result = pending.then(action);
    pending = result.catch(() => {});
    return result;
  }

  return {
    save(client, room, text) {
      const id = draft(client, room);
      return enqueue(async () => {
        if (!text) return localStorage.removeItem(id);
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(id) },
          await cipherKey(), encoder.encode(text));
        localStorage.setItem(id, JSON.stringify({ iv: Array.from(iv), ciphertext: btoa(String.fromCharCode(...new Uint8Array(ciphertext))) }));
      });
    },
    read(client, room) {
      const id = draft(client, room);
      return enqueue(async () => {
        const raw = localStorage.getItem(id);
        if (!raw) return '';
        if (raw.length > 44_000) throw new Error('Stored draft exceeds its limit.');
        const { iv, ciphertext } = JSON.parse(raw);
        const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Uint8Array.from(iv), additionalData: encoder.encode(id) },
          await cipherKey(), Uint8Array.from(atob(ciphertext), character => character.charCodeAt(0)));
        return decoder.decode(plaintext);
      });
    },
    hidden(client, room) {
      try {
        const entries = JSON.parse(localStorage.getItem(hidden(client, room)) ?? '[]');
        return new Set(Array.isArray(entries) ? entries.filter(id => typeof id === 'string').slice(-1000) : []);
      } catch { return new Set(); }
    },
    hide(client, room, entries) {
      localStorage.setItem(hidden(client, room), JSON.stringify([...entries].slice(-1000)));
    },
    clear(client, draftsOnly = false) {
      const start = scope(client) + (draftsOnly ? 'draft:' : '');
      return enqueue(() => {
        for (const key of Object.keys(localStorage)) if (key.startsWith(start)) localStorage.removeItem(key);
      });
    },
  };
}
