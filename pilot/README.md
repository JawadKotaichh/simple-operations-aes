# HEXFIELD Connected

Run `npm start` from the repository root with Node.js 24 or later. The Workshop and Connected share [port 4173](http://127.0.0.1:4173/). Open [Connected](http://127.0.0.1:4173/connected) to sign in. The first start creates `pilot/.local/hexfield.sqlite` for accounts, sessions, and encrypted storage.

## Set up GitHub sign-in

1. Register a [GitHub OAuth App](https://github.com/settings/applications/new) named **HEXFIELD**.
2. Set its homepage to `http://127.0.0.1:4173/` and its authorization callback URL to `http://127.0.0.1:4173/auth/github/callback`. Leave device flow disabled.
3. Copy the repository’s `.env.example` to `.env`. Fill in `HEXFIELD_GITHUB_CLIENT_ID` and `HEXFIELD_GITHUB_CLIENT_SECRET` with the app’s ID and a newly generated client secret.
4. Restart `npm start` and select **Continue with GitHub**. The first sign-in creates your HEXFIELD account.

GitHub verifies your identity. HEXFIELD keeps the GitHub account ID and username, and issues its own session cookie. Use **Account** to sign out. Register a separate OAuth App for the hosted HTTPS site. [Production deployment](../docs/PRODUCTION_DEPLOYMENT.md)

## Files and links

- **File Storage** encrypts files up to 25 MiB in the browser. Select **Download** and enter the same file password to retrieve one. The browser derives the unlock key and verifies the encrypted package before offering any bytes for download. SQLite stores the encrypted package, filename and upload time.
- **Secure Links** let recipients download an AESX package until the link expires. Use **Share secure link** after encrypting a file, or choose an existing AESX package from Secure Links. Send the password or generated key separately.

Run `npm --prefix pilot test` for SQLite, API, and OAuth callback checks and `npm run test:connected-ui` for the browser flow. The test suite supplies a simulated GitHub response.
