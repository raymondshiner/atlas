# Atlas

Atlas runs at https://atlas.shiner.app. It uses React, TypeScript and Vite for the client. A Cloudflare Worker serves the compiled app and handles Google ID verification, catalog searches, RSS, accounts and library synchronization. Cloudflare D1 stores account data.

## Running the project

Use Node 24 or a compatible newer release with the package manager listed in package.json. Run `pnpm install --frozen-lockfile`, then `pnpm build`. The build emits dist and a deployable worker.mjs with compressed assets. Run `node verify.mjs` for isolated database checks. Run `pnpm dev` for a guest-only frontend preview. For local API development, initialize local D1 with schema.sql and run the built Worker with Wrangler. Rebuild after changes. The production Google client must have an authorized origin for a full sign-in test.

This repository ships `wrangler.example.jsonc` instead of a live configuration. Copy it to `wrangler.jsonc` (git-ignored) and fill in your own values before deploying:

| Placeholder | What it is |
|---|---|
| `YOUR_GOOGLE_OAUTH_WEB_CLIENT_ID` | Google OAuth **web client ID**. Public by design (it ships to the browser); no OAuth client secret is required anywhere in this project. |
| `YOUR_D1_DATABASE_ID` | The D1 database UUID backing the `DB` binding. Create it with `wrangler d1 create`, then apply `schema.sql`. |
| `YOUR_RATELIMIT_NAMESPACE_01`–`05` | Cloudflare rate-limiting namespace IDs for the five limiter bindings. |
| `your-domain.example.com` | The custom domain route for the Worker. |

No secrets, API keys or `.env` files are needed to build or run this project. Deploy the rebuilt worker with `pnpm dlx wrangler@latest deploy` only when updating production. The supplied check.mjs is a Windows Edge smoke test that saves a title in a temporary browser profile. Run it from this directory in the original workspace with its work directory present.

## Tracking and sharing

Search across the five catalogs or choose a category. Choose a card to view details, change its cover with an HTTPS image URL, record progress and add private notes in named sections. Multiple ownership formats can be entered separated by commas. A heart can accompany any score or stand alone. Use Library to filter by ownership or sort by rating.

Guest data stays in browser storage. After signing in, use the account menu to import missing guest entries. The Google consent screen currently allows only approved test accounts. New accounts choose a unique handle. Public sharing is off by default. Turning it on exposes titles, cover URLs, scores, hearts and statuses through /u/HANDLE and /api/rss?q=HANDLE. Never put private links in shared cover URLs. Friends can send, accept, decline, cancel or remove requests. Friendship does not grant access to private data.

Use public HTTPS RSS or Atom feeds with final URLs, up to 200 characters and 2 MB. Feeds refresh when opened. Public profile RSS links can also be subscribed to from Atlas. Search accepts Spotify album, playlist and track links. JustWatch opens a US streaming search. There is no background Spotify account sync. Catalog availability depends on third parties. The account save limit is 900,000 characters per library including feeds and notes.

## Project map

- main.tsx handles navigation, search, shelves and guest or account saves.
- Editor.tsx handles tracking and rating. library.ts defines media types, rankings and provider links.
- Community.tsx handles Google login, profiles, friends and subscriptions.
- server/catalog.ts handles provider queries. server/worker.ts contains the API and session handling.
- seed.json and albums.json supply discovery shelves independently of live search.
