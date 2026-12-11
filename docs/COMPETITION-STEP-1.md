# Competition — etapa 1: conturi și profiluri

Modificări aditive; autentificarea, programele, jurnalul, cronometrele, Spotify și stilurile rămân cele existente. Niciun clasament, GPS sau telemetrie nu este activat.

## Instalare după aprobarea și integrarea PR-ului
1. Finalizează și sincronizează sesiunile. Fă backup SQL și JSON. Folosește fluxul documentat în DEPLOY-GIT.md; nu instala branch-ul de lucru pe producție.
2. Migrarea prin npm run db:init creează patru tabele noi; nu schimbă tabelele existente. Pentru hosting fără CLI, administratorul SQL poate executa cele patru CREATE TABLE adăugate la db/schema.sql înainte de restart.
3. Din terminalul privat al hostingului, cu mediul Node.js activat, rulează `npm run account:admin -- adresa-contului-existent@example.com` folosind adresa reală a contului desemnat. Nu există administrator implicit, promovare automată sau promovare prin API. Comanda revocă sesiunile vechi ale contului promovat.
4. Reconectează-te și deschide Contul meu > Administrare utilizatori. Codul comun SIGNUP_TOKEN nu mai este acceptat. La o instalare fără conturi, folosește din terminal `npm run account:invite -- adresa-ta@example.com`, creează contul prin invitația individuală, apoi acordă rolul de administrator conform pasului 3.
5. Creează invitație pentru adresa exactă a participantului, trimite codul privat, iar participantul folosește butonul existent Creează cont cu invitație. Codul este aleator, stocat numai ca hash, vizibil la emitere, expiră după 1–168 ore, este asociat adresei normalizate și poate fi revocat. Consumarea și crearea contului sunt atomice.

## Profil
Cont & sincronizare > Profilul meu: nume afișat, înălțime, obiectiv, țintă și dată opționale. Greutatea este ultima măsurătoare existentă; butonul Măsurători corporale deschide fila Corp din Progres. Nu se introduc greutăți duplicate. Profilul nou este separat de snapshotul local-first și necesită internet. Setările de distribuire sunt private implicit și nu publică nimic în această etapă. Nu se oferă recomandări medicale sau calcule calorice.

## Securitate și limite
Rolul se verifică server-side pe fiecare cerere administrativă. Accesul la profilul propriu nu acceptă schimbarea rolului. Administratorul vede lista de conturi și invitații, nu parole, tokenuri stocate sau istoricul corporal complet. Acțiunile administrative sunt auditate. Suspendarea revocă sesiunile online și împiedică autentificarea/sincronizarea; datele deja descărcate offline nu pot fi șterse de la distanță. Conturile admin nu pot fi suspendate din UI. Datele nu se șterg la suspendare. Liste paginate la 50 de elemente. Limitele globale de autentificare existente rămân aplicabile. Nu există cod comun de înscriere.

Backupul JSON existent conține în continuare snapshotul personal, nu noile tabele server-side. Pentru recuperarea completă a profilurilor și invitațiilor este necesar backup SQL. Revenirea la versiunea veche nu necesită ștergerea tabelelor noi; păstrează backupul și nu executa DROP TABLE. Închide filele/PWA și redeschide online după actualizare (cache v16). Testează fizic pe hosting și telefon înainte de lansare.

## Teste
npm test include teste unitare și integrare reală MySQL/MariaDB când TEST_MYSQL=1. GitHub Actions verifică regresia existentă și testele noi. Date sintetice, nu date personale. Etapa 2 necesită aprobare separată.

## Extindere cerută: activități sportive independente
Vezi [COMPETITION-SPORTS.md](COMPETITION-SPORTS.md). Implementarea rămâne în etapele 2–4, cu aprobarea fiecărei etape.
