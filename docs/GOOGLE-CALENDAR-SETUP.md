# Google Calendar setup for Marginalia

Google Calendar is an optional server-side integration. The browser never receives the Google client secret or refresh token.

## 1. Create the Google OAuth client

1. Open Google Cloud Console and create/select a project.
2. Enable the **Google Calendar API**.
3. Configure the OAuth consent screen. Add your Google account as a test user while the app is in testing.
4. Create an OAuth client ID of type **Web application**.
5. Add this exact authorised redirect URI (replace the host with the deployed Marginalia host):

   `https://YOUR-VERCEL-DOMAIN/api/calendar/callback`

The redirect URI must exactly match `GOOGLE_REDIRECT_URI`.

## 2. Configure Vercel environment variables

Add these to the Marginalia Vercel project. Use Production and Preview environments as appropriate.

- `GOOGLE_CLIENT_ID`: OAuth web client ID.
- `GOOGLE_CLIENT_SECRET`: OAuth web client secret.
- `GOOGLE_REDIRECT_URI`: the exact HTTPS callback URL above.
- `GOOGLE_TOKEN_ENCRYPTION_KEY`: a fresh 32-byte key encoded as base64url.

Generate an encryption key locally with:

```sh
openssl rand -base64 32
```

Store the generated value only in Vercel Environment Variables. Do not commit it, paste it into chat, or expose it through a `NEXT_PUBLIC_` variable.

After changing environment variables, redeploy the Vercel project so the server receives them.

## 3. Requested Google permissions

Marginalia requests:

- `openid` and `email` to identify the connected Google account.
- `calendar.events.readonly` to read events for availability.
- `calendar.app.created` to create and manage the separate **Marginalia reading** calendar.

The application reads the primary calendar and writes only to its own Marginalia calendar. It does not edit or delete events on the primary calendar.

## 4. Connect and disconnect

Open Marginalia, visit the Almanac, and choose **Connect Google Calendar**. Google will show the consent screen. On success, the refresh token is encrypted with AES-256-GCM and stored in an HttpOnly, Secure (on HTTPS), SameSite=Lax cookie. It is never returned to browser JavaScript.

Use **Disconnect** in Marginalia to revoke the refresh token with Google and clear the local encrypted session cookie.

## 5. Important deployment notes

- The callback URL must be registered in Google Cloud Console before connecting.
- If the OAuth consent screen is in Testing mode, only listed test users can connect.
- Public distribution may require Google's OAuth verification, depending on the scopes and audience.
- The encrypted cookie is a per-browser connection. Clearing browser cookies disconnects that browser.
- Keep the encryption key stable. Rotating it invalidates existing encrypted sessions; users will need to connect again.
