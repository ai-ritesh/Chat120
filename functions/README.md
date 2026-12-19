# Chat120 scheduled cleanup

These are local implementations until a hosted scheduler is enabled. Use one scheduler to avoid duplicate jobs.

- The account cleaner selects expired temporary IDs and manual deletion markers. In shared chats it removes the expired sender’s messages and attachments and preserves the other sender’s history. The profile remains available for retries until cleanup succeeds.
- The message cleaner runs separately. It checks the temporary sender’s profile and the chat timer before deleting a message and its Firestore file chunks together. It skips permanent IDs, private profiles, incomplete uploads and disabled timers. Account expiry still removes temporary data.
- GitHub Actions runs both passes every five minutes when authorized and configured. Alternatively the Firebase schedules run account cleanup every minute and message cleanup every five minutes. Processing can be delayed until a successful run. The Windows task only runs when the PC is available.
- For local tests use node tests/account-cleaner.mjs, node tests/message-cleaner.mjs, node tests/browser-alerts.mjs and node tests/notifications.mjs. With a loopback Firestore emulator and FIRESTORE_EMULATOR_HOST set, run node tests/firestore-authorization.mjs.

Message alerts work with Chat120 open after the user grants permission. For closed-tab push, configure VITE_FIREBASE_VAPID_KEY with the Firebase web push public key before building the frontend and deploy notifyChat120Message.

Deploy from the repository root with the Firebase CLI signed in to the Chat120 Firebase project. The project must have the Blaze plan and Cloud Scheduler enabled. The function and Firestore rules must target the same Firestore database as the frontend. If the frontend overrides `VITE_FIREBASE_DATABASE_ID`, set `CHAT120_DATABASE_ID` for the function and update the database in `firebase.json` to match.

```powershell
firebase deploy --project project-d3d7fc7d-5f32-438f-91e --only functions:chat120-retention,firestore:rules
```

Deploy the frontend after the function and rules. To verify the live setup, create a disposable session using the five-minute setting, send an attachment, close the browser, and check that its profile and attachment records disappear after the deadline and the next successful run.

## Closed-app message alerts

Run these checks from the repository root. They do not send notifications or deploy anything.

```powershell
node tests/notifications.mjs
node tests/push-config.mjs
```

The second check reads production settings locally and checks the public key format. It cannot confirm project permissions, live settings, or browser delivery.

1. Verify access to Firebase project `project-d3d7fc7d-5f32-438f-91e` and its named database. Check the existing web push certificate under [Cloud Messaging](https://console.firebase.google.com/project/project-d3d7fc7d-5f32-438f-91e/settings/cloudmessaging). Reuse it if available. Get approval before generating a missing key pair. Never rotate an existing key during setup.
2. Verify the FCM registration and messaging APIs, function billing, and the function identity’s access to the named database and messaging service. Keep private credentials out of the app.
3. With approval, set only the public key as `VITE_FIREBASE_VAPID_KEY` in the Production environment for Vercel project `ai-ritesh/chat120`. Keep the emulator flag off. For a local build, use an ignored `.env.production.local` file.
4. Review live rules and confirm that the app version supports account sessions before deploying any rules. The notification sender is `notifyChat120Message` in codebase `chat120-retention`. The full cleanup command above would also deploy the deletion schedule. Scope notification work to the sender and necessary compatible rules. Get approval before deploying or pushing to GitHub, which may trigger a Vercel build.
5. After the approved frontend build, verify that /sw.js serves JavaScript over HTTPS. In Profile → Data, enable alerts and grant browser permission. Confirm the browser reports that it registered. Close every Chat120 tab and app window. From a second consenting test account, send one message. Confirm one alert appears, opens the right conversation, and hides the message contents. Repeat with alerts off and verify no alert appears. Fully quitting or force-stopping a browser may prevent delivery.

## Optional scheduled cleanup without Cloud Functions

The local workflow at `.github/workflows/chat120-cleanup.yml` is inactive by default. Use only one scheduler. A manual run checks for expired records without modifying them. Never enable cleanup while the old permissive rules are active. Review existing expiration dates before activating it because the first scheduled run can permanently delete previously expired records.

1. Before publishing, check the repository's Actions allowance and Firestore quotas. A five-minute schedule requests 288 jobs per day. Jobs can be delayed or skipped. This cannot guarantee erasure exactly at the two-hour deadline.
2. With separate approval, configure Google Workload Identity Federation for GitHub Actions. Restrict trust to the repository and owner numeric IDs, the cleanup workflow on refs/heads/main, and the schedule and workflow_dispatch events. Scope Firestore read, list, update and delete permissions to the Chat120 database. Do not use a downloaded private key. Set the GitHub Actions variable CHAT120_WIF_PROVIDER to the full provider resource name.
3. After approval to upload the workflow, keep CHAT120_CLEANUP_ENABLED unset. Run the manual check first. Confirm the intended database, test on disposable data, and coordinate the new rules and compatible frontend before enabling deletion.
4. Only after explicit authorization to delete expired data, set CHAT120_CLEANUP_ENABLED to true. Verify a scheduled run removes a disposable expired profile and file chunks and preserves permanent records. Monitor failures and missed schedules. Unset the variable to stop future runs.
5. This cleanup covers Firestore records. It does not remove anonymous Firebase Authentication accounts, device downloads, or backups.

For a local dry run, set FIRESTORE_EMULATOR_HOST to a loopback emulator and run node functions/run-cleanup.js. The --test-purge argument deletes expired test data only in the local demo-chat120-security project.

## Windows account cleaner

The installed **Chat120 Expired Account Cleaner** task runs every 15 minutes as the signed-in Windows user. Chrome can be closed. The PC must be awake, online and signed in, with a working Firebase CLI login. This is a separate scheduler from GitHub Actions and Cloud Functions. Keep the other schedulers off while using it.

Windows runs a copy under `%LOCALAPPDATA%\Chat120\AccountCleaner`. The last result is in `last-run.log`. Task Scheduler can start, disable or remove the task. The file `firebase-tools.path` points to the Firebase CLI package in the local npm cache. If that cache is removed, reinstall the CLI and update this path. Project edits do not automatically update the installed copy.

For a read-only check from the project folder, run the following in PowerShell.

```powershell
$env:CHAT120_FIREBASE_TOOLS = (Get-Content -Raw "$env:LOCALAPPDATA\Chat120\AccountCleaner\firebase-tools.path").Trim()
node functions/clean-expired.mjs
```

The Windows cleaner only selects positive integer expiry timestamps at or before Firestore server time. It never deletes by name or inactivity. It checks the planned writes again before committing and uses each record’s update time as a precondition. Concurrent edits cancel the batch for retry. Plans above 450 writes or 8 MB stop for manual review. It covers Chat120 Firestore records, not Firebase Authentication, external storage, downloads or backups. On large databases, scans of messages and chunk metadata can consume significant read quota.
