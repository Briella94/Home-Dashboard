# Home Dashboard – broncode

De JavaScript-code uit `index.html` staat nu in `src/tabs/` (per tabblad en onderdeel) en `src/shared/` (gedeelde functies). De bestaande losse scripts, zoals `schoonmaak.js` en `energy-calculator.js`, blijven ongewijzigd.

Bewerk de bronbestanden en voer daarna vanuit de hoofdmap uit:

```sh
node scripts/build-dashboard.cjs
node scripts/build-dashboard.cjs --check
node --check dashboard-app.js
````

Commit zowel de gewijzigde bronbestanden als het gegenereerde `dashboard-app.js`. Het dashboard laadt dit gecombineerde bestand als één klassiek script; zo blijven globale functies en de oorspronkelijke uitvoeringsvolgorde behouden. Voeg nieuwe onderdelen toe aan de geordende lijst in het bouwscript. Verhoog bij een live release ook de versie volgens de bestaande versieprocedure.


## Paginaheaders
Alle tabbladen behalve Overzicht (eigen klok-/weerkaart) gebruiken `#head > .refreshTitle > h1`; Instellingen gebruikt `.settingsHeader` met dezelfde titelstructuur. Zet acties naast de titel in de header. Agenda behoudt zijn datum-/navigatiestructuur, maar gebruikt dezelfde typografie en ruimte. De gedeelde CSS staat in `dashboard.css` onder **Shared page-header tokens**:
- Titel: 22–30 px, gewicht 700, regelhoogte 1,2, letterafstand -0,5 px.
- Header: minimaal 56 px hoog, verticale padding 6 px, tussenruimte 8 px, ondermarge 10 px.
- Paginarand: 16 px horizontaal, 10 px boven; mobiel 10 px met veilige schermranden (`mobile.css`).
- Verversknop: 36 × 36 px, zonder afwijkende rand.
Voeg geen lokale titelgroottes of header-padding toe aan een tab; wijzig de gedeelde tokens. De agenda mag extra rijen krijgen voor navigatie op smalle schermen.

## Energiekosten
Vandaag begint om 00:00 in Europe/Amsterdam; deze maand begint op de eerste dag van de kalendermaand. De drie voorafgaande kalendermaanden worden afzonderlijk berekend. De berekening gebruikt opgeslagen P1-meterstanden en geldige tarieven per ingangsdatum; ontbrekende grenzen tussen twee metingen worden geïnterpoleerd. Zonder metingen aan een uiteinde wordt uitsluitend de beschikbare meetperiode getoond, niet geëxtrapoleerd. Er wordt geen historische informatie verzonnen. Vaste dagkosten worden naar meetduur berekend.

De bovenste energiekaarten zijn per rij even hoog als de hoogste kaart in die rij. Normaalverbruik (T2) en dalverbruik (T1) worden afzonderlijk berekend met het bijbehorende tarief. De kostentitel geeft de periode aan; grensinterpolatie blijft onderdeel van de schatting zonder extra tekst op de kaart. Waarschuwingen bij ontbrekende gegevens blijven zichtbaar.
