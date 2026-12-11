# Competition — etapa 5: arhitectură, validare și lansare controlată

## Harta codului

Fără framework, bundler sau dependențe de producție noi. Node.js 22+, mysql2, HTML, CSS și module ES native. Separarea este după responsabilitate, nu după număr arbitrar de fișiere.

| Strat | Responsabilitate |
|---|---|
| public/app.js | Compoziția modulelor, navigare, starea activă și orchestration Focus |
| public/focus-engine.js, engine.js | Modelul existent al antrenamentului; fără DOM sau HTTP |
| public/focus-view.js | Exclusiv afișare Focus, fotografii, cronometru și măsurarea dinamică a spațiului |
| public/focus-dialogs.js | Dialoguri și acțiuni pentru configurarea sesiunii; citește starea curentă prin getteri |
| public/workout-device.js | Sunet, voce și wake lock în timpul sesiunii |
| public/account.js, account-ui.js | Sincronizare local-first, respectiv interfața contului și recuperarea |
| public/spotify.js, spotify-ui.js | OAuth/redare, respectiv controale și dialoguri |
| public/sport-model.js, sport-store.js, gps.js, sport-tracker.js, sport-ui.js | Model/validare, persistență, geometrie pură, urmărire web opțională, respectiv interfață |
| public/competition-ui.js, integrity-ui.js, profile-ui.js | Interfețe pe domenii, fără calcul autoritar sau reguli de acces client-side |
| public/ui.js | Primitive DOM reutilizabile: selecție, text sigur, element, buton, SVG, formatare numerică și timer |
| public/account-request.js | Transport autentificat: cookie same-origin, no-store, header anti-CSRF, timeout, identitate verificată la început și final |
| src/api.js, src/http-json.js | Intrare unică de autentificare/rol/erori, citire JSON limitată și răspunsuri no-store |
| src/*-routes.js | Rute pe domenii: profil, sport/compoziție, integritate, competiții |
| src/*-repository.js, profiles.js | Persistență, autorizare și tranzacții specifice domeniului |
| src/integrity.js, competition-score.js, public/energy.js | Reguli de verificare, punctaj și estimare energetică, testabile fără UI |

Modulele de randare nu trebuie să conțină SQL sau calcule autoritare. Modulele de domeniu nu accesează DOM. Rutele sunt chemate exclusiv din api.js după verificările comune; repository-urile păstrează verificările de acces existente. Transportul de cont este utilizat de modulele funcționale; bootstrap/login și Spotify au protocoale diferite și nu sunt forțate într-un adaptor generic. Funcțiile de acces la date folosesc tranzacții; reîncercarea este permisă numai la un deadlock confirmat InnoDB, maximum trei încercări, niciodată la un commit incert. Callbackul tranzacției trebuie să aibă numai efecte DB tranzacționale.

## Design și reutilizare

- style.css conține tokenurile și primitivele vizuale. Fișierele focus.css, pages.css, responsive.css, focus-media.css, focus-dual.css, series.css separă layouturile specifice, adaptarea ecranului și controlul reutilizabil de serii. Linkurile sunt în ordinea cascadei originale; nu s-au schimbat denumirile butoanelor sau tema. Au rămas regulile istorice necesare pentru layout; nu sunt declarate toate ca fiind deduplicate.
- Folosește clasele existente panel, row, menu-list, menu-caption, primary, secondary, danger, full și variabilele CSS pentru culori. Valorile dinamice (progres, înălțime calculată a fotografiei, geometrie SVG) pot folosi atribute/proprietăți la runtime; acestea nu sunt o temă locală. Nu introduce style inline în HTML și nu copia seturi de stiluri în JavaScript.
- Pentru datele utilizatorului folosește textContent / ui.element, nu interpolare în HTML. openDialog primește markup de structură statică; valorile sunt puse ulterior prin DOM. Folosește ui.button pentru acțiuni și createAccountRequest pentru API de cont. Adaptorul classElement conservă semnătura modulelor legacy; codul nou folosește element(tag,text,className).
- index.html rămâne un shell static cu ecranele și ID-urile existente, disponibil integral offline; nu introducem încărcarea asincronă a fragmentelor HTML sau o etapă de build doar pentru împărțire. catalog.js este conținut (50 exerciții), nu un controller; îl menținem distinct de logica de business.
- Modulele refactorizate principale au fost formatate cu Prettier 3.6.2, singleQuote și printWidth 110, doar în CI. Nu este dependență runtime. SQL și unele șabloane HTML statice rămân linii mai lungi. Modulele istorice rămase nu au fost rescrise cosmetic. Dacă modifici un modul vechi, formatează-l separat și rulează regresia. Nu am ascuns mărimea funcțiilor prin minificare.

## Garduri automate

test/architecture.test.js rulează la npm test: maximum 25 KiB per modul executabil, excepție explicită 36 KiB pentru catalog; 16 KiB per fișier CSS, total 55 KiB; shell HTML maximum 40 KiB; fără ID-uri HTML duplicate, inline style sau handler inline; maximum 120 KiB per imagine și 7,5 MiB imagini în total; un singur pachet runtime; sintaxa tuturor modulelor; coerența allowlist-ului HTTP și listei PWA. Nu cache-uim API-uri. Limitele sunt bugete pentru acest proiect, nu standarde universale. Pentru o excepție justificată, actualizează testul și motivează în PR; nu împărți artificial fișierele. Păstrează modulele nou refactorizate lizibile, cu nume explicite și getteri de stare curentă.

## Validare

CI MySQL 8.4 / MariaDB 10.11: migrare din schema main originală, repetare inițializare și conservarea snapshotului/reviziei/măsurătorii; testare unit/SQL, regresie Playwright pentru Focus, Fold, Spotify, conturi, recuperare, offline, programare, statistici, GPS simulat, integritate și concursuri; verificare Excel/CSV și audit npm. Testul de arhitectură este inclus în npm test. Benchmark-ul izolat cu 10, 50, 100 membri sintetici și trei activități aprobate plus una neaprobată per membru verifică punctajul, plafonul, egalitățile, finalizarea și măsoară timpul de calcul / variația heap-ului; rapoartele JSON se atașează rulării CI. Nu reprezintă un SLA pe hosting și nu testează limita de 2.000 de aprobări simultane sau trafic concurent de 100 de clienți. Testele fizice Chrome Android / Safari iOS și Fold rămân obligatorii înainte de lansare.

## Lansare (numai după aprobarea proprietarului)

1. Verifică rezultatele CI ale ultimului commit și toate PR-urile stivuite; nicio promovare automată pe main. Păstrează SHA-ul anterior exact.
2. Închide sesiunile active, sincronizează conturile, fă backup SQL integral (toate tabelele, inclusiv sport/GPS, profiluri, integritate și concursuri). Copiile JSON vechi nu sunt backup integral pentru noile tabele. Salvează și configurația privată .env separat, fără publicare. Verifică restaurarea într-o bază de date de test.
3. Promovează doar codul aprobat în main. În hosting folosește scripts/update.sh --backup-confirmed (și --manual-restart dacă este necesar). npm run db:init este aditiv/repetabil; verifică /health după restart. Nu se modifică datele vechi prin migrare. Cache PWA v24: încheie sesiunile, închide toate filele, redeschide online.
4. Smoke test real: login cont vechi, offline cu cont autentificat, program personalizat, antrenament sală, Spotify, sport manual și GPS permis/refuzat, rol administrator, invitație, verificare, clasament și export. Verifică erorile serverului și timpul pe hosting. Confirmă informarea și retenția datelor pentru concursuri.
5. Rollback: oprește traficul înainte de orice restaurare. Nu porni cod vechi peste o bază nouă cu utilizatori activi: codul vechi nu cunoaște suspendările și permisiunile noi. Dacă revenirea este necesară, restaurează împreună revizia anterioară și backup-ul SQL complet, după salvarea separată a datelor noi; restaurarea la snapshot poate pierde modificările ulterioare. Păstrează copia nouă pentru reconciliere manuală. Nu folosi reset forțat sau DROP TABLE automat. Revalidare /health și conturi după restart. Actualizarea/rollback-ul efectiv și restaurarea pe hosting nu au fost executate în această etapă.

PR-ul de lansare rămâne draft. Documentația și testele nu constituie audit extern de securitate sau certificare legală.
