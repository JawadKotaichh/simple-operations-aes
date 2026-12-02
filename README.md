# HEXFIELD

HEXFIELD is a browser-based AES-128 workshop for EECE 455/632 Project 6. It lets students step through the cipher, inspect the key schedule, practice individual operations, and compare the effects of changing a message or key. The Workshop is available without an account.

One Node.js server serves the Workshop and Connected. The project also publishes a standalone Workshop on GitHub Pages. [Open the Workshop](https://jawadkotaichh.github.io/simple-operations-aes/) · [Connected setup](pilot/README.md)

## Run locally

Install Node.js 24 or later and run these commands from the repository root.

```sh
npm ci
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Use **Connected** in the navigation to sign in with GitHub after configuring the OAuth credentials. Press `Ctrl+C` to stop the server. [GitHub OAuth setup](pilot/README.md)

## Explore the app

| Page | What you can do |
| --- | --- |
| `/` | Open the AES Lab. |
| `/lab` | Trace AES-128 encryption or decryption round by round, inspect individual bytes, and review all 11 round keys and 44 expanded words. Decrypt takes one ciphertext block in hex or printable ASCII and the original key. `/showcase` and `/explore` also open the Lab. |
| `/academy` | Work through nine lessons with computed examples, practice exercises, and a mastery challenge. |
| `/playground` | Run a trace, compare two executions, and measure the effect of flipping a bit. |
| `/baesball` | Time Eve’s swings to intercept encrypted pitches, try one of three AES keys per hit, and solve the conversation from the recovered clues. |
| `/protect` | Encrypt a file with a password or generated key, then download its AESX package or create a secure link. Open existing AESX packages with their password or key. |
| `/help` | Find guidance on input formats, AESX, local data and offline use. |
| `/connected` | Sign in with GitHub to upload and unlock your encrypted files, create secure links, or sign out. |

For a quick lab check, enter the message `00112233445566778899AABBCCDDEEFF` and key `000102030405060708090A0B0C0D0E0F` in hex. Select **Run AES**. The expected ciphertext is `69C4E0D86A7B0430D8CDB78070B4C55A`. Follow the full instructor walkthrough in the [Project 6 evaluator guide](docs/academic/evaluator-guide.md).

## Verify and build

```sh
npm run verify
npx playwright install chromium
npm run test:browser
npm --prefix pilot test
npm run test:connected-ui
```

`npm run verify` runs syntax checks, lint, type checking, unit tests and static build integrity checks. The browser suites exercise the Lab’s round and key views, Workshop workflows, same-page Connected navigation, simulated GitHub sign-in and encrypted File Storage. Windows uses Microsoft Edge by default. Set `HEXFIELD_BROWSER_CHANNEL` to choose another installed Chromium browser.

Run `npm run build` to generate `dist/` for a static host. Set `HEXFIELD_BASE_PATH=/simple-operations-aes/` for a project path or leave it at `/` for an origin root. Use HTTPS for hosted Web Crypto and offline caching. The local loopback URL already provides a secure browser context. See the [GitHub Pages and native backend guide](docs/PRODUCTION_DEPLOYMENT.md).

## Project layout

| Path | Contents |
| --- | --- |
| `src/aes.js` | Educational AES-128, key expansion, lookup tables, and trace output. |
| `src/app.js`, `src/navigation.js`, `src/exercises.js` | Browser UI, routing, and Academy exercises. |
| `src/aesx-draft.js`, `src/protect-preview.js` | Draft AESX package codec and Encrypt & Open workflows. |
| `server.js`, `sw.js`, `scripts/` | Loopback server, offline app shell, and build and browser checks. |
| `pilot/` | Connected routes, GitHub OAuth, SQLite storage and workspace controls. |
| `test/`, `docs/`, `handoff/` | Automated tests, project records, and original design handoff materials. |

The Lab and Playground reveal intermediate AES values. Use public examples in those tools and sample data in Encrypt & Open. The AESX format and size limits are provisional. [AESX format proposal](docs/decisions/aesx-v1-proposal.md).

All application-level AES operations use the Simple-Operations AES-128 lookup-table engine in `src/aes.js`. The Lab and BAESBALL request traces, while AESX uses the same rounds without recording a trace. AESX implements GCM and Key Wrap around that engine. Web Crypto supplies PBKDF2-SHA-256, SHA-256 and random bytes.

## Project records

- [Project 6 requirements](docs/academic/project-6-requirements.md) and [evaluator guide](docs/academic/evaluator-guide.md)
- [P0 readiness and verification evidence](docs/releases/p0-readiness.md)
- [P1 preview and remaining acceptance work](docs/releases/p1-preview.md)
- [Changelog](CHANGELOG.md) and [open questions](OPEN_QUESTIONS.md)

## Connected

The first start creates `pilot/.local/hexfield.sqlite` for accounts, sessions and encrypted storage. File passwords stay in the browser. Before offering a download, the browser verifies the AESX package with the supplied password. [Connected setup](pilot/README.md) · [Deployment guide](docs/PRODUCTION_DEPLOYMENT.md)
