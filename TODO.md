# HEXFIELD release checklist

- [x] Publish the static Workshop on GitHub Pages and verify the production base path, routes and service worker. [Baseline deployment](https://github.com/JawadKotaichh/simple-operations-aes/actions/runs/46306260511)
- [x] Exercise the native Connected backend using PostgreSQL and Synapse, including account lifecycle, federation between local homeservers and isolated restoration. [Test evidence](TEST_RESULTS.md)
- [ ] Validate Android, iOS, representative low-memory hardware, manual assistive technology and novice usability. [Acceptance checklists](docs/RELEASE_ACCEPTANCE.md)
- [ ] Obtain independent AESX and security review, then decide the supported AESX limits.
- [ ] Validate real WebAuthn, Web Push and public federation, measure sustained load and rehearse recovery on the selected VPS before opening Connected to users. [Deployment guide](docs/PRODUCTION_DEPLOYMENT.md)
