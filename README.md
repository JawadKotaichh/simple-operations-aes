# HEXFIELD

HEXFIELD is a browser-based AES-128 workshop for EECE 455/632 Project 6. It lets students step through the cipher, inspect the key schedule, practice individual operations, and compare the effects of changing a message or key. The local app requires no account.

The public site hosts the standalone Workshop. Connected accounts, Cloud Vault, Secure Links and Workshop sync use the separately configured native gateway. [Open the Workshop](https://jawadkotaichh.github.io/simple-operations-aes/) · [Connected setup](docs/PRODUCTION_DEPLOYMENT.md)

## Run locally

Install Node.js 20 or later and run these commands from the repository root.

```sh
npm ci
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Press `Ctrl+C` to stop the server. If port 4173 is busy, set `PORT` before starting. For example, in PowerShell run `$env:PORT = '4174'` and then `npm start`.

## Explore the app

| Page | What you can do |
| --- | --- |
| `/` | Open the AES Lab. |
| `/lab` | Trace AES-128 encryption round by round, inspect individual bytes, and review all 11 round keys and 44 expanded words. `/showcase` and `/explore` also open the Lab. |
| `/academy` | Work through nine lessons with computed examples, practice exercises, and a mastery challenge. |
| `/playground` | Run a trace, compare two executions, and measure the effect of flipping a bit. |
| `/protect` | Encrypt text or files with a password, or open an AESX file. Key and batch options are under Advanced. |
| `/saved` | Search, open, download, rename, import, and remove encrypted files saved in this browser. |
| `/keys` | Generate or import a key, save it with password protection, or unlock an existing saved key. |
| `/help` | Find tool guidance and reference verification. |

For a quick lab check, enter the message `00112233445566778899AABBCCDDEEFF` and key `000102030405060708090A0B0C0D0E0F` in hex. Select **Run AES**. The expected ciphertext is `69C4E0D86A7B0430D8CDB78070B4C55A`. Follow the full instructor walkthrough in the [Project 6 evaluator guide](docs/academic/evaluator-guide.md).

## Verify and build

```sh
npm run verify
npx playwright install chromium
npm run test:browser
npm ci --prefix pilot
npm --prefix pilot run build
npm run test:connected-ui
```

`npm run verify` runs syntax checks, lint, type checking, unit tests, and static build integrity checks. The Playwright suites cover AES stages, guided lessons, comparison, keyboard interaction, accessibility, offline behavior, AESX round trips and cancellation. The connected UI check uses an isolated gateway for sign-in validation and fixture panels for layout; the `p2-*` scripts test real Matrix sessions. On Windows, the browser suites use Microsoft Edge by default; `HEXFIELD_BROWSER_CHANNEL` can select another installed Chromium browser.

GitHub Actions runs verification on Ubuntu, current Workshop and connected UI browser checks on Windows, and native Synapse/PostgreSQL integration and restore checks on Linux.

Run `npm run build` to generate `dist/` for a static host. Set `HEXFIELD_BASE_PATH=/simple-operations-aes/` for a project path or leave it at `/` for an origin root. Use HTTPS for hosted Web Crypto and offline caching. The local loopback URL already provides a secure browser context. See the [GitHub Pages and native backend guide](docs/PRODUCTION_DEPLOYMENT.md).

## Project layout

| Path | Contents |
| --- | --- |
| `src/aes.js` | Educational AES-128, key expansion, lookup tables, and trace output. |
| `src/app.js`, `src/navigation.js`, `src/exercises.js` | Browser UI, routing, and Academy exercises. |
| `src/aesx-draft.js`, `src/protect-preview.js` | Draft AESX package codec and Encrypt & Open workflows. |
| `server.js`, `sw.js`, `scripts/` | Loopback server, offline app shell, and build and browser checks. |
| `test/`, `docs/`, `handoff/` | Automated tests, project records, and original design handoff materials. |

The Lab and Playground reveal intermediate AES values. Use public examples in those tools and sample data in Encrypt & Open. The AESX format and size limits are provisional. [AESX format proposal](docs/decisions/aesx-v1-proposal.md).

## Project records

- [Project 6 requirements](docs/academic/project-6-requirements.md) and [evaluator guide](docs/academic/evaluator-guide.md)
- [P0 readiness and verification evidence](docs/releases/p0-readiness.md)
- [P1 preview and remaining acceptance work](docs/releases/p1-preview.md)
- [Changelog](CHANGELOG.md) and [open questions](OPEN_QUESTIONS.md)

## Connected pilot

The local P2 workspace includes accounts, Cloud Vault, Secure Links and opt-in Workshop sync. After installing the native Synapse dependency, `npm run start:connected` starts the workshop, gateway, and homeserver. See the [connected pilot setup](pilot/README.md) and [release acceptance record](docs/releases/p2-pilot.md).

The native production configuration uses independent PostgreSQL databases, systemd, private Synapse identity data and Caddy. See the [production deployment](docs/PRODUCTION_DEPLOYMENT.md), [database migration](docs/DATABASE_MIGRATION.md), and [release acceptance](docs/RELEASE_ACCEPTANCE.md) records.
