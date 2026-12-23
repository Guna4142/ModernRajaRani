# Modern Raja Rani

A real-time multiplayer guessing game for 4 to 8 players. React Native (Expo) app, Node + Socket.IO server, PostgreSQL.

    mobile/   the app (Android; the same code runs in a browser and can later target iOS)
    server/   authoritative game server, database, tests
    shared/   types and default characters used by both
    docs/     architecture, API, socket events, testing

## Get it on your phones

**1. Put the server online** (needed to play over the internet), free of cost
Create a free project on neon.com and copy its connection string (starts with `postgresql://`).
Push this folder to a GitHub repository. On render.com choose *New > Blueprint*, select the repository and paste the
connection string when asked for `DATABASE_URL`. `render.yaml` uses Render's free plan; check no price is shown before confirming.
A free server sleeps when unused, so the first visit after a break takes about a minute. Keep the connection string private.
Note the address, e.g. `https://raja-rani-xxxx.onrender.com`. Opening it in a phone browser already gives a playable game.

**2. Build the APK**
In the GitHub repository: *Actions > Build Android APK > Run workflow*, enter the server address, and download the
`modern-raja-rani-apk` artifact when it finishes. Unzip it, send the APK to your phones, and allow installation from that source.

This APK is signed with a debug key: fine for friends and testing, **not** for the Play Store (see below).

## Pass and Play
One phone, 4 to 8 people, no server and no internet. To build an APK for this alone, run the workflow with the server
address left empty.

## Run on your own computer

    cd server && npm install && npm run dev          # port 4000, in-memory storage
    cd mobile && npm install && npx expo start --web

Or the whole thing with a real database: `docker compose up --build`, then open http://localhost:4000.
On the web dev server, set *Settings > Server address* to `http://localhost:4000`.
Phones on the same Wi-Fi use `http://<your-computer-ip>:4000`.

## Android build on your computer
Needs Android Studio (SDK) and JDK 17.

    cd mobile && npm install
    npx expo run:android                              # debug build on a connected phone or emulator
    npx expo prebuild --platform android
    cd android && EXPO_PUBLIC_SERVER_URL=https://your-server ./gradlew assembleRelease
    # APK: app/build/outputs/apk/release/app-release.apk

On Windows PowerShell: `$env:EXPO_PUBLIC_SERVER_URL="https://your-server"; .\gradlew.bat assembleRelease`.

## Before a public release
- Create your own signing key and configure release signing (or use Expo's EAS Build, which manages keys), and build an `.aab`.
- Use HTTPS only: set `usesCleartextTraffic` to `false` in `mobile/app.json` (it is on for home Wi-Fi testing).
- The server runs as **one instance**. Running several needs a Socket.IO Redis adapter and shared room locking.
- Guests are tied to the app's storage: reinstalling creates a new player. Add real sign-in if scores must follow people.
- Old rooms are never deleted from the database; add a cleanup job.
