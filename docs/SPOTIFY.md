# Spotify Connect — configurare globală

Nu mai introduci Client ID-ul în GYM. Administratorul îl configurează o singură dată pe server. Este identificatorul public al aplicației; Client Secret nu este necesar cu Authorization Code + PKCE.

## Spotify Developer Dashboard

1. Deschide https://developer.spotify.com/dashboard, selectează aplicația existentă (nu trebuie creată din nou).
2. Settings: Web API, Redirect URIs: exact https://gym.tavro.ro/ (slash final). Save. Copiază Client ID, nu Client Secret.
3. Verifică tierul Personal și Spotify Premium pentru proprietarul aplicației. Pentru alte conturi, adaugă e-mailul Spotify în User Management. Controlul redării cere Premium pentru utilizator. Personal este pentru proiecte personale necomerciale, nu acces public nelimitat.

## cPanel

În Terminal, după actualizarea din Git, editează fișierul existent (nu îl înlocui):

    cd ~/gym-command-center
    nano .env

Adaugă sau modifică o singură linie:

    SPOTIFY_CLIENT_ID=CLIENT_ID_COPIAT_DIN_SPOTIFY

APP_ORIGIN rămâne https://gym.tavro.ro, baza de date și celelalte variabile rămân intacte. Dacă variabila este setată în panel, valoarea exportată acolo are prioritate. Salvează nano (Ctrl+O, Enter, Ctrl+X), apoi repornește aplicația folosind scriptul de update, în mediul Node.js cPanel.

    bash scripts/update.sh

Pentru hosting fără restart Passenger automat folosește --manual-restart și Restart în panel. Nu copia .env.example peste .env. Verifică https://gym.tavro.ro/api/spotify-config: status configured, clientId (public), redirectUri https://gym.tavro.ro/. Nu expune parola DB sau Client Secret.

## Utilizator

Închide toate filele/PWA și redeschide online. Acasă > Conectează Spotify > Conectează contul Spotify. Autorizează în pagina oficială și revino în aceeași filă. Dacă Android deschide callback-ul într-o altă filă fără sessionStorage, conectează-te din Chrome în aceeași filă; nu șterge datele site-ului. Deschide Spotify pe telefon, pornește o melodie și revino în GYM. Play/Pauză și Next Song sunt în Focus. Spotify nu este redat în GYM, comenzile afectează dispozitivul activ (care poate fi și alt dispozitiv). Conectarea din timpul unui antrenament avertizează că timerul poate continua; nu îl resetează. Recomand conectarea înainte de sesiune.

## Autorizare și limite

- Configurația globală vine din /api/spotify-config cu no-store; nu se cachează în PWA. Fără ID sau ID invalid, aplicația Gym funcționează normal, iar dialogul afișează instrucțiuni explicite.
- OAuth cu PKCE S256, state aleator, callback în maximum 10 minute. Tokenurile per profil și sesiune de browser nu ajung în SQL, backupuri sau Git. Este necesară reconectarea după pierderea sesiunii browserului sau după schimbarea Client ID/scopurilor. Deconectarea elimină autorizarea locală; revocarea accesului la nivel de Spotify se face în https://www.spotify.com/account/apps/.
- Scopuri: user-read-playback-state pentru GET /v1/me/player (inclusiv pauză), user-modify-playback-state pentru PUT play/pause și POST next. Fără Client Secret. Refresh token este folosit la expirarea access token. 401 cere reconectare, 403 verificare Premium/User Management, 204/404 pornire melodie pe Spotify, 429 respectă Retry-After și nu reexecută automat comenzi.
- Teste cu răspunsuri simulate, fără un cont Spotify real. Configurarea și autorizarea reală depind de contul și hostingul tău.

Referințe: https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow ; https://developer.spotify.com/personal/documentation/web-api/concepts/access-tiers ; https://developer.spotify.com/personal/documentation/web-api/tutorials/control-playback
