# Release acceptance

| Scope | Evidence and status |
| --- | --- |
| Project 6 | Coverage verified for the AES-128 lookup tables, hex inputs, separate round and key selection and 4×4 byte matrices. [Evaluator guide](academic/evaluator-guide.md) · [Requirements and evidence](academic/project-6-requirements.md) |
| Workshop | Node and Edge checks cover the Lab, Academy, Playground, AESX, Saved files, Keys, responsive layout, automated accessibility and offline use. [Test results](../TEST_RESULTS.md) |
| Connected | SQLite and API tests cover session lifecycle, owner-scoped storage and Secure Links. Edge tests exercise the shared router, GitHub sign-in with simulated provider responses, link creation and redemption, Workshop sync and encrypted File Storage. [Connected capabilities](releases/p2-pilot.md) |
| Hosted Workshop | GitHub Pages publishes the static Workshop from main. The baseline run verified homepage, Academy and service-worker responses at the project subpath. [Baseline Pages run](https://github.com/JawadKotaichh/simple-operations-aes/actions/runs/46306260511) |
| Hosted Connected | Caddy and systemd configuration is available for the single Node service. Hosted startup and live GitHub authorization on the final HTTPS origin are pending. [Deployment guide](PRODUCTION_DEPLOYMENT.md) |
| Manual and independent review | Physical Android and iOS, representative constrained devices, screen-reader checks, novice testing and independent AESX/security acceptance are pending. |

Manual checklists cover [physical devices](MOBILE_ACCEPTANCE.md), [accessibility](ACCESSIBILITY_ACCEPTANCE.md), [novice usability](NOVICE_USABILITY_TESTING.md), [AESX validation](AESX_FINAL_VALIDATION.md), and [independent security review](PRODUCTION_SECURITY.md).
