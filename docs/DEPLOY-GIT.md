# Actualizări direct din GitHub în cPanel

Ramura de producție este **main**. Nu este necesară descărcarea de ZIP la fiecare actualizare. Scripturile sunt gândite pentru o clonă Git dedicată, situată în afara public_html, gestionată de Passenger/Application Manager sau CloudLinux Node.js Selector. Nu configura și un al doilea mecanism de deploy automat pentru același director.

## Prima instalare (o singură dată)

1. Creează un subdomeniu HTTPS, o bază MySQL/MariaDB și un utilizator dedicat, apoi configurează aplicația Node.js 22+ din cPanel. Root recomandat: gym-command-center; startup: app.js. Consultă [STEP-5.md](STEP-5.md).
2. În Terminal:

```bash
git clone --branch main --single-branch https://github.com/Cozmyn/Gym_coz.git "$HOME/gym-command-center"
cd "$HOME/gym-command-center"
cp .env.example .env
chmod 600 .env
```

Editează .env cu APP_ORIGIN, NODE_ENV=production și datele DB reale. Nu pune secrete în Git. Dacă variabilele sunt stabilite doar în panoul de hosting, terminalul trebuie să primească aceleași valori, preferabil din același .env privat. Variabilele deja exportate au prioritate.

3. Dacă folosești Setup Node.js App (CloudLinux), activează mediul virtual folosind **comanda exactă afișată în pagina aplicației**. Verifică node --version (22+) și npm --version. Apoi:

```bash
bash scripts/update.sh --manual-restart
```

Pornește sau restartează aplicația din panou și verifică https://subdomeniul-tau/health. Pentru Application Manager/Passenger deja înregistrat, poți rula fără --manual-restart.

## Actualizarea normală

După ce modificările au fost testate și integrate în GitHub main, termină și sincronizează sesiunile active. Fă backup SQL și JSON înainte de update (obligatoriu dacă schema sau migrarea se schimbă). Activează mediul Node.js din panou, dacă e necesar, apoi:

```bash
cd "$HOME/gym-command-center"
bash scripts/update.sh
```

Scriptul:
- verifică ramura main, un working tree curat și Node.js 22+;
- blochează rulările simultane și descarcă origin/main; acceptă numai fast-forward (fără reset forțat);
- cere confirmare dacă fișierele DB/migrare se schimbă, înainte de a aplica noul commit;
- refuză commituri care urmăresc .env, backups/, tmp/ sau node_modules/;
- instalează dependențele numai când lockfile-ul, versiunea Node sau modul de instalare se schimbă (sau lipsesc dependențe); npm ci --omit=dev în mediul standard;
- folosește npm install fără argumente dacă node_modules este symlink CloudLinux Selector (poți forța acest mod cu GYM_NPM_MODE=selector);
- inițializează schema prin npm run db:init (migrarea curentă este repetabilă);
- pentru Passenger, solicită restart prin tmp/restart.txt și verifică /health;
- afișează revizia Git. Nu șterge .env, backupuri sau baza de date și nu face rollback automat.

Dacă hostingul nu folosește Passenger/restart.txt, utilizează bash scripts/update.sh --manual-restart, apoi Restart sau Redeploy în panou și verifică /health. Unele platforme Web Apps construiesc din propria clonă și necesită Redeploy din panou; scriptul este destinat unei aplicații care rulează din directorul Git local, nu substituie mecanismul de build al acelor platforme.

Scriptul nu descarcă un backup SQL în locul tău. Pentru execuție fără terminal interactiv, --backup-confirmed înseamnă că ai făcut și verificat deja backupul. Nu utiliza flagul dacă nu ai backup. Deploy-ul în același director nu este atomic: poate exista o scurtă întrerupere sau o fereastră cu fișiere noi și proces vechi. Pentru migrare sau schimbări importante, oprește aplicația / folosește o fereastră de mentenanță înainte de update. Dacă ai oprit explicit aplicația, pornește-o din panel după --manual-restart.

## Repository privat (dacă este cazul)

Generează în terminal o cheie SSH dedicată exclusiv repository-ului:

```bash
mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
ssh-keygen -t ed25519 -f "$HOME/.ssh/gym_coz_deploy" -C "gym-coz-cpanel"
cat "$HOME/.ssh/gym_coz_deploy.pub"
```

Nu suprascrie o cheie deja existentă. Protejează cheia privată; folosește agent SSH pentru passphrase dacă este disponibil. În GitHub > Cozmyn/Gym_coz > Settings > Deploy keys > Add deploy key, adaugă **doar cheia publică** .pub, fără Allow write access. La prima conectare verifică amprenta hostului GitHub cu documentația oficială înainte să o accepți.

Adaugă un alias în ~/.ssh/config fără a suprascrie alte intrări:

```sshconfig
Host github-gym
  HostName github.com
  User git
  IdentityFile ~/.ssh/gym_coz_deploy
  IdentitiesOnly yes
```

```bash
chmod 600 "$HOME/.ssh/config"
ssh -T github-gym
git clone --branch main --single-branch git@github-gym:Cozmyn/Gym_coz.git "$HOME/gym-command-center"
```

Mesajul GitHub de autentificare reușită fără shell este normal (ssh -T poate avea cod de ieșire 1). Dacă ai deja clonat prin HTTPS, nu clona din nou: git -C "$HOME/gym-command-center" remote set-url origin git@github-gym:Cozmyn/Gym_coz.git. Nu trimite cheia privată în conversație.

## Actualizări pe telefon

După update, sincronizează înainte de a închide aplicația PWA. Închide toate filele/app-ul și redeschide online, ca service worker să activeze noua versiune. Pentru viitoare modificări de frontend, dezvoltatorul trebuie să incrementeze versiunea CACHE din public/sw.js și să verifice lista de resurse offline. Nu șterge datele site-ului doar pentru refresh.

## Dacă ai deja fișiere instalate din ZIP

Nu inițializa Git peste un director necunoscut și nu copia peste configurație. Fă backup SQL + JSON, clonează main într-un director nou privat, transferă local doar configurația .env (sau aceleași variabile), inițializează schema și schimbă root-ul aplicației în panel. Păstrează vechiul director privat până ce verifici datele și /health. Dacă ai o clonă veche Git, verifică git status și git branch --show-current înainte de a trece la main. Nu folosi reset --hard.

## Erori și verificare

- node/npm indisponibil: activează mediul exact afișat de cPanel.
- git fetch refuzat: verifică URL-ul origin și cheia de acces.
- local changes / divergent: folosește git status și git log; păstrează modificările, nu forța resetarea.
- npm sau db:init a eșuat: nu a fost cerut restartul; corectează eroarea și rulează din nou scriptul. Codul Git poate fi deja actualizat, iar migrarea poate fi parțial aplicată. Nu șterge tabelele.
- lock existent: confirmă că nu mai rulează niciun update înainte de a șterge directorul .git/gym-update.lock cu rmdir.
- restart/health eșuat: verifică logurile din cPanel și opțiunea Restart/Redeploy; nu presupune că procesul rulează noua versiune doar pentru că git a avansat. /health validează conectarea DB și starea serverului, nu identifică exact commitul procesului.
- Nu reveni automat la o versiune veche după o migrare DB. Verifică compatibilitatea și backupul; restaurarea SQL se face cu aplicația oprită și datele corecte.

Referințe:
- https://docs.cpanel.net/knowledge-base/web-services/how-to-install-a-node.js-application/
- https://docs.cpanel.net/knowledge-base/web-services/guide-to-git-set-up-access-to-private-repositories/
- https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys
- https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints
- https://docs.cloudlinux.com/cloudlinuxos/cloudlinux_os_components/
