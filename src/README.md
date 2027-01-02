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


## Pop-ups en noodcontacten
Native dialogen krijgen centraal een sticky sluitbalk via `mountPopupCloseControls` in `src/shared/schermweergave.js`. Buiten de dialoog tikken sluit via dezelfde cancel-route als Escape; als een dialoog het cancel-event tegenhoudt (bijv. tijdens opslaan), blijft hij open. Op mobiel blijft een kleine rand buiten de dialoog vrij. De instellingenpagina is geen dialoog.
De noodcontactkaarten hergebruiken de adresboekstructuur, met rode accenten en een groot aanklikbaar telefoonnummer. Open/Gesloten is gebaseerd op vastgelegde reguliere Amsterdamse openingstijden (ook onderbroken diensten en tijden over middernacht); onbekende/ongeparseerde tijden krijgen geen badge. Er is geen live controle bij de zaak of automatische feestdagenafwijking.
Bedrijven hebben eigen telefoon/e-mail en afzonderlijke `personPhone`/`personEmail` voor de eerste contactpersoon. Extra personen hebben optionele `phone`/`email` in `adults`. Bestaande records zonder deze velden blijven geldig.

De noodcontactkaart gebruikt twee onafhankelijke kolommen: naam, adres en compacte routeknop links; telefoonnummer (zonder icoon), rechts uitgelijnde notities en openingstijden rechts. Open/Gesloten staat links vóór het kopje Openingstijden (op zeer smalle kaarten eventueel op de regel erboven). De algemene e-mailknop is verwijderd; alleen als e-mail de enige contactmogelijkheid is, blijft er een gewone tekstlink. De invoer ‘Hele dag’ betekent 00:00 tot en met 23:59.

Een tik buiten de dialoog wordt afgehandeld bij pointerup, niet bij een eventueel later gegenereerde click. Dezelfde tik mag geen onderliggende navigatie activeren.

Op de noodkaart staan de openingstijden rechts uitgelijnd met dezelfde kaartmarge als het adres links. De routeknop centreert het icoon en de tekst samen en heeft aan beide kanten dezelfde padding.

De pop-uptitel is ‘In geval van nood’; de korte navigatienaam blijft ‘I.g.v. nood’. Het route-icoon wordt rechtstreeks als SVG weergegeven, ook als de externe iconenbibliotheek niet beschikbaar is.

De noodnavigatieknop heeft geen native tap-highlight, filter of schaalanimatie; focus voor toetsenbordgebruik blijft beschikbaar. Hiermee wordt het kort oplichten van de knop rond het openen van de pop-up voorkomen.

## Knopuitlijning
Standaard actieknoppen gebruiken gecentreerde tekst en, waar een icoon aanwezig is, een gecentreerde flexgroep met vaste tussenruimte. Navigatieknoppen hebben een gecentreerde verticale icoon-/tekstgroep; mobiel verdelen de zichtbare tabknoppen de beschikbare breedte gelijkmatig. Agenda-items en datalijstknoppen behouden hun inhoudsuitlijning. Pakketdienstbadges staan onderaan in de linker contactkolom, met de eventuele notitie direct erboven.

De verticale sidebar centreert alle zichtbare navigatieknoppen als groep met de oorspronkelijke responsieve tussenruimte (8–22 px), zonder de knopafmetingen of interne padding te vergroten. Bij onvoldoende hoogte begint de groep bovenaan en blijft de volledige sidebar scrollbaar. De horizontale mobiele balk behoudt zijn eigen tussenruimte.

Overige locaties gebruiken dezelfde kaartkolommen als Bedrijven (twee op brede schermen, één op telefoons). Soort locatie is geen invoerveld of kaartbadge meer; bestaande `locationType`-waarden worden bij het wijzigen van een locatie bewaard voor compatibiliteit met opgeslagen adresboeken.

De kaart Meterstanden toont ieder beschikbaar P1-register op een eigen regel. Daghistorie ('Per dag') is het verschil tussen de eerste en laatste opgeslagen tellerstand van elke Amsterdamse kalenderdag. De meter wordt normaal elke 10 seconden uitgelezen zolang de pagina zichtbaar is en Instellingen gesloten is; de laatste opgeslagen stand wordt hoogstens eenmaal per minuut bijgewerkt. Dit garandeert geen meting om 00:00 of een volledige dag. De geschatte kosten zijn een afzonderlijke kalenderberekening met grensinterpolatie waar mogelijk.

Bedrijven, winkels, zorglocaties en restaurants behouden hetzelfde interne contacttype `company`. De optionele categorie `companyCategory` bepaalt het filter (company, shop, care, restaurant) binnen Locaties en openingstijden; bestaande bedrijven zonder categorie vallen onder Bedrijven. Contactgegevens, openingstijden, pakketdiensten en noodcontactstatus blijven behouden bij categoriewijziging. Overig behoudt het interne type location.

Bedrijfs-, winkel-, zorg- en overige locatiekaarten gebruiken dezelfde verticale start voor de adreskolom, ongeacht of er openingstijden naast staan.

Bij normale organisatie- en locatiekaarten rekt de linker adreskolom mee met de openingstijden en houdt de notitie/pakketdiensten onderaan. Op smalle telefoons staat de openingstijdenkolom onder de adreskolom. De aparte indeling van noodcontacten blijft behouden.

## Adresboeksynchronisatie
Een cloudbestandsversie is alleen een optimalisatie voor het uitlezen, niet het bewijs dat de inhoud gewijzigd is. Vóór een lokale upload vergelijkt synchronisatie de genormaliseerde lokale en cloudinhoud met de laatst gesynchroniseerde hash. Als uitsluitend de lokale inhoud afwijkt, wordt lokaal geüpload; als alleen de cloud afwijkt, wordt die opgehaald (niet tijdens een open bewerkscherm). Bij echte gelijktijdige wijzigingen of een onbekende basis met twee verschillende gevulde adresboeken blijft een keuze nodig. Bestaande hashes van vóór de bedrijfscategorieën zijn compatibel wanneer alleen de impliciete categorie Bedrijf is toegevoegd.

Het adresboek heeft twee tabs: Contacten en Locaties en openingstijden. Het tweede tabblad toont alle organisaties en overige locaties samen, met filters Alle, Bedrijven, Winkels, Zorginstellingen, Restaurants en Overig. De gekozen filter blijft behouden na herladen; oude geselecteerde organisatietabs worden naar dat filter omgezet. De locatiekaarten behouden dezelfde gegevens, indeling en bedrijfscontactpersonen.
