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
6. To allow administrators to permanently delete client accounts, configure
   `FIREBASE_SERVICE_ACCOUNT_JSON` as a server-side environment secret with a
   service account authorized to manage Firebase Authentication and Firestore.
   Never prefix this value with `NEXT_PUBLIC_` or commit it.
7. Start the app:

   ```sh
   npm install
   npm run dev
   ```

## Roles and data

- **Admin**: Creates and publishes muse profiles, sets ratings and platform
  settings, publishes announcements, and manages client accounts.
- **Muse**: A reserved account role; muse profiles are created and controlled
  by administrators, not through public registration.
- **Client**: Registers with email/password and must be at least 21. Clients can
  search published muses by name or caste, filter by gender, save favourites,
  request bookings, and request account deletion. The client dashboard
  (`/dashboard`) has tabs for the roster, favourites, booking requests, and
  account settings. Selecting a muse opens their full profile and published
  photo/video gallery at `/muses/{id}`.

Only published muses are visible to the public. The public roster is limited to
six profiles; the “Load more” action directs visitors to registration. New muse
profiles are unpublished by default. A muse's optional gallery is limited to
six images/videos; the full name is the only required muse field.

Firestore rules are in `firestore.rules`. Admin role bootstrap is intentionally
manual so there is no public path to privilege escalation. Firebase
Authentication manages credentials; Firestore stores account and application
data, and Cloudinary stores media assets.
