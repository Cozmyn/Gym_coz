# Etapa 1 — Live Workout

## Rulare
Node.js 22+ (recomandat LTS). Clonați ramura step-1-live-workout; nu sunt dependențe externe. `npm test`, apoi `npm start`; deschideți http://localhost:3000. Pentru cPanel configurați aplicație Node.js cu startup file server.js, la rădăcina unui subdomeniu, în spatele HTTPS. Disponibilitatea Node și Passenger trebuie confirmate la hosting. Nu este necesar npm install în această etapă.

## Design și surse
Fundal #090e15, carduri #111b25, accent #62e6a5, timer circular, navigare jos. Forge: progresie explicată și operare cu o mână; GymCoach: log rapid și modificare sesiune; Setlog: recuperare timer și precompletare. Implementare originală. Fotografii reale, două poziții, cu mărire și navigare între cadre. 22 JPG-uri incluse local în aplicație și cache PWA. Sursa declară Unlicense; vezi MEDIA.md pentru atribuire și variante. Goblet Squat este fotografiat fără bancă, marcat explicit. Tabel editabil per serie, volum și repetări actualizate din valorile salvate, fără date fictive.

## Etape și aprobare
1. Live Workout, A/B, timer absolut, jurnal local de sesiune, PWA.
2. Autentificare, MySQL/MariaDB, API, sincronizare offline, jurnal editabil și calendar.
3. Bibliotecă, imagini cu licență verificată, programe editabile și setări.
4. Statistici, măsurători, recorduri, CSV/JSON și import, Excel dacă fezabil.
5. Teste browser Android/iOS/desktop, securitate, backup, deployment și documentație.

## Limitări
Datele sunt locale, fără login/server DB; nu utilizați date importante până la backup/sync. Un singur dispozitiv/filă recomandat. Cronometrul se reface din timestamp; sunetul/vibrația/vocea nu sunt garantate în fundal. Configurarea curentă a pauzei nu rescrie countdown deja pornit; folosiți +/- 15s. Manifest cu pictogramă SVG, iconuri PNG iOS și testare PWA reală de efectuat. Browserul poate elimina stocarea locală. Nu există încă protecție pentru date sensibile. Nu se includ greutăți fictive. Testele Node și browser sunt configurate în GitHub Actions. Versiunea inițială a trecut; revizia fotografiilor și seriilor necesită o nouă rulare. Nu pretindeți verificare E2E înainte de teste reale.
