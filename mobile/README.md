# Smart Seva Mobile

Expo + React Native app for account creation, sign-in, and seva opportunities.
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
`POST /api/auth/refresh`, `GET /api/mobile/seva`, and
`POST /api/mobile/seva/<id>/signup`. The login contract is a `session` object
containing Supabase access/refresh tokens alongside a `user` profile. Sign-up
may return a null session when Supabase email confirmation is required.

`src/components/StarryBackground.tsx` provides the animated night-sky
background used on the loading, sign-in, and seva screens. It respects the
device's reduced-motion setting.
