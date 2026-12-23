# Home Dashboard Google authentication Worker

This Worker keeps Google and Microsoft OAuth client secrets out of the browser and encrypts refresh tokens with AES-GCM. It stores no user data and needs no database.

Required encrypted Worker secrets:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `MICROSOFT_CLIENT_ID`
- `MICROSOFT_CLIENT_SECRET`
- `SESSION_KEY`: exactly 32 random bytes encoded as base64url

Both the Google OAuth web client and Microsoft Entra app must allow this exact redirect URI:

`https://<worker-name>.<account-subdomain>.workers.dev/auth/callback`

The dashboard origin is restricted by `APP_URL` in `wrangler.toml`.
