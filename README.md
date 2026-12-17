# Raw Desire

Raw Desire is a Next.js application backed by Firebase Authentication and
Cloud Firestore. Profile photos and videos are uploaded to Cloudinary; Firebase
stores profile metadata and media URLs.

## Local setup

1. Create a Firebase project, enable **Email/Password** in Authentication, and
   create a Cloud Firestore database.
2. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_FIREBASE_API_KEY`
   and `NEXT_PUBLIC_FIREBASE_PROJECT_ID` from the Firebase web app settings.
3. Configure Cloudinary's cloud name, API key, and API secret. Keep the API
   secret server-only; the app requests a short-lived upload signature from its
   admin-only API route.
4. Deploy the Firestore security rules:

   ```sh
   firebase deploy --only firestore:rules
   ```

5. Create the first account through `/auth`. In the Firebase console, find its
   UID under Authentication and change `users/{uid}.role` to `admin`. Keep its
   `status` as `active`. The Firestore rules prevent clients from assigning
   themselves admin or muse roles.
6. Configure `FIREBASE_SERVICE_ACCOUNT_JSON` as a server-side environment secret
   containing a service account authorized to write Firestore and manage Firebase
   Authentication. It is used to create server-priced bookings, process verified
   payment notifications, and allow administrators to delete client accounts.
   Never prefix this value with `NEXT_PUBLIC_` or commit it.
7. For CCBill, configure these server-side environment variables:

   - `CCBILL_FLEX_ID`: the hosted FlexForm ID.
   - `CCBILL_CLIENT_SUBACC`: the merchant subaccount used by the FlexForm.
   - `CCBILL_CLIENT_ACCNUM`: the matching CCBill account number for webhook validation.
   - `CCBILL_ENCRYPTION_KEY`: the server-only dynamic-pricing/webhook key supplied by CCBill.
   - `CCBILL_WEBHOOK_SECRET`: a unique random token used only in the configured webhook URL.

   Enable Dynamic Pricing for the FlexForm and configure it for a one-time charge
   with no recurring rebills. Configure the `NewSaleSuccess` webhook to call
   `/api/payments/ccbill/webhook` with `clientAccnum`, `clientSubacc`,
   `eventType=NewSaleSuccess`, and the matching `secret` query parameter. Keep
   the webhook URL/token private. The webhook validates the callback token,
   CCBill's dynamic-pricing digest, and the charged USD amount before marking a booking paid.
   Never put CCBill secrets in browser code.
8. In Admin → Platform settings, set the Bitcoin address and optionally upload
   its QR image. Selecting Bitcoin in the booking form shows the receiving
   address, QR code, and a live BTC/USD amount preview. The final quote is
   generated with the booking request. The booking form offers CCBill when
   configured, Bitcoin, and Apple/iTunes, Google Play, Amazon, or Steam gift
   cards for manual review. Gift-card payments round up to the next
   $100 (for example, $130 becomes $200 and $320 becomes $400). Clients may
   submit a code or a JPEG, PNG, or WebP image up to 700 KB; the booking remains
   pending until an administrator verifies the submission. Gift-card evidence
   is stored in the admin-only `giftCardSubmissions` collection. Bitcoin
   clients submit a transaction ID, which an administrator must verify before
   the booking is confirmed.
9. Start the app:

   ```sh
   npm install
   npm run dev
   ```

## Roles and data

- **Admin**: Creates and publishes muse profiles, sets ratings and platform
  settings (including Bitcoin payment details and public support contacts),
  manages hourly rates (default $37 USD for new or unset profiles), overnight
  prices and client accounts, reviews Bitcoin and gift-card payments and refund requests, and
  publishes announcements. Refunds are
  processed manually through the original payment provider or wallet; the
  dashboard records request and review status but does not transfer funds.
  Configured support email, Telegram, and WhatsApp links appear in the public
  footer and client dashboard.
- **Muse**: A reserved account role; muse profiles are created and controlled
  by administrators, not through public registration.
- **Client**: Registers with email/password and must be at least 21. Clients can
  search published muses by name or caste, filter by gender, save favourites,
  request session or overnight bookings for a desired date (including an
  overnight start time), provide a phone number or email and a hotel/meeting
  address, pay through CCBill or Bitcoin, or submit a gift card for manual
  review, and request account deletion. The
  client dashboard (`/dashboard`) shows up to 13 muses per roster page and has
  a side menu for the roster, favourites,
  booking requests, and account settings. Clients may request a refund before
  the scheduled meeting begins. Selecting a muse opens their full profile and
  published photo/video gallery at `/muses/{id}`.

The public Privacy & Billing, VIP Concierge, Refund Policy, and 21+ Compliance
sections describe the current booking and payment flow. Age confirmation is
self-declared; the app does not perform government-ID verification. A refund
request is timestamped for admin review and does not automatically cancel a
booking or issue a payment. VIP Concierge is informational; no paid VIP
subscription checkout is configured.

Only published muses are visible to the public. The public roster is limited to
six profiles; the “Load more” action directs visitors to registration. New muse
profiles are unpublished by default. A muse's optional gallery is limited to
six images/videos; the full name is the only required muse field.

Firestore rules are in `firestore.rules`. Admin role bootstrap is intentionally
manual so there is no public path to privilege escalation. Firebase
Authentication manages credentials; Firestore stores account and application
data, and Cloudinary stores media assets.
