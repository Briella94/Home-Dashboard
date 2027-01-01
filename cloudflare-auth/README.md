# Home Dashboard OAuth Worker

The dashboard enables the persistent Google connection when `GET /health`
reports `version: 2` and `googleReady: true`.

1. Deploy this Worker with the dashboard URL as `APP_URL`.
2. In Google Auth Platform, add the Worker’s exact HTTPS URL ending in
   `/auth/callback` to the authorized redirect URIs of the Google OAuth web client.
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `SESSION_KEY` in
   Cloudflare. The session key is 32 random bytes, encoded as base64url.
4. In the dashboard, open the Google settings and choose **Verbinden met
   automatisch vernieuwen**. The requested permissions follow the checkboxes
   for writing appointments, Google categories, and Drive sync.

Use Cloudflare Secrets for the client secret and session key. Keep them out of
source control, and disable invocation logging of OAuth callback URLs. The
dashboard keeps an encrypted session credential on this device. That credential
is excluded from the app’s Drive sync and backups. Clear the browser storage
or use the dashboard’s disconnect button to remove it locally.

External Google apps with publishing status Testing receive refresh tokens
that expire after seven days for Calendar and Drive access. Check the consent
screen and Google's publishing requirements before relying on long-lived access.
Microsoft credentials are optional and are only needed if Outlook is configured.


## Schoonmaak activeren

Schoonmaak staat standaard uit. De instellingen hieronder horen uitsluitend in de
Cloudflare Worker-configuratie. Zet geen accountgegevens, Sheet-ID of privésleutel in Git.

1. Schakel Google Sheets API in voor het project van een Google-serviceaccount.
2. Geef het serviceaccount bewerktoegang tot alleen de gekoppelde Huishoudtracker.
3. Voeg `CLEANING_SERVICE_ACCOUNT` (de serviceaccount-JSON), `CLEANING_OWNER_EMAIL`
   (het geverifieerde Google-account) en `CLEANING_SHEET_ID` als Worker-secrets toe.
4. Zet de Worker-variabele `CLEANING_ENABLED` op `true` en publiceer de Worker.
5. Verbind Thuis opnieuw met Google om de toegevoegde identiteitsrechten te verlenen.

Thuis controleert de ingelogde gebruiker voordat de Worker een Sheet leest of schrijft.
Het tabblad Taken gebruikt rij 3 als koprij, kolom S voor Taak-ID en kolom T voor
Gearchiveerd. Voor testen kan de schakelaar uit blijven zonder de agenda te beïnvloeden.
