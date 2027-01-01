# Home Dashboard – broncode

De JavaScript-code uit `index.html` staat nu in `src/tabs/` (per tabblad en onderdeel) en `src/shared/` (gedeelde functies). De bestaande losse scripts, zoals `schoonmaak.js` en `energy-calculator.js`, blijven ongewijzigd.

Bewerk de bronbestanden en voer daarna vanuit de hoofdmap uit:

```sh
node scripts/build-dashboard.cjs
node scripts/build-dashboard.cjs --check
node --check dashboard-app.js
````

Commit zowel de gewijzigde bronbestanden als het gegenereerde `dashboard-app.js`. Het dashboard laadt dit gecombineerde bestand als één klassiek script; zo blijven globale functies en de oorspronkelijke uitvoeringsvolgorde behouden. Voeg nieuwe onderdelen toe aan de geordende lijst in het bouwscript. Verhoog bij een live release `version.txt`, de `thuis-version`-meta-tag en de versieparameter van `dashboard-app.js` in `index.html` naar hetzelfde versienummer.
