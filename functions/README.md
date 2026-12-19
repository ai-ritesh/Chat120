# Chat120 scheduled cleanup

The Firebase function checks every minute for Chat120 IDs whose account timer has ended. It deletes direct chats and their attachments, removes the expired member's messages and profile details from shared groups, and clears associated call records. The function keeps the profile until cleanup succeeds so the next run can retry an interruption. Sessions with account auto-delete disabled have no deadline for this job.

Deploy from the repository root with the Firebase CLI signed in to the Chat120 Firebase project. The project must have the Blaze plan and Cloud Scheduler enabled. The function and Firestore rules must target the same Firestore database as the frontend. If the frontend overrides `VITE_FIREBASE_DATABASE_ID`, set `CHAT120_DATABASE_ID` for the function and update the database in `firebase.json` to match.

```powershell
firebase deploy --project project-d3d7fc7d-5f32-438f-91e --only functions:chat120-retention,firestore:rules
```

Deploy the frontend after the function and rules. To verify the live setup, create a disposable session using the five-minute setting, send an attachment, close the browser, and check that its profile and attachment records disappear after the deadline and the next successful run.

The membership rules require Firebase Anonymous sign-in. Deploy the function, rules, and updated frontend in the same release. Existing IDs linked to Firebase Auth are restored by the updated frontend. IDs without a link require a new session. Group owners can replace a six-digit invite by copying the group's invite link or opening its invite QR code.

If the frontend has already updated and Firebase blocks profile creation, verify that Anonymous sign-in is enabled in Firebase Authentication and deploy the rules to the configured Firestore database. This command deploys only the rules for sign-up and chat access.

```powershell
firebase deploy --project project-d3d7fc7d-5f32-438f-91e --only firestore:rules
```

Run the authorization tests against the local Firestore emulator before deploying the rules.

```powershell
firebase emulators:exec --only firestore --project demo-chat120-security "node tests/firestore-authorization.mjs"
```

For Chrome message notifications, generate a Web Push key pair in Firebase Console under Project settings → Cloud Messaging. Set the public key as `VITE_FIREBASE_VAPID_KEY` in the frontend build environment, then deploy `notifyChat120Message` with the updated rules and app. The web app must be served on HTTPS, and each person can opt in under Profile → Data Privacy. Notification alerts contain no message text.

Chrome users can install Chat120 from the app's Install Chat120 button when Chrome offers installation. A permanent profile keeps its messages and files, including in an archived direct chat after a temporary contact expires. Its sign-in is stored in the browser profile that created the ID.
