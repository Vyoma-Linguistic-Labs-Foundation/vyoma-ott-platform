# Analytics & event tracking plan

Goal: measure the whole customer journey, from the first visit to a paid subscription, in Google Analytics 4 (GA4), loaded through Google Tag Manager (GTM).

## 1. Setup

| What | Where |
|---|---|
| GTM container ID (`GTM-…`) | Admin → **Tracking (GA4 / GTM)**. The site loads GTM on every page. |
| GA4 | Set up **inside GTM** with a *Google tag* using the GA4 Measurement ID, plus the event tags below. Leave the GA4 field in admin empty when GTM is used; otherwise page views are counted twice. |
| Consent | Consent Mode v2. `analytics_storage` starts **denied** and becomes **granted** only when the visitor clicks *Accept* in the cookie banner. Ads storage always stays denied. |
| Personal data | Never sent. The site sends no email, name, phone or user id to GA4. |
| Code | `src/lib/analytics.ts` (events), `src/app/components/AnalyticsTags.tsx` (tags and consent), `src/lib/analytics-config.ts` (IDs) |

### GTM configuration (one-time)
1. **Google tag**
   - Tag ID: your GA4 Measurement ID
   - Trigger: *Initialization – All Pages*
   - Under *Configure your domains*, list the domains from section 5.
2. **GA4 Event tags**
   - Create one tag with Event name `{{Event}}`.
   - Tick *Send Ecommerce data*, with data source *Data Layer*.
   - Add event parameters for `method`, `reason`, `detail`, `item_category`, `item_id`.
   - Trigger: a *Custom Event* matching this regex:
     ```
     ^(sign_up|login|password_reset_requested|password_reset_completed|view_item_list|select_item|begin_checkout|purchase|checkout_exit|consent_granted|consent_denied)$
     ```
3. **Data Layer Variables** for `method`, `reason`, `detail`, `item_category`, `item_id`.
4. Check everything in **GTM Preview** before publishing the container.

## 2. Automatic (no code)
GA4 **enhanced measurement** covers these. Leave it on in GA4 → Data streams.

| Need | Report |
|---|---|
| Visitors, new vs returning | Reports → User acquisition / Engagement |
| Traffic sources | Acquisition → Traffic acquisition (source / medium / campaign) |
| Landing pages | Engagement → Landing page |
| Behaviour | Pages and screens, scrolls, outbound clicks, site search, video engagement |

**Campaigns:** links in emails, ads and social posts must carry UTM tags. For example:

```
?utm_source=mailmodo&utm_medium=email&utm_campaign=diwali2026
```

## 3. Events sent by the site

| Event (GA4 name) | When | Parameters | Where in code |
|---|---|---|---|
| `sign_up` | Account created (email or Google) | `method`: `email` / `google` | `register/RegisterFormClient.tsx`, `login/LoginFormClient.tsx` (Google first login) |
| `login` | Signed in | `method` | `login/LoginFormClient.tsx`, `register/RegisterFormClient.tsx` (Google, existing account) |
| `password_reset_requested` | Reset email requested | – | `forgot-password/page.tsx` |
| `password_reset_completed` | New password saved | – | `reset-password/page.tsx` |
| `view_item_list` | Plans shown on /subscribe; again when the billing period or region changes | `item_list_id=subscription_plans`, `currency`, `ecommerce.items[]` | `subscribe/SubscribeClientPage.tsx` |
| `select_item` | A plan is chosen | `currency`, `ecommerce.items[0]` | `subscribe/SubscribeClientPage.tsx` |
| `begin_checkout` | Razorpay payment window opens | `currency`, `value`, `coupon`, `ecommerce.items[]` | `components/RazorpayCheckoutButton.tsx`, `gift/GiftClientPage.tsx` |
| `purchase` | Payment succeeded in the browser | `ecommerce.transaction_id` (Razorpay payment id), `value`, `currency`, `coupon`, `items[]` | same as above |
| `checkout_exit` | Drop-off: payment window closed, or payment failed | `reason`: `dismissed` / `failed`, `item_category`, `item_id`, `detail` (failure reason) | same as above |
| `consent_granted` / `consent_denied` | Cookie banner choice | – | `components/CookieConsent.tsx` via `setAnalyticsConsent` |

### Items (`ecommerce.items[]`)

| `item_category` | `item_id` | Sent from |
|---|---|---|
| `subscription` | `GOLD_MONTHLY`, `GOLD_YEARLY`, `PLATINUM_MONTHLY`, `PLATINUM_YEARLY` (`item_variant`: `new` / `upgrade`) | /subscribe, Find my plan |
| `course` | course id | /checkout/[id] |
| `gift` | `GIFT_<PLAN>_<INTERVAL>`, with `quantity` | /gift |

### Coupons and offers
`begin_checkout` and `purchase` have a `coupon` parameter. It is filled with the offer code once the Offers & Coupons module (PR #53) is merged. Automatic offers are sent as `AUTO`.

The report to use is GA4 → Monetisation → **Promotions** / coupon dimension.

## 4. Funnel (GA4 → Explore → Funnel exploration)

| Step | Event |
|---|---|
| 1 | `session_start`: visit |
| 2 | `sign_up` or `login` |
| 3 | `view_item_list`: plans seen |
| 4 | `select_item`: plan chosen |
| 5 | `begin_checkout`: payment window opened |
| 6 | `purchase` |

**Drop-offs:**
- Between each pair of steps, from the funnel above.
- Inside the payment step, from `checkout_exit`: break it down by `reason` and `detail`.

**Revenue:** Monetisation → Ecommerce purchases, by `item_id` and `item_category`.

### Mark as key events (conversions) in GA4
- `sign_up`
- `purchase`

## 5. Cross-domain and subdomains
Subdomains of the same domain are measured together automatically: `digitalsanskrit.com`, `new.` and `dev.` share the `_ga` cookie.

List other domains a visitor moves between in the GTM Google tag's *Configure your domains*, for example `digitalsanskrit.com` and `vyomalabs.in`, if users go between them.

Razorpay checkout runs in an overlay on our own page, so it needs no cross-domain setup.

## 6. What is not tracked in the browser
- **Auto-renewals** happen at Razorpay with no visitor on the site, so they do not appear in GA4. Renewal revenue is reported from Admin → Finance (orders/ledger), which is the source of truth for revenue.
- **Payments finished after the browser closed** are activated by the Razorpay webhook. They have no `purchase` event, so GA4 revenue can be slightly below the finance reports.

## 7. Before launch, check
- [ ] GTM container published, with Preview showing every event in section 3
- [ ] GA4 DebugView shows `purchase` with value and items after a test payment on dev
- [ ] Rejecting the cookie banner sends no analytics cookies; accepting the banner starts them
- [ ] `sign_up` and `purchase` marked as key events
- [ ] UTM convention shared with marketing
