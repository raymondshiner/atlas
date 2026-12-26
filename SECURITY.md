# Atlas security and recovery review

This review covers the local Worker, client, D1 schema and deployment configuration. It includes read-only Cloudflare recovery metadata, synthetic account tests, browser tests with intercepted network traffic and a production dependency advisory check. It does not certify the live application or include a live restore.

## Traffic controls

| Scope | Key | Requests per minute |
| --- | --- | ---: |
| All API routes | Network address | 240 |
| Google login | Network address | 12 |
| Feed retrieval | Network address | 60 |
| Account changes including saves and friends | Account | 60 |
| Account deletion | Account | 5 |

The overall limit applies first, including to logout. Sign-out is exempt from the account change limit. Static pages, including the privacy notice, bypass the API limits. The browser receives HTTP 429 with a 60-second retry hint when a counter denies a request. Counters use hashed keys. Hashing does not guarantee anonymity.

[Cloudflare rate limits](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) are approximate and local to each Cloudflare location. People behind a shared network share the network limits. Monitor aggregate 429 counts and adjust if legitimate searches or feed refreshes are interrupted. Keep all five bindings in wrangler.jsonc when releasing. A Worker upload without them will fail API requests.

## Data recovery

Cloudflare returned a current Time Travel bookmark for atlas-library. The account's Workers plan was not confirmed. [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) provides up to seven days on Free or thirty on Paid, limited by the database age. Use the shorter planning window until verified. No independent backup or scheduled export was verified or created.

Before a production recovery, restrict writes and public access, record the current bookmark and identify the last known good minute. Get explicit authorization for the recovery point and any resulting loss of newer data. Rehearse recovery on an isolated test database. A production rewind can bring back expired or revoked sessions, deleted accounts, old sharing preferences and removed notes. Invalidate restored sessions and reconcile deletions and sharing changes before allowing access. If reconciliation is uncertain, keep public sharing disabled. Atlas currently lacks an independent deletion ledger.

## Checks and release gaps

- The Worker verifies Google ID tokens, uses secure HTTP-only cookies, validates the request origin for mutations, binds SQL parameters and limits public fields. Account removal uses a database batch. Successful sign-in clears expired session records.
- The browser policy limits script sources, framing and form submissions. Custom covers still allow HTTPS image hosts. Third-party images and external feed subscriptions require ongoing privacy review.
- Run `pnpm build`, `node verify.mjs` and `node verify-privacy.mjs` for local checks. The latter uses Edge on Windows. The dependency check uses `pnpm audit --prod`.
- Before publication, confirm the Workers plan, log retention and privacy contact. Test real Google login under the new browser policy with a test user, check actual edge counters in staging, and rehearse recovery. Production changes remain pending.
