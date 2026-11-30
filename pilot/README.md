# HEXFIELD Connected

Run `npm start` from the repository root with Node.js 24 or later. The Workshop and Connected share [port 4173](http://127.0.0.1:4173/). Open [Connected](http://127.0.0.1:4173/connected) to sign in. The first start creates `pilot/.local/hexfield.sqlite` for accounts, sessions, and encrypted storage.

## Set up GitHub sign-in

1. Register a [GitHub OAuth App](https://github.com/settings/applications/new) named **HEXFIELD**.
2. Set its homepage to `http://127.0.0.1:4173/` and its authorization callback URL to `http://127.0.0.1:4173/auth/github/callback`. Leave device flow disabled.
3. Copy the repository’s `.env.example` to `.env`. Fill in `HEXFIELD_GITHUB_CLIENT_ID` and `HEXFIELD_GITHUB_CLIENT_SECRET` with the app’s ID and a newly generated client secret.
4. Restart `npm start` and select **Continue with GitHub**. The first sign-in creates your HEXFIELD account.

GitHub verifies your identity. HEXFIELD keeps the GitHub account ID and username, and issues its own session cookie. Use **Account** to sign out, revoke other sessions, or delete your account and hosted data. Register a separate OAuth App for the hosted HTTPS site. [Production deployment](../docs/PRODUCTION_DEPLOYMENT.md)

## Storage and sync

- **File Storage** encrypts files up to 25 MiB in the browser using the account ID and a password per file with AESX key derivation. To retrieve a file, select **Download** and enter the same password. SQLite stores the encrypted contents, filename and upload time.
- **Cloud Vault** stores AESX packages and encrypted experiment and lesson exports. Enable the category in **Account → Preferences**. To copy an AESX package already in the browser, use **Saved files → Copy to Cloud Vault**.
- **Secure Links** let recipients download an AESX package until the link expires or reaches its download limit. Use **Copy link** and send the unlock secret separately.
- **Workshop sync** encrypts selected progress, recipes and appearance locally. Enable categories in **Account → Preferences**, then open **Cloud Vault → Workshop sync** and unlock it with the same passphrase on each device.

Run `npm --prefix pilot test` for SQLite, API, and OAuth callback checks and `npm run test:connected-ui` for the browser flow. The test suite supplies a simulated GitHub response.
