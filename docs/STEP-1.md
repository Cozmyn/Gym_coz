# Etapa 1 — GYM FOCUS MODE v0.1.2

Node.js 22+, fără dependențe externe. Clonați ramura step-1-live-workout; npm test, npm start; deschideți http://localhost:3000. Pentru cPanel configurați aplicație Node.js cu startup file server.js, la rădăcina unui subdomeniu, în spatele HTTPS. Hostingul nu este încă verificat.

## Flux
Alegeți A/B, Start o singură dată. Execuție 40 s (configurabilă), pauză 90 s, tranziție 30 s, pregătire 0 s, pas greutate 2.5 kg. Setările standard sunt pentru sesiunile viitoare; setările individuale au prioritate. Execuție 0 = liber, buton Am terminat seria. Pauza sau tranziția pornește imediat după execuție. Introduceți kg/repetări prin steppere, valoare exactă sau butonul La fel (copiază ultima serie a aceluiași exercițiu). Confirmarea este obligatorie; la zero fără confirmare se așteaptă. După confirmare și expirarea pauzei, pornește automat următoarea serie/exercițiu. După ultima serie din antrenament se confirmă direct fără pauză finală. Dacă browserul este în fundal sau un dialog este deschis, nu se pornește o nouă serie neobservată; la revenire pornește cu timpul integral. Date reale individuale, timestamp execuție, confirmare, pauză efectivă; RIR/RPE/durere/note opționale. Durerea nespecificată nu este tratată ca 0.

## Interfață
Dark #090e15, accent verde mentă, pauză albastră, confirmare chihlimbar. În timpul sesiunii navigarea și statisticile lungi sunt ascunse, înlocuite cu un ecran Focus fix. Meniu pentru setări, ajustări ±15s, skip, înlocuire, terminare; dialog pentru imagini, detalii și serii editabile. Fullscreen API unde este disponibil, PWA standalone pe iOS. Fotografii reale din Free Exercise DB, incluse local; vezi MEDIA.md. Ecrane foarte mici sau zoom mare pot necesita scroll de siguranță. Nu pretindem compatibilitate pe toate telefoanele fără teste fizice.

## Persistență și limitări
Date locale (login/DB/sync la etapa 2), o singură filă/dispozitiv recomandat. Sesiunile v0.1.1 sunt migrate păstrând seriile confirmate și revenind în starea Pregătit în loc să reia un timer vechi incompatibil. Cronometru absolut; semnalele în fundal pot fi suspendate. Configurarea standard nu modifică sesiunea curentă; setările individuale afectează fazele următoare, nu resetează un countdown activ. Teste Node și Playwright pe GitHub Actions; testare pe telefoane reale rămâne necesară.

## Etape
1. Live Workout și timer. 2. DB, autentificare și jurnal. 3. Bibliotecă/programe. 4. Analytics/export. 5. Teste finale, securitate și deployment.
