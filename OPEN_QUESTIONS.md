# Outstanding release decisions

- Choose a native Linux VPS, the gateway DNS name and a durable Matrix server name. Approve the Connected production launch and any DNS changes separately.
- Provision a WebAuthn-capable OIDC client if needed, a Synapse reconciliation administrator, Web Push configuration and off-host encrypted backup custody. Validate WebAuthn and push delivery using the chosen providers.
- Confirm production load, retention and recovery objectives. Run the host-specific capacity and restore drills with the proposed database and media storage.
- Complete Android, iOS, low-memory, screen-reader and novice acceptance. Commission independent AESX interoperability and security review before freezing AESX limits or signing off Connected.

See [release acceptance](docs/RELEASE_ACCEPTANCE.md) for evidence and checklists.
