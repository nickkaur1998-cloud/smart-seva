# Smart Seva Mobile

Expo + React Native app for signing in and browsing seva opportunities.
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
