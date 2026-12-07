# Push notifications (OneSignal)

Browser push goes through OneSignal. In-app notifications (the bell) are separate and unchanged.

## What is sent

| Notification | Who gets it | Respects "Offers & new courses" | Link |
|---|---|---|---|
| Plan expiring (lifecycle job) | that user | no (account notice) | `/subscribe` |
| Certificate earned | that user | no (account notice) | `/certificate/<code>` |
| Win-back, 7 days inactive (lifecycle job) | that user | yes | `/` |
| New course broadcast (Admin → Courses) | everyone subscribed | yes | `/watch/<id>` |
| Admin push blast (Admin → Campaigns) | everyone subscribed | yes | the URL entered |
| Anything sent from the OneSignal dashboard | the segment chosen there | target tag `promotions = on` for offers | — |

Account notices carry an idempotency key, so a re-run job never sends the same one twice.

## How it works

- **Keys:** `ONESIGNAL_APP_ID` and `ONESIGNAL_API_KEY` (REST API key) in the database, saved in
  Admin → Campaigns → OneSignal. The REST key never reaches the browser. Until both are saved,
  nothing is sent and the profile shows "not available yet".
- **Browser:** `OneSignalRegistry` loads the OneSignal Web SDK v16. OneSignal's service worker is
  `public/push/onesignal/OneSignalSDKWorker.js` with scope `/push/onesignal/`, so it never touches
  `/sw.js` (offline downloads and app shell). The old VAPID push handlers were removed from `/sw.js`.
- **Linking users:** on each navigation the browser reads `/api/auth/status`; a signed-in user is
  linked with `OneSignal.login(user.id)`, so the server targets `external_id = User.id` on all their
  devices. Logging out unlinks the browser (`OneSignal.logout()`).
- **Tags** (for dashboard segments): `plan` (FREE / GOLD / PLATINUM) and `promotions` (`on` / `off`,
  from `User.pushOffers`; anonymous subscribers are `on`).
- **Permission prompt:** OneSignal's slidedown after the 3rd page view and 20 seconds. Users can also
  turn push on or off per device, and offers on or off for their account, in Profile → Notifications.

## One-time setup (per environment)

1. Create a OneSignal app → Web → **Custom Code** integration, site URL `https://new.digitalsanskrit.com`
   (dev needs its own app and HTTPS; browsers do not allow push on plain HTTP).
2. Copy the **App ID** and create a **REST API key** (Settings → Keys & IDs).
3. Admin → Campaigns → OneSignal: paste both and Save.
4. Open the site, allow notifications, and send a test from Admin → Campaigns.

## Notes

- iPhone/iPad: Safari only allows web push for sites added to the Home Screen (iOS 16.4+).
- Without OneSignal Identity Verification, a browser could link itself to another user's id and
  receive that user's account notices (plan expiry, certificate). They contain no personal data;
  enabling Identity Verification (server-signed JWT for `login`) is a follow-up.
- `PushSubscription` table and the `web-push` package are no longer used and can be dropped later.
