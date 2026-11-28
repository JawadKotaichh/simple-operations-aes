# HEXFIELD connected pilot

The pilot runs separately from the offline workshop. Its gateway and Element peer bind to loopback. PostgreSQL and Synapse run on a private Docker network. Use disposable accounts and synthetic data until the release gates in the [P2 acceptance record](../docs/releases/p2-pilot.md) are satisfied.

## Run the local stack

From the repository root, with Docker Desktop running, create an ignored `pilot/.env` from the example and fill in a locally generated database password. Use Node 24 for the local build and checks.

```powershell
Copy-Item pilot/.env.example pilot/.env
# Fill in PILOT_DB_PASSWORD in pilot/.env, then start the stack.
docker compose --env-file pilot/.env -f pilot/compose.yml up -d --build
docker compose --env-file pilot/.env -f pilot/compose.yml exec synapse register_new_matrix_user -c /data/homeserver.yaml --no-admin http://127.0.0.1:8008
```

Repeat the registration command to create a second test account. In two separate browser profiles, open [HEXFIELD Connected](http://127.0.0.1:4174/) and sign in. Use **Account and privacy → Set up encrypted recovery** for each account’s first device. Save the generated recovery keys outside the browser. Open a direct conversation, join it from the other profile, and compare verification codes from the **People and identity** panel before sending.

Use [Element Web](http://127.0.0.1:8080/) as a separate peer. Verify that browser as a Matrix device before testing interoperable delivery. In Element, enable its **Exclude insecure devices** policy for the rooms under test. A Matrix login may still be used to access account-level ciphertext, including Vault uploads, while a device is pending approval. It needs the separate AESX secret to open Vault records.

**Secure Links** and **Cloud Vault** accept files exported from the offline workshop. Share links retrieve the encrypted package. Keep the AESX secret in a separate trusted channel. On a recipient browser, open the downloaded package in the workshop’s **Receive** screen. To share directly with a verified Matrix recipient, send the file as a Messenger attachment.

The settings in the environment file cover the five-device cap (including pending devices), 25 participants per group, 30-day Synapse retention policy, 24-hour default link lifetime, seven-day maximum, seven-day access history, and 250 MiB ciphertext budget per account. The budget includes Vault revisions, live shares, and Matrix media allocated through the gateway. Media accounting is conservative and retains allocations after ambiguous upload results and after Synapse purges files. Use the pilot for finite testing while media reconciliation is pending.

Stop the services without removing the named volumes:

```powershell
docker compose --env-file pilot/.env -f pilot/compose.yml stop
```

## Verify

```powershell
npm ci
npm ci --prefix pilot
npm run verify
npm --prefix pilot run build
npm --prefix pilot test
```

The API suite binds a temporary local port. On Windows, restricted runners may need loopback network access. To run the browser suite against the stack, provision two fresh non-admin accounts. Set `PILOT_TEST_ALICE` and `PILOT_TEST_BOB` to their local usernames and `PILOT_TEST_ALICE_PASSWORD` and `PILOT_TEST_BOB_PASSWORD` to their passwords in the invoking shell. Run `node scripts/p2-browser.mjs`. It defaults to Edge. Set `HEXFIELD_BROWSER_CHANNEL=chrome` to use Chrome. Enable `PILOT_TEST_ELEMENT=1` for the Element peer, `PILOT_TEST_TRUSTED_DEVICE=1` for recovery using another trusted device, or `PILOT_TEST_LIMITS=1` to check the default live server caps. The tests create conversations and backup keys, so repeat runs require fresh accounts.

## Data and incident handling

- Keep the ignored environment file, database volumes, Synapse signing secrets and any snapshots private. The current stack uses local password authentication and short-lived test accounts.
- Use **Account and privacy** to revoke a browser session. Ask affected users to verify the current identity over a trusted channel before resuming messaging. Remove the affected user from rooms if the entire account is compromised.
- Use **Delete my Vault records and links** for the account’s hosted data. Revoke share links whose bearer URLs were exposed. Synapse account deactivation and volume-level cleanup remain administrative operations for this pilot.
- Storage purges can leave retained database pages, backups, devices, and recipient copies. A backup export procedure and independent review remain release items.
## Workshop sync and account erasure

Start the offline workshop on its default URL, `http://127.0.0.1:4173`. Open **Help → Connect to Workshop sync → Open connected workspace** to pair it with the pilot. In the pilot, enable Academy or public recipe sync in **Account and privacy**. Return to **Cloud Vault → Automatic Workshop sync** and enter a passphrase of at least 12 characters. Use the same passphrase on another device. Both tabs must remain open while syncing. Either tab can be closed without leaving the passphrase in site storage.

The bridge transfers only normalized Academy counters and public recipes between the two loopback tabs. The pilot encrypts them before upload. A conflict lets you use either version or preserve your local snapshot as a separate encrypted Vault record and load the cloud version. A synced record keeps up to 30 revisions within the configured version retention window.

Account and privacy also offers **Delete this account**. It requires Matrix reauthentication and explicit confirmation. It revokes sessions, invalidates hosted links, clears Vault revisions and push registrations, and queues deletion of owned Synapse media. Synapse also deletes the account’s server-side room-key backups. Recipient copies, prior filesystem snapshots, and independent backups have their own lifecycles.

## Passkey provider and background notifications

The base stack supports disposable Matrix password accounts. To enable passkeys, configure an HTTPS OIDC provider that requires passkeys and verifies email before granting its dedicated assurance claim. The provider handles verified-email account recovery. Register `http://127.0.0.1:4174/_synapse/client/oidc/callback` as the pilot callback and use a provider that supports authorization-code flow, PKCE and a query-mode callback. Its authorization page must use the issuer origin. Set the `PILOT_OIDC_*` settings in the ignored environment file and include the identity overlay:

```powershell
docker compose --env-file pilot/.env -f pilot/compose.yml -f pilot/compose.identity.yml up -d --build
```

The overlay gives Synapse outbound connectivity for identity discovery and token exchange. Existing password accounts are not automatically linked to provider identities. A site operator must verify the provider’s passkey, email verification, recovery, and assurance policies before enabling the overlay for real users.

Set `PILOT_PUSH_SUBJECT` to an operator contact such as `mailto:operator@example.invalid` to expose device-specific background notification preferences. The browser must support Push API notifications and connect to its vendor’s push service. Grant permission in **Account and privacy** to enroll each device. Matrix sends event-ID-only notifications to the private gateway, which forwards a constant encrypted alert to the browser push provider. The service worker also renders a constant alert. Device subscriptions and VAPID keys should be covered by the deployment’s data-handling procedures.

## Operational checks

The gateway exposes `/healthz` on loopback and the Compose healthcheck tests Synapse connectivity and the Vault database. Keep PostgreSQL, Synapse data, gateway SQLite data and private configuration in protected volumes and monitor health status, retention errors, and disk use. Use coordinated offline snapshots or database-native backups and verify recovery in a fresh isolated stack before relying on the snapshots. Treat media, profile snapshots and browser exports as separate retention surfaces.

Run `node scripts/p2-workshop.mjs` with fresh synthetic credentials to test two-device synchronization and account deletion. The optional `PILOT_TEST_MEDIA_ERASURE=1` uses a second synthetic account to check media removal, and `PILOT_TEST_PUSH_WORKER=1` injects a test notification into the service worker. `PILOT_TEST_IDENTITY_CHANGE=1` adds a real identity replacement case to the Matrix browser suite. Use only fresh synthetic identities for these tests.

The message-retention check uses `node scripts/p2-retention.mjs` on a disposable stack started with `MESSAGE_RETENTION=2s` and `MESSAGE_PURGE_INTERVAL=2s`. It checks that expired ciphertext becomes unavailable after a newer event advances the room. Keep the default retention in normal environments.
