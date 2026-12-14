# Smart Seva Mobile

Expo + React Native app for student and role-based administrator workflows.
Supabase access and refresh tokens are stored using Expo SecureStore; the app
never connects directly to the database.

## Run locally

1. Copy `.env.example` to `.env`.
2. Set `EXPO_PUBLIC_API_URL` to the Flask API URL. For a physical phone, use
   your development computer's LAN IP instead of `localhost`.
3. Start the API using the steps in `../backend/README.md`.
4. Install dependencies and start Expo:

   ```powershell
   npm install
   npx expo install --fix
   npx expo start
   ```

Use the Expo Go app to scan the development QR code. The API URL is public
configuration; never put Supabase database credentials or service-role keys
in `EXPO_PUBLIC_*` variables.

The app calls `POST /api/auth/login`, `POST /api/auth/signup`,
`POST /api/auth/refresh`, and the protected `/api/mobile/page` and
`/api/mobile/action` routes. Existing Flask page handlers render the legacy
screens and validate submitted forms, while the React Native client presents
their content and fields using native controls. Role-based menus expose the
student dashboard, seva, paath, pantry, events, calendar, impact, profile, and
notifications, or the appropriate administrator management pages.
The mobile shell also includes the Seva Bot, the site QR code, larger-text
accessibility control, and the built-in Punjabi phrase translation toggle.

The login contract is a `session` object containing Supabase access/refresh
tokens alongside a `user` profile. Sign-up may return a null session when
Supabase email confirmation is required. `/api/mobile/action` accepts only
registered legacy actions; the original route handlers remain responsible for
authorization, validation, and database changes.

`src/components/StarryBackground.tsx` provides the animated night-sky
background used throughout the app. It respects the device's reduced-motion
setting. `src/components/LegacyPage.tsx` renders sanitized page content and
form controls in the starry, glass-styled mobile UI.
