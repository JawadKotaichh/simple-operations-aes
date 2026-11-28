import { once } from 'node:events';
import { createClient } from 'matrix-js-sdk';
import { decodeRecoveryKey } from 'matrix-js-sdk/lib/crypto-api/index.js';

const silent = () => {};
const logger = { trace: silent, debug: silent, info: silent, warn: silent, error: silent, getChild: () => logger };

async function replaceSyntheticIdentity(origin, username, password, recovery) {
  if (origin !== 'http://127.0.0.1:4174' || !process.env.PILOT_TEST_IDENTITY_CHANGE) throw new Error('Use only the isolated synthetic validation stack.');
  const starter = createClient({ baseUrl: origin, logger });
  const session = await starter.loginRequest({
    type: 'm.login.password', identifier: { type: 'm.id.user', user: username },
    password, initial_device_display_name: 'Synthetic identity replacement',
  });
  const key = decodeRecoveryKey(recovery);
  const client = createClient({
    baseUrl: origin, logger, userId: session.user_id, deviceId: session.device_id, accessToken: session.access_token,
    cryptoCallbacks: {
      getSecretStorageKey: async ({ keys }) => {
        const id = Object.keys(keys)[0];
        return id ? [id, key.slice()] : null;
      },
    },
  });
  try {
    await client.initRustCrypto({ useIndexedDB: false });
    const synced = once(client, 'sync', { signal: AbortSignal.timeout(15_000) });
    await client.startClient({ initialSyncLimit: 1 });
    await synced;
    await client.getCrypto().bootstrapCrossSigning({
      setupNewCrossSigning: true,
      authUploadDeviceSigningKeys: async makeRequest => {
        try { return await makeRequest(); }
        catch (error) {
          if (error.httpStatus !== 401 || !error.data?.session) throw error;
          return makeRequest({ type: 'm.login.password', session: error.data.session,
            identifier: { type: 'm.id.user', user: session.user_id }, password });
        }
      },
    });
  } finally {
    key.fill(0);
    await client.logout().catch(() => {});
    client.stopClient();
  }
}

process.once('message', async ({ origin, username, password, recovery }) => {
  let ok = false;
  try {
    await replaceSyntheticIdentity(origin, username, password, recovery);
    ok = true;
  } finally {
    process.send({ ok }, () => process.exit(ok ? 0 : 1));
  }
});
