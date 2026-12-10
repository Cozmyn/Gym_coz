# Editare rapidă a seriilor

- Exerciții: butoanele minus/plus sau tastarea unei valori de la 1 la 30 modifică seriile implicite pentru adăugări noi în programe. Detaliile exercițiului permit și editarea seriilor din programele active existente (A/B și personalizate), separat. Nu se modifică sesiunile deja începute.
- Programele mele: Workout A/B > Editează serii > Salvează. Timpii standard, repetările și ordinea exercițiilor rămân neschimbate.
- Program nou / Editează: alegi seriile din bibliotecă în momentul adăugării. După adăugare, modifici direct pe card; totalul de serii și durata estimată se actualizează. Salvează programul la final. Modificările din selectorul unui program nu schimbă implicitul bibliotecii.
- Preferințele se sincronizează și se exportă în JSON. Câmpul opțional exerciseSets extinde snapshotul existent, fără migrare SQL. Backupurile vechi rămân valide. Istoricul și sesiunile active păstrează copia lor de program.
- Actualizare: finalizează și sincronizează sesiunea activă, exportă backup JSON și apoi rulează din mediul Node.js cPanel: `cd ~/gym-command-center && bash scripts/update.sh`. Închide toate filele/PWA și redeschide online (cache v15). Fotografii, Spotify și logica cronometrelor nu se schimbă.
