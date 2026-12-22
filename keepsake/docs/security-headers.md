# Security headers and third-party requests

Added 2026-10-10 on `codex/foundations-and-seasons`.

## What the app asks other sites for
Nothing at page load. Fonts are self-hosted (`public/fonts`, `src/fonts.css`), so visitors' addresses are no longer sent to Google. Other hosts are contacted only when a user uses an optional feature:

| Host | When |
| --- | --- |
| `open.spotify.com`, `api.spotify.com`, `accounts.spotify.com`, `sdk.scdn.co` | Spotify embed or sign-in |
| `w.soundcloud.com`, `*.sndcdn.com` | SoundCloud player |
| `127.0.0.1` / `localhost` | Importing a phone scan from the user's own computer |

The CSP in `public/_headers` lists exactly these. `scripts/check-security-headers.mjs` fails if the page, the stylesheet or the headers file mention any other host.

## Enforced
Since November 9, 2026 the policy is enforced (`Content-Security-Policy`). The built app was loaded under it in Chromium with no violations. Spotify and SoundCloud could not be reached from the build machine, so check them once on the hosted site: if one stops playing, the browser console names the blocked address to add. `frame-src` includes `sdk.scdn.co` because the Spotify playback SDK runs in an iframe from there. Importing a phone scan works at `http://127.0.0.1` or `localhost` (the receiver runs on the same computer); a LAN address typed into the app is blocked. Known compromise: `style-src 'unsafe-inline'` because React sets inline styles.

The Supabase API (`https://*.supabase.co`, `wss://*.supabase.co`) is in `connect-src` for account sign-in and backup; it is only contacted once someone signs in. Add it to `img-src` when visiting a friend shows server photos.

## Permissions the app does not use
The app never uses location, camera, microphone or notifications (no code references them). `Permissions-Policy` switches them off, which also backs the rule that Keepsake never reads photo or user location.

## Hosting
`_headers` is read by Cloudflare Pages and Netlify. Other hosts need the same headers set in their own configuration. The private test site is on Cloudflare Pages (below).

## Private test site
Since December 22, 2026 the Cloudflare Pages project `keepsakeroom` builds `codex/foundations-and-seasons` to `keepsakeroom.pages.dev`; every merge into that branch publishes. The Supabase settings are not set there, so sign-in is hidden.

`functions/_middleware.js` asks every visitor for one shared password and remembers them for 30 days. The password is the `SITE_PASSWORD` secret in the Pages project (Settings > Variables and secrets); a new value takes effect on the next deployment and signs everyone out. With no password set, the site stays locked. Keep the project's Runtime setting on "Fail closed", so the site also stays locked if the free daily request limit runs out. There is no limit on guesses, so use a long password. Local development is unaffected. Delete the file to open the site to everyone. Checked by `scripts/check-site-lock.mjs`.

### Feedback
The yellow "Give feedback" tab (`src/components/Feedback.tsx`) is on every screen except during the welcome tour. It posts to `functions/api/feedback.js`, behind the same password, which adds a row to the `feedback` table in the Cloudflare D1 database `keepsake-feedback` (bound to the Pages project as `FEEDBACK_DB`; table in `cloudflare/feedback.sql`). A row holds the kind of note, the message, an optional name, the screen and room, the window size and the browser type. No photos, books or addresses are sent. Read the notes in the Cloudflare dashboard under Storage & databases > D1. Locally (`npm run dev`) there is no database, so sending says it failed. Checked by `scripts/check-feedback.mjs`. To remove it, delete those files and the `<Feedback />` lines in `App.tsx`.
