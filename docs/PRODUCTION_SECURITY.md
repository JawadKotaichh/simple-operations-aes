# HEXFIELD security boundaries

The Node server uses the GitHub OAuth authorization code flow with state and PKCE. GitHub identifies the account. HEXFIELD keeps the GitHub user ID and username, and retains only a digest of each local session token. HTTPS sessions use secure, HttpOnly cookies. Session-sensitive requests are bound to the initiating HEXFIELD session.

File Storage, Cloud Vault, and Secure Links use owner-scoped storage and the existing AESX package format. The server handles ciphertext and the metadata needed for listings and access control. The Workshop service worker caches the offline app shell. Connected authentication and storage routes bypass that cache.

Verify the deployed callback and sign-in, session revocation, account deletion, cross-account access, decryption, and database restart behavior with disposable data. Keep OAuth credentials and database files out of public artifacts. An independent security review remains pending.
