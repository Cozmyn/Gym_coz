# GYM COMMAND CENTER

Aplicație personală de fitness în română: GYM FOCUS MODE, autentificare și sincronizare local-first, jurnal editabil, 50 exerciții/100 fotografii, programe personalizate, GYM ANALYTICS și exporturi. Versiunea 1.0.0-rc.1 păstrează optimizarea pentru ecrane pliabile și include extensia pentru conturi, sporturi, GPS web opțional, verificare administrativă și competiții private.

## Instalare

Node.js 22+, MySQL 8.4 sau MariaDB 10.11. Ghid complet [docs/STEP-5.md](docs/STEP-5.md). Configurează .env privat sau mediul hostingului, instalează dependențele cu npm ci --omit=dev, rulează npm run db:init și pornește npm start (local) ori app.js prin managerul cPanel. Nu folosi public_html ca rădăcină a proiectului.

## Documentație

- [Focus Mode](docs/STEP-1.md)
- [Cont și jurnal](docs/STEP-2.md)
- [Bibliotecă și programe](docs/STEP-3.md)
- [Analytics](docs/STEP-4.md)
- [Competition — conturi](docs/COMPETITION-STEP-1.md)
- [Competition — sporturi, calorii și GPS web](docs/COMPETITION-STEP-2.md)
- [Competition — integritate](docs/COMPETITION-STEP-3.md)
- [Competition — clasamente](docs/COMPETITION-STEP-4.md)
- [Competition — arhitectură și lansare](docs/COMPETITION-STEP-5.md)
- [Instalare, securitate și recuperare](docs/STEP-5.md)
- [Fotografii și atribuiri](docs/MEDIA.md)

Teste: npm test; GitHub Actions verifică MySQL/MariaDB, browser și exporturile. Nu publica secrete, backupuri sau date personale. Instalarea pe hostingul real și dispozitivele fizice necesită verificare separată.

## Actualizare direct din Git

Clonează ramura main o singură dată. Activează mediul Node.js al hostingului, apoi rulează `bash scripts/update.sh` din directorul aplicației. Vezi [ghidul de actualizare cPanel](docs/DEPLOY-GIT.md). Pentru hosting fără Passenger, `--manual-restart` și Restart/Redeploy în panou. Backup SQL și JSON înaintea actualizărilor.

## Cont obligatoriu și navigare web

Accesul necesită autentificare; înscrierile noi se fac numai cu invitație individuală. Vezi [Conturi și navigare](docs/ACCOUNT-NAVIGATION.md).
