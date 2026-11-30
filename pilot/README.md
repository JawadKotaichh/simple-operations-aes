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

In a second terminal, run `npm run connected:account` for disposable accounts, or create an invitation using Synapse’s private registration-token Admin API and use **Create an account** in the browser. Sign in to [HEXFIELD Connected](http://127.0.0.1:4174/). **Account** lists enrolled browser sessions and lets you revoke them.

From Protect, download the portable package or create a **Secure Link**. Link recipients need the original AESX secret through a separate trusted channel. Open a downloaded package in the Workshop’s **Receive** screen. Cloud Vault accepts exported packages.

The environment file configures the device cap, Vault revision retention, link lifetimes, access history retention and the ciphertext budget for Vault revisions and live links. See [production operations](../docs/PRODUCTION_OPERATIONS.md).

Press Ctrl+C to stop the stack. Data stays in the ignored `pilot/.local` directory. Set `PILOT_DATA` to use a separate test directory. Copy `pilot/.env.example` to `pilot/.env` to customize pilot limits. For an independently provisioned PostgreSQL server, set the database variables there and install `matrix-synapse[oidc,postgres]==1.166.0` in the same virtual environment.

## Verify

```powershell
npm ci
npm ci --prefix pilot
npm run verify
npm --prefix pilot run build
npm --prefix pilot test
```

The API suite binds a temporary port. Set `PILOT_TEST_ALICE` and `PILOT_TEST_ALICE_PASSWORD` to a fresh synthetic account and run `node scripts/p2-browser.mjs` against the live local stack. It defaults to Edge. Use `HEXFIELD_BROWSER_CHANNEL=chromium` for Playwright Chromium.

## Data and incident handling

- Keep the ignored environment file, database volumes, Synapse signing secrets and any snapshots private. The current stack uses local password authentication and short-lived test accounts.
- Use **Account** to revoke a browser session. Revoke exposed Secure Links and reset the account password if needed.
- Use **Delete my Vault records and links** for the account’s hosted data. Revoke share links whose bearer URLs were exposed. For account deactivation, use **Delete this account**.
- Storage purges can leave retained database pages, backups, devices, and recipient copies. A backup export procedure and independent review remain release items.
## Workshop sync and account erasure

In **Account**, enable the Workshop categories you want. Go to **Cloud Vault → Automatic Workshop sync**, unlock it with a passphrase of at least 12 characters and choose **Open Workshop in this tab**. Connect another browser with the same passphrase. Choose **Pause and lock Workshop sync** to discard it from the browser session. To sync legacy data at `http://127.0.0.1:4173`, use **Help → Connect to Workshop sync → Open connected workspace** and keep that linked tab open during the transfer.

The synchronizer encrypts opted-in Academy counters, public recipes and appearance settings before upload. A conflict lets you choose either version. You can also save a separate encrypted Vault copy of progress or a recipe snapshot. To sync an encrypted package, enable AESX package uploads and choose **Copy to Cloud Vault** on an individual Local Vault package in the embedded Workshop. Its unlock secret stays with you. A synced record keeps up to 30 revisions within the configured version retention window.

**Delete this account** requires reauthentication and explicit confirmation. Deactivation revokes sessions, invalidates hosted links and clears hosted Vault revisions. Downloads and backup copies retain their own lifecycles.

## Passkey provider

The base stack supports disposable Matrix password accounts. To enable passkeys, configure an HTTPS OIDC provider that requires passkeys and verifies email before granting its dedicated assurance claim. The provider handles verified-email account recovery. Register `http://127.0.0.1:4174/_synapse/client/oidc/callback` as the pilot callback and use a provider that supports authorization-code flow, PKCE and a query-mode callback. Its authorization page must use the issuer origin. Set the `PILOT_OIDC_*` settings in the ignored environment file.

Restart the native stack to load the provider settings. Existing password accounts are not automatically linked to provider identities. Verify the provider’s passkey, email verification, recovery, and assurance policies before enabling it for real users.

## Operational checks

The gateway exposes `/healthz` on loopback for health monitoring. It checks Synapse connectivity and the Vault database. Keep the pilot data and private configuration in protected directories. Monitor health status, retention errors, and disk use.

Stop the native SQLite stack before backing up. Run `npm run connected:backup -- /path/to/new-backup`. To rehearse recovery, run `PILOT_DATA=/path/to/new-test-data npm run connected:restore -- /path/to/new-backup`, then use the same `PILOT_DATA` with `npm run start:connected`. Existing directories are preserved. The snapshot contains databases and Synapse signing secrets. Keep it private and confirm a test account can sign in and restore its encrypted Vault revisions. For PostgreSQL, coordinate an offline data snapshot with a database-native backup.

Run `node scripts/p2-workshop.mjs` with a separate fresh synthetic account to test two-device synchronization and account deletion.
