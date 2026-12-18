# Urenregistratie

Een zelfstandige urenregistratie-app in één HTML-bestand (`index.html`), ontwikkeld voor een Belgisch 40-uurs werkweek (8u/dag) met ondersteuning voor ADV, vakantie, feestdagen en woon-werkverkeer.

## Functies

- **Timer** met pauze; loopt door bij het sluiten of verversen van de app en werkt correct over middernacht
- **Dark mode**: volg het systeemthema of kies zelf licht/donker in Instellingen; alle tekstkleuren voldoen in beide thema's aan WCAG AA (contrasttest in CI)
- **Dashboard met hiërarchie**: grote headline-tegel met het weeksaldo, plus een actieve melding als er deze week werkdagen ontbreken (met directe knop om de dag in te vullen)
- **Kalender** met kleurcodering per dagtype (werken, vakantie, ADV, ziekte, feestdag, niet geregistreerd)
- **Halve dagen** (4u) voor vakantie en ADV: trekt 0,5 dag af van de vakantieteller of 4u van het ADV-saldo, met een dagdoel van 4u. Een halve ADV-dag telt daardoor ook mee in het weeksaldo (je werkt die dag immers maar 4u in plaats van 8u)
- **Nachtdienst**: bij handmatige invoer wordt een eindtijd vóór de starttijd gezien als de volgende dag (bijv. 22:00–06:00 = 8u); de timer ondersteunt dit al van nature
- **Overzichten** per week, maand en jaar, inclusief saldi (overuren/onderuren). Werk op een feestdag levert het volle aantal gewerkte uren op als saldo (dagdoel 0); feestdagen die naar een ander jaar verschoven worden, blijven meetellen in beide jaren
- **Vervoer per dag** (🚲 fiets / 🚗 auto): registreer je samen met je uren in het dag-bewerkvenster; het maandoverzicht, de daglijst en de afdrukbare aangifte (PDF via print) worden automatisch berekend. Handmatig ingevoerde aantallen uit de oude versie blijven meetellen.
- **Belgische feestdagen** (automatisch berekend, incl. Pasen-afhankelijke dagen) met mogelijkheid tot verschuiven
- **CSV-export** per jaar (puntkomma-gescheiden, klaar voor Excel)
- **Arbeidstijdrapport** (PDF via print) per week en per maand: per dag begin, einde, pauze en gewerkte uren, met weektotalen, maandtotaal en handtekeningsvelden voor werknemer en werkgever — bruikbaar als bewijs van tijdsregistratie, anticiperend op de aangekondigde Belgische registratieplicht vanaf 2027
- **Back-up** van alle data als JSON (met formaatversie), met volledige validatie bij import en een herinnering op het dashboard als je langer dan 30 dagen geen back-up hebt geëxporteerd
- **Cloud-sync** via Proton Drive-map (of een andere gesynchroniseerde map): melding bij nieuwere sync-data (bij het opstarten, bij het openen van de app en elke 5 minuten), plus statusregel met laatste synchronisatie

## Gebruik

Open `index.html` in een browser (geoptimaliseerd voor mobiel). Er is geen installatie, server of internetverbinding nodig.

**Halve dag vakantie of ADV boeken**: tik in de kalender (of "Vandaag bewerken") op een dag, kies als dagtype *Vakantie* of *ADV-dag* en vink **"Halve dag (4u)"** aan. Je verwacht dan dat je de overige 4u van die dag werkt, waardoor je dagsaldo op 0 uitkomt.

**Nachtdienst registreren**: voer bij handmatige invoer gewoon de tijden in (bijv. 22:00 tot 06:00); een eindtijd vóór de starttijd wordt automatisch als de volgende dag gerekend.

**Vervoer registreren**: open een dag (kalender of "Vandaag bewerken"), kies bij *Vervoer* **🚲 Fiets** of **🚗 Auto** en sla op. Het tabblad *Vervoer* toont daarna automatisch de totalen per maand, de onderliggende dagen en de knop voor de PDF-aangifte. Alleen een opmerking toevoegen kan daar nog steeds.

**ADV-opbouw**: het ADV-recht wordt per kalenderdag naar rato opgebouwd ((dag van de maand / dagen in de maand) × maandrecht), zodat het saldo ook midden in een maand of bij indiensttreding midden in een maand klopt. Een volle ADV-dag zet het dagdoel op 0 (geen saldo-effect); een halve ADV-dag geeft een dagdoel van 4u.

## Gegevensopslag

Alle data staat lokaal in de browser (`localStorage`) op het apparaat zelf. Er wordt niets verstuurd of opgeslagen op een server. **Exporteer regelmatig een back-up** (tab "Meer" → Back-up), zeker als je op meerdere apparaten werkt.

Sinds de cloud-sync (PR #4) kan de data ook gesynchroniseerd worden via een bestand in een gesynchroniseerde map (Proton Drive, of een andere map): de app koppelt een bestands-handle (bewaard in IndexedDB) en houdt een lopend totaal bij.

**Bekende beperkingen van de sync**: de sync is *last-write-wins* op basis van tijdstippen. Werk niet tegelijk op twee apparaten in dezelfde data — de laatste opslag overschrijft de andere zonder samenvoegen. Ook kan klokverschil tussen apparaten ervoor zorgen dat nieuwere data niet wordt herkend. Zie je onverwacht oude gegevens, herstel dan een recente back-up. Een ongeldig sync-bestand wordt gemeld in plaats van stil genegeerd.

## Installatie als PWA

De app is installeerbaar als PWA (o.a. Chrome op Android): `manifest.webmanifest` met naam, iconen (PNG 192+512, plus een aparte maskable-variant en `apple-touch-icon.png` voor iOS), `start_url` en `display: standalone`, plus `sw.js` (minimale service worker met fetch-handler en app-shell-cache) en registratie in `index.html`. Het logo is een klok met een groen vinkje (tijd + geregistreerd) in een paars gradiënt; `icon.svg` is de vectorversie voor de favicon.

Opmerking: in Brave moet eerst `brave://flags/#file-system-access-api` op **Enabled** staan, anders blijft de sync-kaart "Niet ondersteund" tonen.

## Ontwikkeling

De app is bewust één zelfstandig bestand zonder build-stap of dependencies.

```bash
node test/smoke.js        # rooktest: laadt de app in een DOM-stub en controleert kernfuncties
node test/calculations.js # rekentest: 88 controles op alle berekeningen (saldi, ADV, feestdagen, timer, CSV)
node test/contrast.js     # WCAG AA-contrastcontrole van alle tekstkleuren in light en dark mode
```

CI (`.github/workflows/ci.yml`) controleert bij elke push en pull request de JavaScript-syntaxis en draait alle drie de tests.

Bij wijzigingen aan `sw.js` of aan gecachte bestanden (`index.html`, `manifest.webmanifest`, `icon.svg`, de PNG-iconen): verhoog de cache-naam `CACHED` in `sw.js` (nu `uren-v9`), zodat clients de oude cache opruimen.
