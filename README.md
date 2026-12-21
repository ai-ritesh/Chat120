# Chat120

[Open Chat120](https://chat120-sable.vercel.app/) · [How expiry works](#how-expiry-works) · [Local setup](#local-setup) · [Testing](#testing)

Chat120 is an installable web app for sharing messages and files. Start with a one-hour guest ID or choose a permanent profile. You can change who may contact you independently of how long your messages stay.

## Chat and file sharing

- **Public profiles** accept direct chats without a request. **Private profiles** require approval.
- **Delivery and read receipts** show message status. Allow browser notifications to receive alerts while the app is running in the background. Closed-app push is not guaranteed.
- **File previews** work for both the sender and recipient. Download the original for full fidelity.
- **Installation** is available through the browser's install option on supported devices.

| File type | In-app preview |
| --- | --- |
| Excel (.xlsx, .xls) | Spreadsheet grid up to 10 MiB, 500 rows and 50 columns per sheet |
| Word (.docx) | Extracted document text |
| PowerPoint (.pptx, .ppsx) | Extracted slide text in slide-number order |

Word and PowerPoint previews process files up to 32 MiB in the browser. Complex files can exceed extraction limits. Images, animations and original page layouts require the original file. Legacy .doc and .ppt files have no built-in text preview.

## How expiry works

An **ID lifetime** controls account access. A **disappearing-message timer** can remove content earlier. The server enforces these rules even when every browser is closed.

| Sender | What happens to sent messages and attachments |
| --- | --- |
| Public guest | The default content timer is 120 minutes. The ID deadline takes priority if earlier. |
| Private guest or guest with disappearing messages off | Content stays until the ID expires. Switching off the timer does not extend the ID. |
| Permanent profile, timer off | Content stays by default. Another participant's timer cannot expire it. |
| Permanent profile, timer on | Only new outgoing messages and their attachments use the sender's timer. The profile stays. Turning the timer off cancels pending expiry. |

**Example** — A guest starts a one-hour session at 10:00 and sends a file at 10:55. Access expires at 11:00. The next successful cleanup removes the guest's records, sent messages and stored file chunks, even if the guest closed the browser at 10:56. A permanent participant's own untimed messages stay.

[The Vercel schedule](vercel.json) invokes [the cleaner](api/cleanup.js) every 15 minutes. Scheduling delays, outages and plan limits can delay removal. Unfinished temporary uploads expire after 24 hours or at ID expiry, whichever comes first. Cleanup does not erase downloaded copies, Firebase Authentication identities or provider backups.

### Storage planning

Files are stored as Base64 chunks in Neon PostgreSQL. Ten people uploading one 30 MiB file each generate about 400 MiB of encoded data before database overhead. Separate uploads count separately. The server uses an estimated 800 MB live-data budget for large writes to leave headroom on a 1 GB database.

PostgreSQL can reuse space after vacuuming. The dashboard size may remain high even when pages are reusable. Monitor storage, compute and transfer. Consider private object storage for sustained media traffic.

## Local setup

Use Node.js 24, npm, a dedicated Neon development database and a Firebase project with anonymous sign-in enabled. Firebase handles identity. Neon stores profiles, chats, messages and files. The legacy Firestore rules and functions remain for reference. There is no automatic migration or failover.

```sh
npm ci
```

Copy [.env.example](.env.example) to `.env.local` and configure these server variables.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Pooled Neon connection URL with TLS enabled |
| `FIREBASE_PROJECT_ID` | Project ID matching the Firebase client configuration in `firebase-applet-config.json` |

Keep credentials out of Git and browser-exposed `VITE_` variables. **Use a separate development database.** The dev server runs cleanup on startup and every 15 minutes.

```sh
npm run db:init   # Once for a new database
npm run check:db  # Read-only connection, schema, permissions and autovacuum check
npm run dev
```

Open [localhost on port 3100](http://127.0.0.1:3100).

## Testing

Run these commands from the repository root.

| Command | Coverage |
| --- | --- |
| `npm test` | Guest replacement, retention, permanent timers, sign-in errors and alerts |
| `npm run lint` | TypeScript checks |
| `npm run build` | Production bundle |
| `npm run test:storage` | Two ten-guest cycles in disposable PostgreSQL with simulated expiry and manual vacuum |

For the browser test, install the isolated test dependencies and run the harness with Chrome installed. Set `CHROME_PATH` if Chrome is outside the standard Windows installation.

```sh
npm ci --prefix tests/browser
node tests/browser/ui.mjs
```

The harness uses two browser contexts, simulated identities and an isolated database. It checks text delivery, Office previews, byte-for-byte downloads and duplicate attachments. These local tests do not measure live concurrency or hosted scheduler reliability.

## Production on Vercel

1. Build from the repository root using Node.js 24. The production branch is `main`.
2. Set the two server variables above. Keep `DATABASE_URL` sensitive and production-only. The app reads this exact name even if the Neon integration also supplies prefixed variables. Use a separate database for previews.
3. Initialize a new database once. Enable anonymous sign-in for the production domain and verify Vercel Schedules is available. The production build runs [database preflight checks](scripts/preflight.mjs).
4. After deployment, verify the cleanup schedule and look for successful `Neon cleanup` entries in runtime logs. Check guest expiry with disposable accounts after closing both browsers.
5. Configure platform rate limits and usage alerts before broad public access. The API's burst guard operates per instance.

See [server retention logic](server/store.js), [storage tests](tests/storage-cycle.mjs) and [permanent timer tests](tests/permanent-timers.mjs) for implementation details.
