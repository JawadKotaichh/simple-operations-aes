export async function reconcileMedia(store, upstream, authorization, log, request = fetch) {
  for (const { owner } of await store.mediaOwners()) {
    try {
      const snapshot = await store.mediaSnapshot(owner);
      if (!snapshot?.length) continue;
      const url = new URL('/_synapse/admin/v1/users/' + encodeURIComponent(owner) + '/media', upstream);
      url.searchParams.set('limit', '100');
      const found = new Map();
      for (let page = 0; ; page += 1) {
        if (page >= 100) throw new Error('Media inventory exceeded reconciliation budget.');
        const response = await request(url, { headers: { Authorization: authorization }, signal: AbortSignal.timeout(5000), redirect: 'error' });
        if (!response.ok) throw new Error('Media inventory unavailable.');
        const { media, next_token: next } = await response.json();
        if (!Array.isArray(media)) throw new Error('Invalid media inventory.');
        for (const item of media) {
          if (typeof item.media_id !== 'string' || (item.media_length !== null &&
              (!Number.isSafeInteger(item.media_length) || item.media_length < 0))) throw new Error('Invalid media record.');
          if (found.has(item.media_id)) throw new Error('Media inventory changed during pagination.');
          found.set(item.media_id, item.media_length ?? 0);
        }
        if (next === undefined || next === null) break;
        const previous = Number(url.searchParams.get('from'));
        if (!Number.isSafeInteger(Number(next)) || Number(next) <= previous) throw new Error('Invalid media cursor.');
        url.searchParams.set('from', String(next));
      }
      const bytes = [...found.values()].reduce((total, size) => total + size, 0);
      if (!Number.isSafeInteger(bytes)) throw new Error('Media inventory exceeded the integer range.');
      await store.reconcileMedia(owner, snapshot, bytes);
    } catch { log('media_reconciliation_failed'); }
  }
}
