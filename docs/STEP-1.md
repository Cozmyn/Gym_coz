# Etapa 1 — Live Workout

## Rulare
Node.js 22+ (recomandat LTS). Clonați ramura step-1-live-workout; nu sunt dependențe externe. `npm test`, apoi `npm start`; deschideți http://localhost:3000. Pentru cPanel configurați aplicație Node.js cu startup file server.js, la rădăcina unui subdomeniu, în spatele HTTPS. Disponibilitatea Node și Passenger trebuie confirmate la hosting. Nu este necesar npm install în această etapă.

## Design și surse
Fundal #090e15, carduri #111b25, accent #62e6a5, timer circular, navigare jos. Forge: progresie explicată și operare cu o mână; GymCoach: log rapid și modificare sesiune; Setlog: recuperare timer și precompletare. Implementare originală. Ilustrațiile SVG sunt schematice, nu ghiduri de execuție. Media licențiată și biblioteca detaliată vin în etapa 3.

## Etape și aprobare
1. Live Workout, A/B, timer absolut, jurnal local de sesiune, PWA.
2. Autentificare, MySQL/MariaDB, API, sincronizare offline, jurnal editabil și calendar.
3. Bibliotecă, imagini cu licență verificată, programe editabile și setări.
4. Statistici, măsurători, recorduri, CSV/JSON și import, Excel dacă fezabil.
5. Teste browser Android/iOS/desktop, securitate, backup, deployment și documentație.

## Limitări
Datele sunt locale, fără login/server DB; nu utilizați date importante până la backup/sync. Un singur dispozitiv/filă recomandat. Cronometrul se reface din timestamp; sunetul/vibrația/vocea nu sunt garantate în fundal. Configurarea curentă a pauzei nu rescrie countdown deja pornit; folosiți +/- 15s. Manifest cu pictogramă SVG, iconuri PNG iOS și testare PWA reală de efectuat. Browserul poate elimina stocarea locală. Nu există încă protecție pentru date sensibile. Nu se includ greutăți fictive. Testele Node incluse trebuie rulate în mediul de execuție; verificările logicii timerului au fost efectuate separat. Nu pretindeți verificare E2E înainte de teste reale.
