# Deploy HEXFIELD

The Node 24 server serves both the Workshop and Connected on port 4173 and creates a single SQLite database. On a Linux host, Caddy exposes the site over HTTPS and forwards to Node on loopback.

1. Install Node.js 24 and run `sudo bash scripts/deploy/prepare-server.sh`.
2. Install the selected commit with `sudo bash scripts/deploy/install-gateway.sh <commit>`.
3. Register a [GitHub OAuth App](https://github.com/settings/applications/new) for the deployed site. Use the public HTTPS origin as the homepage and the same origin followed by `/auth/github/callback` as the authorization callback URL.
4. Set `HEXFIELD_PUBLIC_ORIGIN`, `HEXFIELD_GITHUB_CLIENT_ID`, and `HEXFIELD_GITHUB_CLIENT_SECRET` in `/etc/hexfield/gateway.env`. The default service database is `/var/lib/hexfield-db/hexfield.sqlite`.
5. Configure Caddy with `sudo bash scripts/deploy/configure-proxy.sh <hostname>`. If the host already serves sites, merge the HEXFIELD site block into the existing Caddyfile and use `--use-existing`. Point DNS at the host, allow TCP ports 80 and 443, and leave 4173 on loopback.
6. Start the site with `sudo systemctl enable --now hexfield-gateway caddy`. Check with `bash scripts/deploy/verify-deployment.sh https://<hostname>` and complete one GitHub sign-in at `/connected`.

An installation upgrading from the previous two-service test setup should stop the old Synapse service and point HEXFIELD at a fresh database path. Old Matrix accounts and their data have no automatic migration.

## Publish a static Workshop

`npm run build` generates the standalone Workshop for static hosting such as GitHub Pages. It can link to the hosted site when `HEXFIELD_CONNECTED_ORIGIN` is configured at build time. If you use the cross-site sync bridge, set `HEXFIELD_WORKSHOP_ORIGIN` on the server to the static Workshop’s HTTPS origin.
