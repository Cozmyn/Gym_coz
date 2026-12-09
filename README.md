# GYM COMMAND CENTER

Aplicație personală de fitness în română: GYM FOCUS MODE, autentificare și sincronizare local-first, jurnal editabil, 50 exerciții/100 fotografii, programe personalizate, GYM ANALYTICS și exporturi. Versiunea 1.0.0-rc.1 este candidatul pentru lansare din etapa 5.

## Instalare

Node.js 22+, MySQL 8.4 sau MariaDB 10.11. Ghid complet [docs/STEP-5.md](docs/STEP-5.md). Configurează .env privat sau mediul hostingului, instalează dependențele, rulează npm run db:init și pornește npm start (local) ori app.js prin managerul cPanel. Nu folosi public_html ca rădăcină a proiectului.

## Documentație

- [Focus Mode](docs/STEP-1.md)
- [Cont și jurnal](docs/STEP-2.md)
- [Bibliotecă și programe](docs/STEP-3.md)
- [Analytics](docs/STEP-4.md)
- [Instalare, securitate și recuperare](docs/STEP-5.md)
- [Fotografii și atribuiri](docs/MEDIA.md)

Teste: npm test; GitHub Actions verifică MySQL/MariaDB, browser și exporturile. Nu publica secrete, backupuri sau date personale. Instalarea pe hostingul real și dispozitivele fizice necesită verificare separată.
