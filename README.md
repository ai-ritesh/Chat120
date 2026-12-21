# Chat120

The main branch runs the Neon edition on the existing Chat120 Vercel project. Firebase Authentication still handles guest sign-in. Chat history, profiles and files now use Neon. Existing Firestore data stays separate. The old functions directory and Firestore rules are retained for reference and excluded from deployment.

## Production releases

1. Push reviewed updates to main. Vercel builds from the repository root with npm and Node 24.
2. Keep DATABASE_URL sensitive and production-only. Set FIREBASE_PROJECT_ID to match firebase-applet-config.json. Never commit .env.local. Use a separate database for preview and local development.
3. The production table is initialized. For a new empty database run npm run db:init once.
4. Keep Firebase anonymous authentication enabled for the site.
5. Deploy or redeploy after setting variables. The production build checks the database connection, schema, permissions and automatic vacuuming. A failed check stops the build. Enable Vercel Schedules if it is unavailable on the team.
6. In Vercel, open Schedules and confirm cleanup runs every 15 minutes. Check runtime logs for Neon cleanup. A ready deployment alone does not prove scheduled runs succeeded. Use two test browsers for private approval, public chat, file sharing, receipts and a five-minute guest expiry. Close both browsers and check that the scheduled job removes the temporary records while preserving the permanent sender's messages.
7. Before broad public access, configure platform rate limits and alerts for function requests, Neon compute, storage and transfer. The API has a per-instance burst guard. Production traffic across instances needs platform controls. Keep the local dev server stopped when production owns the same database.

## Local verification

Use Node 24. Run npm ci and copy .env.example to .env.local with the pooled Neon URL. Run npm run check:db to perform a read-only check. Run npm test, npm run lint and npm run build. Run npm run dev for http://127.0.0.1:3100. The development server runs cleanup at startup and every 15 minutes while running.

## Retention and limits

- Temporary IDs default to one hour. Server access expires at the deadline. Physical cleanup runs on the next successful scheduled check. Schedule jitter, outages and plan limits can delay deletion.
- Public temporary senders default to two hours for messages and completed uploads. Private or Off prevents early deletion. Expiring the ID removes its own content even with Off enabled. Unfinished temporary uploads are discarded after 24 hours or on ID expiry, whichever comes first.
- Permanent senders keep their own content. Shared chats can be archived. Neon deletion does not delete Firebase Authentication identities, recipient downloads or provider backups.
- PostgreSQL can reuse space after vacuum. The reported size may stay high even when reusable pages exist. The large-write guard estimates an 800 MB live-data budget to leave room inside 1 GB. This is a precaution, not a capacity guarantee. Base64 attachments require extra storage. Use private object storage for sustained media traffic.
- The test suite covers 60 guest records and 60 replacements with one permanent sender. This is a functional test. It does not establish throughput for 60 live browsers. Polling uses compute and transfer. Calls, closed-app push and end-to-end browser behavior require separate live validation. There is no Firestore failover or automatic migration.
