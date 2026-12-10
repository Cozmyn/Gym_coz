# Competition — activități independente (extindere cerută înainte de etapa 2)

Status: specificație aprobată ca cerință, implementare numai după aprobarea etapei 2; verificarea și clasamentele apar în etapele 3–4. Nu schimbă motorul de sală sau încălzirea existentă.

## Fluxul utilizatorului

Un acces nou „Activitate sportivă” pe Acasă, în același stil, fără redenumirea butoanelor existente. Alegerea categoriei, tipului și opțional a țintei (timp sau distanță); Start / Pauză / Continuă / Finalizează. Cronometru local-first, fără exerciții sau serii fictive. Posibilitatea unei activități doar cu durată (fotbal, ping-pong etc.), inclusiv salvare manuală ca activitate declarată. O singură sesiune activă per cont/dispozitiv, fără suprapunere cu Focus. Recuperare după închidere/reload; expirarea sesiunii online nu împiedică salvarea locală. Nu necesită telefon în mână în timpul sportului.

## Catalog și date

Tipuri de activitate inițiale: mers, mers rapid/Nordic, alergare outdoor sau bandă, drumeție, bicicletă outdoor sau staționară, eliptică, înot, fotbal/mini-fotbal, baschet, tenis (simplu/dublu), tenis de picior (futnet), padel, ping-pong, badminton, volei, handbal, squash, box, dans, yoga, canotaj, alte activități din catalog. Catalog căutabil, ID-uri stabile, favorite; alte activități pot fi declarate fără calorii inventate. Pentru fiecare activitate se înregistrează tip, variantă, data, durată totală și activă, pauze explicite, greutatea corporală la data activității, intensitate/RPE opțional, note, kcal totale și active estimate (metodă, cod MET, versiune, calitate), sursa datelor (cronometru, manual, eventual import), statusul de verificare. Câmpurile specifice sportului sunt opționale; nu se obligă utilizatorul să introducă repetări sau distanță la sporturi fără asemenea metrici.

| Activitate | Metrici specifice |
|---|---|
| Alergare/mers/drumeție | Distanță, ritm min/km, viteză, diferență de nivel dacă disponibilă; outdoor/indoor |
| Ciclism | Distanță, viteză, putere W sau diferență de nivel opțională |
| Bandă/eliptică/bicicletă staționară | Durată, distanță/putere/viteză/înclinație unde sunt disponibile |
| Înot | Distanță, stil, bazin/lungime, lungimi, ritm /100 m, fără GPS sub apă |
| Fotbal, baschet, handbal, volei | Tip joc/antrenament, timp de joc, pauze, intensitate, scor opțional |
| Tenis, padel, futnet, ping-pong, badminton, squash | Simplu/dublu unde se aplică, timp de joc, pauze, scor/seturi de meci opționale; nu serii de sală |
| Alte activități | Durată și variantă, parametri doar unde au sens |

Greutatea rămâne preluată din body_measurements, iar înălțimea din profil. Pulsul sau datele ceasului pot fi introduse opțional și marcate ca declarate; integrarea directă cu wearables nu este necesară pentru prima versiune.

## Surse și exemple MET

Sursa de bază: [2024 Adult Compendium](https://pacompendium.com/adult-compendium/) și [articolul științific](https://pubmed.ncbi.nlm.nih.gov/38242596/) (adulți 19–59 ani; 1.114 activități; valorile sunt estimate sau măsurate la nivel de studiu, nu personal). Catalog local versionat, cod specific, descriere proprie în română, proveniență și marcaj measured/estimated după verificare în sursa originală.

| Variantă exemplificativă | Cod | MET |
|---|---|---:|
| Mers moderat ~4,5–5,5 km/h | 17190 | 3,8 |
| Mers rapid ~5,6–6,3 km/h | 17200 | 4,8 |
| Jogging ritm ales | 12020 | 7,5 |
| Alergare ~8,0–8,4 km/h | 12030 | 8,5 |
| Bicicletă recreativă sub 16 km/h | 01010 | 4,0 |
| Bicicletă ritm moderat ales | 01016 | 7,0 |
| Înot liber lent/recreativ | 18240 | 5,8 |
| Înot liber rapid | 18230 | 9,8 |
| Fotbal recreativ | 15610 | 7,0 |
| Fotbal competitiv | 15605 | 9,5 |
| Baschet joc | 15040 | 8,0 |
| Baschet fără meci | 15050 | 6,0 |
| Tenis simplu | 15690 | 8,0 |
| Tenis dublu, general | 15685 | 4,5 |
| Tenis moderat | 15675 | 6,8 |
| Ping-pong | 15660 | 4,0 |
| Badminton recreativ | 15030 | 5,5 |
| Squash general | 15652 | 7,3 |
| Volei recreativ | 15720 | 3,0 |
| Handbal pe echipe | 15330 | 8,0 |

Surse directe: [Walking](https://pacompendium.com/walking/), [Running](https://pacompendium.com/running/), [Bicycling](https://pacompendium.com/bicycling/), [Water Activities](https://pacompendium.com/water-activities/), [Sports](https://pacompendium.com/sports/), [Conditioning](https://pacompendium.com/conditioning-exercise/). Nu se interpolază automat intensitățile între discipline.

Padel nu este echivalent cu paddleball. [Aspetar](https://journal.aspetar.com/en/journals/volume-12-targeted-topic-sports-medicine-in-padel/practical-sports-science-recommendations-for-padel-players-of-all-levels) indică o aproximație de 500 kcal/oră pentru 70 kg, cu dovezi limitate; [review-ul sporturilor cu rachetă](https://pmc.ncbi.nlm.nih.gov/articles/PMC10101231/) citează VO2 mediu ~24 ml/kg/min într-un eșantion de juniori. Un MET provizoriu ~6,9 este doar derivat orientativ și nu se tratează ca valoare validată pentru toți adulții. În etapa 2 se evaluează metoda și limitele; până atunci padel și futnet pot avea durată/rezultate fără kcal clasabile. Futnet nu este fotbal sau sepak takraw; nu se atribuie arbitrar codul unui alt sport. Pentru sporturi fără sursă adecvată, kcal rămân indisponibile sau estimări proxy explicit documentate, excluse implicit din clasamentul kcal.

Formula kcal brute = MET × 3,5 × greutate_kg / 200 × minute; active = max(MET−1,0) × 3,5 × greutate_kg / 200 × minute. Folosește durata care corespunde protocolului sursă: pauzele normale incluse în măsurarea unei activități intermitente nu se scad de două ori; opririle explicite, timpul de meniu și timpul inactiv evident se exclud din durata relevantă. Nu se calculează calorii dacă greutatea sau durata lipsesc. Se păstrează metoda și versiunea estimării.

## Arhitectură (etapa 2)

Module dedicate și tabele aditive pentru sporturi, de exemplu sport_activities și sport_activity_estimates; schema exactă se decide în etapa 2. Nu se transformă activitatea sportivă în workout_sets artificiale și nu se falsifică tipul programului. Flux de sincronizare separat, cu revizie, identificator stabil și operații idempotente; coadă locală izolată pe utilizator. Integrare în jurnal/Progres printr-un model de citire comun, cu discriminant strength_workout / sport_activity și exporturi compatibile. Antrenamentele de sală rămân intacte. Afișează totalul activităților și defalcarea pe sport, durată, distanță unde este comparabilă, kcal estimate, frecvență; progresul de forță rămâne specific exercițiilor de sală. Cardio deja inclus ca încălzire nu se numără de două ori ca activitate separată. Obiective individuale: distanță, timp, frecvență sau performanță comparabilă.

## Verificare (etapa 3)

Evenimente start/pauză/reluare/final, marcaje temporale server-side, duplicări, suprapuneri, viteze improbabile pentru sportul respectiv, distanță/durată incompatibile, editări retroactive. În mod opțional și transparent, GPS la început/final, fără urmărire permanentă; indoor/înot pot folosi altă verificare. Nu se penalizează opririle naturale, deplasarea redusă la ping-pong ori imposibilitatea GPS-ului sub apă. Localizarea este un semnal, nu dovada că persoana a făcut sport. Activitățile manuale sau offline sunt înregistrate, dar marcate neverificate până la evaluare. Traseul GPS continuu și integrarea wearable sunt opțiuni separate, nu condiții pentru prima versiune. Datele exacte de localizare nu se partajează în clasamente.

## Competiții (etapa 4)

Activitățile independente și sala folosesc aceeași perioadă, cont și mecanism de validare. Categorii: zile active, minute valide, consecvență, kcal documentate, progres specific disciplinei. Clasamentul de distanță numai în aceeași disciplină; kilometrii alergați nu se compară direct cu cei pedalați. Scorurile de meci și seturile de tenis nu intră în totalul seriilor de sală. Scorul general normalizează obiectivele, plafonează punctele și previne dublarea/suprapunerea activităților. Nu recompensează pierderea rapidă în greutate sau antrenamentul excesiv. Publicarea datelor respectă preferințele profilului.

## Teste de acceptare

Alergare singură, mers singur, înot fără GPS, fotbal și ping-pong numai cu timp, tenis/padel/futnet fără repetări, activitate necunoscută fără kcal, pauză/reluare/offline, recuperare, izolare între conturi, lipsa greutății, validare MET și formula, diferența dintre timpul total și activ, exclusivitate cu Focus, jurnal/export agregat fără dublare, compatibilitate backup și regresie completă a salii. Activitățile adăugate nu schimbă designul sau denumirile existente.
