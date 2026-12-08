# Mailmodo (promotional email)

Mailmodo sends **promotional** email only. Account email (welcome, password reset, receipts,
cancellation and renewal notices, gift keys) stays on the Google SMTP gateway in `src/lib/mail.ts`.

| Email | Sent by |
|---|---|
| Admin email blast (`/admin/campaigns`) | Mailmodo broadcast to the contact list |
| Win-back (7 days inactive) | Mailmodo, to one contact |
| Upgrade nudge (free users, day 3) | Mailmodo, to one contact |
| Journeys built in the Mailmodo dashboard | Mailmodo, from synced contacts and events |
| Welcome, reset, receipts, renewal, cancel, gift | SMTP (unchanged) |

All three use **one** Mailmodo "shell" campaign. The text is written in OTT, not in Mailmodo:
the blast comes from the admin's blast form, and win-back / upgrade come from the templates in
**Admin → Email Settings → Email Templates** (the same ones the SMTP path uses). OTT sends the
finished `subject` and `body_html` to the campaign; Mailmodo adds its page and unsubscribe footer.

Until an admin enables Mailmodo, promotions keep using SMTP. Either way, users who turned off
**Profile → Email Preferences → Offers & new courses** (`User.marketingEmails`) get no promotions.

## How data reaches Mailmodo

- **Contacts, in real time:** sign-up (password and Google), profile save, plan purchase, renewal,
  cancellation and the preference toggle each push that user to the list (`/addToList`, so
  "added to list" journeys fire).
- **Contacts, nightly:** scheduled job `mailmodo-sync` (after 03:00 IST) pushes every user changed
  since the last run, 100 per call, and re-applies opt-outs. It catches what real time missed,
  e.g. plans that expired. Admin → Email Settings has **Sync changes now** and **Sync all contacts**.
- **Opt-out:** unsubscribes the contact from Mailmodo's *Promotional* email type only
  (`/contacts/updateSubscription`), so Mailmodo enforces it on every promotional campaign and journey.
  Turning it back on resubscribes them.
- **Events** (for journeys): `signed_up` (source), `subscription_purchased` (plan, interval, amount,
  currency), `subscription_renewed` (plan, amount), `subscription_cancelled` (plan, reason),
  `course_completed` (course_id, title).

Contact attributes: `name`, `first_name`, `plan`, `plan_interval`, `plan_status`
(free / active / expired), `plan_expires_at`, `city`, `state`, `country`, `signup_date`,
`last_active_date`, `watch_minutes`, `certificates`. No phone numbers, passwords or tokens.

## One-time setup (per environment: dev and prod separately)

1. **Sender:** Mailmodo → Settings → Sender Settings: add the sender address and put its SPF, DKIM
   and DMARC records in Cloudflare DNS.
2. **API key:** Settings → API Keys. One key for dev, one for prod.
3. **Campaign:** create **one triggered** campaign with email type **Promotional** (so opt-outs
   apply) and sender `noreply@mail.<domain>`. Subject: `{{subject}}`. Body: a single **HTML block**
   containing `{{body_html}}`, plus Mailmodo's unsubscribe footer. Nothing else. Note its ID.
4. **Admin → Email Settings → Mailmodo:** paste the API key, the list name (`ott-users` on prod,
   `ott-users-dev` on dev) and the campaign ID, tick *Send promotional email through Mailmodo*,
   Save, then **Check API key** and **Sync all contacts** (this also links the list ID the blast needs).
5. **Nightly sync:** add `mailmodo-sync` to the stack parameter `ScheduledJobs`.

The key can instead come from the server environment as `MAILMODO_API_KEY` (it then wins over the
saved one and the field is locked). The saved key is never sent to the browser.

## Limits and notes

- Free plan: 1,000 emails/day with Mailmodo branding. A blast to the whole list needs a paid plan.
- Mailmodo allows one batch call at a time; the sync runs them sequentially.
- A broadcast is not retried automatically (a retry could mail the list twice).
- Someone who unsubscribes through Mailmodo's footer link is suppressed in Mailmodo straight away,
  but OTT's toggle does not learn about it (no webhook yet).
