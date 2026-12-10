# GYM COMMAND CENTER — instalare și verificare finală (v1.0.0-rc.1)

Acest ghid pregătește o instalare pe un subdomeniu dedicat, de exemplu gym.exemplu.ro. Nu folosi un domeniu ocupat de un alt site. Nu este necesar acces root; furnizorul trebuie să ofere Node.js 22 sau mai nou, un proces Node persistent (Passenger, CloudLinux Node.js Selector ori Web Apps), HTTPS, MySQL/MariaDB și posibilitatea de a instala dependențe npm. Nu este o aplicație PHP și nu funcționează doar prin copierea HTML în public_html. Nu publica parolele, .env, backupurile sau datele personale în Git.

## 1. Pregătește subdomeniul și fișierele

În cPanel, creează subdomeniul, activează certificatul TLS (AutoSSL dacă este disponibil) și redirecționarea HTTP spre HTTPS. Păstrează aplicația într-un director dedicat din home (de exemplu ~/gym-command-center), în afara public_html. Clonează repository-ul din Git Version Control sau în Terminal:
```bash
git clone --branch main https://github.com/Cozmyn/Gym_coz.git ~/gym-command-center
cd ~/gym-command-center
node --version
npm --version
```
Alternativ, extrage arhiva release din GitHub Actions în acest director. Nu suprascrie un site existent. Confirmă că directorul conține app.js, server.js, package.json, db/, src/ și public/. Numai public/ conține resurse care pot fi servite direct. Dacă providerul configurează un DocumentRoot, trebuie să fie public/, nu rădăcina proiectului. Nu expune portul Node direct pe internet.

## 2. Baza de date

Deschide Database Wizard (sau MySQL Database Wizard) și creează o bază nouă gym și un utilizator dedicat cu o parolă aleatorie. Atașează utilizatorul la baza sa cu drepturi de inițializare (CREATE, ALTER, INDEX, REFERENCES) și drepturi de lucru SELECT/INSERT/UPDATE/DELETE; în cPanel se poate acorda ALL PRIVILEGES doar pe această bază dedicată, nu global. Nu folosi root sau contul cPanel ca utilizator DB. Notează numele complete, inclusiv prefixele aplicate de cPanel. Întreabă furnizorul dacă MySQL/MariaDB folosește un socket local sau un server remote. Un server remote necesită TLS cu CA verificată. 

Într-o instalare existentă: oprește aplicația, exportă SQL complet al bazei și descarcă un backup JSON din aplicație înainte de upgrade. Nu recrea sau șterge tabelele existente. Inițializarea este repetabilă; actualizează coloana workouts.program dacă a rămas de la etapa 2 și creează tabelele noi body_measurements și auth_limits dacă lipsesc.

## 3. Variabile de mediu

Poți seta variabilele în panoul Node sau în .env din directorul privat al aplicației. Scripturile CLI trebuie să primească aceleași variabile; setările din panel nu sunt neapărat exportate în Terminal. .env este citit din directorul proiectului, inclusiv de app.js la pornire. Variabilele deja furnizate de hosting au prioritate. Exemplu (valorile sunt fictive):
```dotenv
NODE_ENV=production
APP_ORIGIN=https://gym.exemplu.ro
DB_HOST=localhost
DB_PORT=3306
DB_NAME=cont_gym
DB_USER=cont_gymuser
DB_PASSWORD=INLOCUIESTE_CU_PAROLA_REALĂ
SIGNUP_TOKEN=INLOCUIESTE_CU_UN_COD_ALEATOR_DE_CEL_PUTIN_32_CARACTERE
```
Nu adăuga cale, utilizator/parolă sau parametri la APP_ORIGIN. Pentru .env: cp .env.example .env, editează-l în File Manager/Terminal și restricționează accesul: chmod 600 .env. Respectă sintaxa dotenv (pentru valori cu # sau spații folosește ghilimele adecvate). Nu trimite valorile secrete în conversații sau capturi.

Generează codul de invitație pe server cu: node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))". Copiază-l local în managerul tău de parole. După crearea contului, elimină SIGNUP_TOKEN din toate sursele de configurare și repornește/redeploy. Înregistrarea va fi dezactivată, dar autentificarea rămâne funcțională. Codul este reutilizabil până la dezactivare, nu este automat de unică folosință.

DB_SOCKET este calea reală comunicată de provider (opțional). Pentru MySQL caching_sha2_password, folosește socket local sau DB_SSL_CA cu CA de încredere și numele corect de host. Nu activa DB_ALLOW_LOCAL_KEY_RETRIEVAL în producție; opțiunea este strict pentru CI/dezvoltare loopback. HOST implicit este 127.0.0.1 în producție, iar PORT implicit 3000; lasă managerul de aplicații să atribuie portul dacă furnizează PORT. Dacă hostingul cere un alt HOST, setează numai valoarea documentată de provider. Pentru Passenger, ascultarea este gestionată de proxy.

## 4. Inițializează și pornește

În Terminal, activează mediul Node.js indicat de hosting, apoi:
```bash
cd ~/gym-command-center
npm install --omit=dev
npm run db:init
```
Repository-ul include package-lock.json generat de testarea CI; preferă npm ci --omit=dev în mediul standard sau npm install în mediul CloudLinux Selector dacă este necesar. Nu folosi npm audit fix --force fără teste. Dacă nu ai Terminal, folosește Enable Dependencies/Run NPM Install și importă db/schema.sql în phpMyAdmin în baza dedicată. Pentru upgrade vechi de la etapa 2, verifică lungimea coloanei workouts.program și aplică migrarea documentată în STEP-3.md numai după backup. Fișierul schema.sql nu include CREATE DATABASE sau DROP TABLE.

Alege interfața disponibilă:
- CloudLinux Setup Node.js App: Create Application, Node.js 22+, Production, Application root gym-command-center, Application URL subdomeniul dedicat la rădăcină /, Application startup file app.js; Run NPM Install, Restart.
- Application Manager (Passenger): Register Application, domeniul dedicat, base URL /, Application Path gym-command-center, Production, adaugă variabilele, Deploy/Enable Dependencies. Entry implicit app.js este inclus. Pentru modificări, repornește din panel sau creează tmp/restart.txt și actualizează timestampul cu touch tmp/restart.txt (mkdir -p tmp dacă lipsește).
- Meridian Websites & Apps / Web Apps (unde funcția este oferită): deploy din repository/ZIP pe domeniu nou dedicat, configurează variabilele de mediu, comandă de pornire npm start dacă interfața solicită una, inițializează schema separat. Redeploy pentru modificări ale mediului. Verifică versiunea Node suportată de provider.

Nu porni separat npm start în Terminal dacă Passenger/Web Apps gestionează deja aplicația; două procese pot duce la conflicte sau consum inutil. Pentru test local, npm start și APP_ORIGIN=http://localhost:3000 (development).

## 5. Verificare înainte de utilizare

Deschide https://gym.exemplu.ro/health. Trebuie să răspundă JSON {"ok":true,"stage":5}. Dacă răspunde 503, verifică setările DB, conectarea și schema. Dacă primești 404/502, verifică ruta /, startup app.js și procesul Node. Nu publica logurile integral dacă includ date de configurare.

Verifică explicit că URL-urile /.env, /server.js, /db/schema.sql, /package.json și /.git/config NU pot fi citite prin domeniu (404 sau 403). Dacă oricare expune conținutul, oprește aplicația și corectează DocumentRoot / configurația hostingului. Confirmă HTTPS și redirect HTTP. Crează contul personal cu invitație, apoi dezactivează invitația. Testează autentificarea, logout, un program scurt, 2 serii, salvarea și vizualizarea în jurnal, statistică și export. Testează dintr-un alt browser cu același cont; nu lucra simultan pe aceeași sesiune.

## 6. Instalare pe telefon

Chrome/Edge: deschide aplicația HTTPS și folosește opțiunea Install app/Instalează aplicația dacă browserul o oferă. Safari iPhone: Partajare → Adaugă pe ecranul principal (denumirile pot varia). Pornește aplicația instalată și autentifică-te. În Cont, verifică mesajul despre fișiere offline pregătite; după prima accesare online, închide/redeschide pentru ca service worker să controleze pagina. Verifică în modul avion că programul, fotografiile și timerul funcționează, confirmă o serie și revino online pentru sincronizare. Ecranul trebuie să rămână activ pe cât permite browserul; sunetul, vibrația, wake lock și fullscreen pot fi restricționate sau suspendate de sistemul de operare. Nu te baza pe timer dacă dispozitivul suspendă aplicația. Pe iPhone modul instalat standalone nu este identic cu API-ul fullscreen.

Actualizări: service worker instalează noul cache fără să forțeze schimbarea versiunii în antrenament. Încheie sesiunea, sincronizează, închide toate filele/aplicația și redeschide online. Nu șterge datele site-ului înainte de sincronizare și backup.

## 7. Backup și recuperare

Periodic: exportă backup JSON complet din Cont sau Progres > Export. Exportă SQL complet din cPanel Backup/Backup Wizard sau phpMyAdmin; păstrează o copie criptată, în afara hostingului. SQL include conturi și hashuri, deci este sensibil. Verifică restaurarea într-o bază de test separată înainte de a te baza pe backup. Nu expune backupurile prin URL și nu le încărca în Git. Păstrează mai multe versiuni. Nu există încă job automat de backup sau serviciu de email.

Restaurare JSON: autentifică-te într-un cont gol sau pornește un profil local gol, deschide Cont > Restaurează backup JSON. Alege un fișier schemaVersion 2 exportat din aplicație, fără sesiune activă. Aplicația validează datele, verifică și serverul dacă e cont sincronizat, afișează numărul de sesiuni/programe/măsurători și cere confirmare. Nu face merge automat și nu suprascrie un profil cu date existente. O sesiune activă din backup trebuie finalizată pe dispozitivul original înainte de un nou export. Dacă dispozitivul original este pierdut, păstrează fișierul și solicită recuperare manuală înainte de orice modificare. Exporturile CSV/XLSX sunt pentru analiză, nu import. Restaurarea SQL trebuie făcută cu serverul oprit, în baza corectă, după backup și verificare.

Resetarea parolei fără email: doar administratorul hostingului cu acces Terminal și DB poate face resetarea. Din Bash, citește parola nouă (minimum 12 caractere) fără ecou și transmite-o prin stdin; nu o pune în argumente, istoric sau Git:
```bash
cd ~/gym-command-center
read -r -s -p 'Parola noua: ' GYM_NEW_PASSWORD
printf '\n'
printf '%s\n' "$GYM_NEW_PASSWORD" | npm run account:reset -- adresa-ta@example.com
unset GYM_NEW_PASSWORD
```
Comanda schimbă hashul, revocă toate sesiunile existente și păstrează antrenamentele. Reconectează-te cu noua parolă pe dispozitive. Pentru un cont cu date locale nesincronizate, reconectarea păstrează copia locală; nu șterge datele browserului.

## 8. Securitate și limite

HTTPS în producție, cookie HttpOnly/SameSite Strict/Secure, verificare origin + header custom, headere CSP/HSTS/nosniff, parametri SQL, verificarea identității contului, limite persistente în DB pentru autentificare și limită a corpurilor de cerere. Parolele noi: scrypt N=32768, r=8, p=3 și salt unic; hashurile v1 sunt actualizate după autentificare reușită. Resetarea revocă sesiunile. Limitarea globală pe origine nu are încredere în X-Forwarded-For; pe o aplicație personală limitele sunt deliberate și o serie de tentative externe poate bloca temporar loginul. Nu există 2FA, resetare prin email sau audit extern de penetrare. Protejează și cPanel cu 2FA dacă este disponibil, ține Node/DB actualizate, evită dispozitive comune.

Datele din browser nu sunt criptate de aplicație. Offline depinde de spațiul de stocare, cache și comportamentul browserului. Nu există garanție de păstrare dacă utilizatorul șterge datele sau sistemul eliberează spațiu. Datele active sunt sincronizate integral ca snapshot (limită 4 MiB), iar serverul menține tabele normalizate pentru sesiuni, serii și măsurători. Pentru istorice foarte mari va fi necesară sincronizare incrementală. Evită mai multe file/dispozitive simultan; conflictele de revizie nu sunt îmbinate automat. Imaginile provin din Free Exercise DB; verificarea individuală a drepturilor de utilizare rămâne recomandată. Aplicația nu oferă evaluare medicală.

## Referințe oficiale
- https://docs.cpanel.net/knowledge-base/web-services/how-to-install-a-node.js-application/
- https://docs.cpanel.net/cpanel/software/application-manager/
- https://docs.cpanel.net/cpanel/databases/mysql-database-wizard/
- https://docs.cpanel.net/cpanel/meridian/websites/deploy-a-website-with-nodejs/
- https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html

Testarea automată folosește conturi și date sintetice. Un hosting real, Safari/iOS și Android pe dispozitive fizice trebuie validate separat înainte de utilizarea permanentă.

## 9. Ecrane pliabile și redimensionare

Galaxy Z Fold8 Ultra: Samsung declară 1080 × 2520 px (exterior, 6,5″) și 2256 × 2504 px (interior, 8″, în orientarea portret). Teste Playwright cu dimensiuni CSS estimate 411 × 960 și 859 × 954, DPR 2,625, plus dimensiuni reduse de barele browserului și rotații. CSS folosește dimensiunea disponibilă, nu user-agent-ul; sub 700 px rămâne layoutul vertical; la >=700 px și înălțime >=521 px, Focus devine două coloane (foto și informații / timer și confirmare), iar biblioteca și alte ecrane folosesc spațiul disponibil. La înălțimi foarte mici sau tastatură, scrollul este permis ca fallback pentru accesibilitate. Testele verifică butoanele critice, dimensiunile țintelor tactile, overflow, sesiunea și timerul neschimbate după resize, confirmarea și progresia automată. Cache PWA v9. Nu echivalează cu testarea hardware: continuitatea activității la pliere, tastatura Samsung, Samsung Internet, setările de zoom și suspendarea aplicației trebuie validate pe telefon. Specificații: https://news.samsung.com/global/samsung-galaxy-z-fold8-ultra-fold8-and-flip8foldables-perfected-for-every-way-of-living

## 10. Actualizări directe din Git

Clonează ramura main și urmează [DEPLOY-GIT.md](DEPLOY-GIT.md). Nu mai este necesară copierea arhivelor. Scriptul scripts/update.sh face fast-forward, instalarea dependențelor, inițializarea DB și solicită restart prin Passenger. Pentru alte platforme folosește --manual-restart și verifică din panou. Fă backup înainte de update.
