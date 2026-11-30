# HEXFIELD connected pilot

The pilot gateway and Synapse run as native processes on loopback. Use disposable accounts and synthetic data until the [P2 release gates](../docs/releases/p2-pilot.md) are satisfied.

## Run the local stack

The workshop alone needs only Node and starts with `npm start`. For connected features, run the commands below from the repository root with Node 24 and Python 3.13. On Windows, run the connected stack inside WSL with Linux Node and Python. Use a Linux-side checkout or install the dependencies into a fresh checkout when switching runtimes.

```sh
npm ci
npm ci --prefix pilot
python3.13 -m venv pilot/.venv
pilot/.venv/bin/python -m pip install 'matrix-synapse[oidc]==1.166.0'
npm --prefix pilot run build
npm run start:connected
```

In a second terminal, run `npm run connected:account` for disposable pre-provisioned accounts, or create an invitation using Synapse’s private registration-token Admin API and use **Create an account** in the browser. In two separate browser profiles, open [HEXFIELD Connected](http://127.0.0.1:4174/) and sign in. Use **Account and privacy → Set up encrypted recovery** for each account’s first device. Save the generated recovery keys outside the browser. Open a direct conversation, join it from the other profile, and compare verification codes from **People and identity** before sending.

For optional interoperability testing, serve an Element Web release on loopback port 8080 using `pilot/element-config.json` as its `config.json`. Verify that browser as a Matrix device and enable **Exclude insecure devices** in Element. A Matrix login may access account-level ciphertext, including Vault uploads, while a device awaits approval. It needs the separate AESX secret to open Vault records.

From Protect, download the portable package, stage it for a **Secure Link**, or send it to a verified direct Matrix recipient. Link recipients need the original AESX secret through a separate trusted channel. A direct delivery creates a fresh AESX package and carries its unlock key inside the encrypted Matrix message. Open either downloaded package in the workshop’s **Receive** screen. Cloud Vault also accepts exported packages.

The settings in the environment file cover the five-device cap (including pending devices), 25 participants per group, 30-day Synapse retention policy, 24-hour default link lifetime, seven-day maximum, seven-day access history, and 250 MiB ciphertext budget per account. The budget includes Vault revisions, live shares, and Matrix media allocated through the gateway. Media reconciliation is available when `PILOT_MEDIA_ADMIN_TOKEN` is set. Without that setting the pilot retains ambiguous and purged allocations for conservative accounting. See [production operations](../docs/PRODUCTION_OPERATIONS.md).

Press Ctrl+C to stop the stack. Data stays in the ignored `pilot/.local` directory. Set `PILOT_DATA` to use a separate test directory. Copy `pilot/.env.example` to `pilot/.env` to customize pilot limits. For an independently provisioned PostgreSQL server, set the database variables there and install `matrix-synapse[oidc,postgres]==1.166.0` in the same virtual environment.

In **Account and privacy**, enable encrypted drafts to restore unsent text after a reload. Attachments stay out of drafts, and sign-out removes saved drafts and local message hides for that device. Room administrators can set a shorter message lifetime from **People and identity**. In-app notice categories are independent of the generic background push setting.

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

In **Account and privacy**, enable the Workshop categories you want. Go to **Cloud Vault → Automatic Workshop sync**, unlock it with a passphrase of at least 12 characters and choose **Open Workshop in this tab**. Connect another browser with the same passphrase. Choose **Pause and lock Workshop sync** to discard it from the browser session. To sync legacy data at `http://127.0.0.1:4173`, use **Help → Connect to Workshop sync → Open connected workspace** and keep that linked tab open during the transfer.

The synchronizer encrypts opted-in Academy counters, public recipes and appearance settings before upload. A conflict lets you choose either version. You can also save a separate encrypted Vault copy of progress or a recipe snapshot. To sync an encrypted package, enable AESX package uploads and choose **Copy to Cloud Vault** on an individual Local Vault package in the embedded Workshop. Its unlock secret stays with you. A synced record keeps up to 30 revisions within the configured version retention window.

Account and privacy also offers **Delete this account**. It requires Matrix reauthentication and explicit confirmation. It revokes sessions, invalidates hosted links, clears Vault revisions and push registrations, and queues deletion of owned Synapse media. Synapse also deletes the account’s server-side room-key backups. Recipient copies, prior filesystem snapshots, and independent backups have their own lifecycles.

## Passkey provider and background notifications

The base stack supports disposable Matrix password accounts. To enable passkeys, configure an HTTPS OIDC provider that requires passkeys and verifies email before granting its dedicated assurance claim. The provider handles verified-email account recovery. Register `http://127.0.0.1:4174/_synapse/client/oidc/callback` as the pilot callback and use a provider that supports authorization-code flow, PKCE and a query-mode callback. Its authorization page must use the issuer origin. Set the `PILOT_OIDC_*` settings in the ignored environment file.

Restart the native stack to load the provider settings. Existing password accounts are not automatically linked to provider identities. Verify the provider’s passkey, email verification, recovery, and assurance policies before enabling it for real users.

Set `PILOT_PUSH_SUBJECT` to an operator contact such as `mailto:operator@example.invalid` to expose device-specific background notification preferences. The browser must support Push API notifications and connect to its vendor’s push service. Grant permission in **Account and privacy** to enroll each device. Matrix sends event-ID-only notifications to the private gateway, which forwards a constant encrypted alert to the browser push provider. The service worker also renders a constant alert. See [production deployment](../docs/PRODUCTION_DEPLOYMENT.md) for origin, identity linking and key configuration.

## Operational checks

The gateway exposes `/healthz` on loopback for health monitoring. It checks Synapse connectivity and the Vault database. Keep the pilot data and private configuration in protected directories. Monitor health status, retention errors, and disk use.

Stop the native SQLite stack before backing up. Run `npm run connected:backup -- /path/to/new-backup`. To rehearse recovery, run `PILOT_DATA=/path/to/new-test-data npm run connected:restore -- /path/to/new-backup`, then use the same `PILOT_DATA` with `npm run start:connected`. Existing directories are preserved. The snapshot contains databases, media, and signing or push secrets. Keep it private and confirm a test account can sign in and restore its expected encrypted history. For PostgreSQL, coordinate an offline data snapshot with a database-native backup.

Run `node scripts/p2-workshop.mjs` with fresh synthetic credentials to test two-device synchronization and account deletion. The optional `PILOT_TEST_MEDIA_ERASURE=1` uses a second synthetic account to check media removal, and `PILOT_TEST_PUSH_WORKER=1` injects a test notification into the service worker. `PILOT_TEST_IDENTITY_CHANGE=1` adds a real identity replacement case to the Matrix browser suite. Use only fresh synthetic identities for these tests.

The message-retention check uses `node scripts/p2-retention.mjs` on a disposable stack started with `MESSAGE_RETENTION=2s` and `MESSAGE_PURGE_INTERVAL=2s`. It checks that expired ciphertext becomes unavailable after a newer event advances the room. Keep the default retention in normal environments.
