# HEXFIELD Connected

Connected shares the Workshop’s app shell, navigation, theme and Node server. Accounts, sessions, ciphertext and storage metadata use one SQLite database. The Workshop remains available for the Project 6 demo without an account.

| Capability | Behavior |
| --- | --- |
| Accounts | GitHub OAuth identifies the user. HEXFIELD creates the account at first sign-in and stores revocable browser sessions in SQLite. Account settings list active sessions and support sign-out, revocation, metadata export and deletion. |
| File Storage | The browser encrypts files up to 25 MiB using the file password and account ID. The server stores the encrypted contents, filename and upload time. Downloads are decrypted in the browser using the same file password. |
| Cloud Vault | Store AESX packages and encrypted experiment or lesson exports. Vault records support revision history and share the account’s storage quota. |
| Secure Links | Share an AESX package with an expiry and an optional download limit. Copy the link and provide the AESX password or key separately. A link owner can revoke future access and clear access history. |
| Workshop sync | Opt in to Academy progress, public Playground recipes and appearance. Unlock sync in Cloud Vault using the same passphrase on each device. The browser encrypts snapshots before upload. |
| Account deletion | Revokes sessions and clears the account’s hosted files, Vault records and links. |

The current automated browser suite simulates GitHub responses and exercises the real HEXFIELD server and SQLite store. The hosted OAuth configuration is tracked in release acceptance. [Local setup](../../pilot/README.md) · [Test results](../../TEST_RESULTS.md) · [Release acceptance](../RELEASE_ACCEPTANCE.md)
