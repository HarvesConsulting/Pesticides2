# Crop Protection activity analytics
The existing header count is shared Firestore profiles minus the administrator, not historical app visits. Open it to see the admin-only dashboard. Daily activity is stored separately under `crop_protection_activity` in the existing named database. It records verified non-admin accounts only, one document per UID and Kyiv calendar day. No anonymous browsing, exact IP, location or raw referral URL is stored. Sources are classified from UTM/referrer; the country is approximate and available only when the Vercel network header is present. Unknown values stay unknown. Visits are approximate sessions after at least 30 minutes since the last recorded activity, or on the next calendar day. Historical app activity cannot be backfilled from profile login timestamps.

## Deployment
1. Publish the new match block in `firestore.rules` to the **same named Firestore database** from firebase-applet-config.json. Preserve every existing application rule (including those used by Tomato Disease Forecaster). A Vercel build alone does not publish database rules. Do not open unauthenticated reads/writes.
2. Deploy the PR through Vercel after review. No new paid API or credentials are required.
3. If rule publication fails, the old application continues to work; analytics recording errors are non-blocking, and the admin dashboard reports the failed query instead of showing fake zeros.

## Acceptance checks
- Admin opens Crop Protection, refreshes and navigates; no new activity document for that administrator.
- A verified test account opens the builder repeatedly: one UID/day, one session, builder present once.
- Open a second device with the same account: the same day's document is reused.
- Open a new module; it is counted once per user per date range, not once per click.
- Try reading another account's activity or listing activity as a regular user: denied.
- Open dashboard as admin; test date filters, search, pagination and Slovak/unknown country code display, English/Ukrainian layout.
- Verify Vercel source and country route returns no raw IP; data without attribution is marked unknown/direct.
- Run the production build and verify that existing calendars, forecast and profile editing still work.
