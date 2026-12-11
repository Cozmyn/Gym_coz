import { $, txt } from './ui.js';

// Account screen actions only; account.js remains responsible for synchronization.
export function createAccountUI({
  account,
  initial,
  hasSession,
  getData,
  sportStore,
  disconnectSpotify,
  refreshProfile,
  show: shown,
  home: returnHome,
  openDialog,
  renderHome,
}) {
  let signup = false;
  function renderAccount() {
    const member = account.member;
    txt('accountTitle', member ? 'Contul tău' : signup ? 'Creează cont' : 'Bine ai revenit');
    txt('accountEmailLabel', member ? account.selection.email : 'Datele tale, pe serverul tău.');
    $('memberActions').hidden = !member;
    $('accountBack').hidden = !initial.selection;
    $('signupMode').hidden = member;
    $('inviteWrap').hidden = !signup;
    $('accountInvite').required = signup;
    $('accountPassword').minLength = signup ? 12 : 1;
    $('accountSubmit').textContent = signup ? 'Creează cont' : 'Conectează-te';
    $('importWrap').hidden = member || !initial.legacyGuest;
    $('accountExportGuest').hidden = !member || !initial.legacyGuest;
    $('headerAccount').hidden = !member;
    $('headerAccount').title = member ? 'Contul meu · ' + account.selection.email : 'Contul meu';
    $('restoreBackup').hidden = !initial.selection;
    txt('signupMode', signup ? 'Ai deja cont? Conectează-te' : 'Creează cont cu invitație');
    $('accountLogin').hidden = member;
    if (member) {
      $('accountEmail').value = account.selection.email;
      $('accountEmail').readOnly = true;
    } else $('accountEmail').readOnly = false;
  }
  function openAccount() {
    signup = false;
    txt('accountError', '');
    renderAccount();
    shown('account');
    refreshProfile();
    void sportStore.legacyBackup().then(value=>{if(account.member)$('accountExportLegacySports').hidden=!value}).catch(()=>{});
  }
  $('homeAccount').onclick = openAccount;
  $('headerAccount').onclick = openAccount;
  $('accountBack').onclick = returnHome;
  $('signupMode').onclick = () => {
    signup = !signup;
    renderAccount();
    txt('accountError', '');
  };
  $('accountLogin').onsubmit = async (ev) => {
    ev.preventDefault();
    if(account.member)return;
    $('accountSubmit').disabled = true;
    txt('accountError', '');
    try {
      await account.login({
        email: $('accountEmail').value,
        password: $('accountPassword').value,
        invite: $('accountInvite').value,
        signup,
        importGuest: $('importGuest').checked,
      });
    } catch (e) {
      txt('accountError', e.message);
      $('accountSubmit').disabled = false;
      $('accountPassword').value = '';
    }
  };
  $('accountLogout').onclick = async () => {
    if (hasSession()) {
      txt('accountError', 'Încheie sesiunea activă înainte de deconectare.');
      return;
    }
    $('accountLogout').disabled = true;
    try {
      await sportStore.initialize;
      if (sportStore.active) throw Error('Finalizează activitatea sportivă înainte de deconectare.');
      if (sportStore.ready) {
        if (!(await sportStore.prepareLogout()))
          throw Error('Există activități nesincronizate. Sincronizează-le înainte de deconectare.');
        await sportStore.clearCache();
      }
      disconnectSpotify();
      await account.logout();
    } catch (e) {
      txt('accountError', e.message);
      $('accountLogout').disabled = false;
    }
  };
  $('syncNow').onclick = async () => {
    $('syncNow').disabled = true;
    try {
      await account.flush(true);
    } finally {
      $('syncNow').disabled = false;
    }
  };
  $('exportLocal').onclick = () => account.exportLocal();
  $('accountExportGuest').onclick = () => account.exportGuest();
  $('accountExportLegacySports').onclick = async () => {
    try {
      const value=await sportStore.legacyBackup();
      if(!value)return;
      const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='gym-sporturi-legacy.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),2000);
    }catch(e){txt('accountError',e.message)}
  };
  $('restoreBackup').onclick = () => {
    $('restoreFile').value = '';
    $('restoreFile').click();
  };
  $('restoreFile').onchange = async () => {
    const file = $('restoreFile').files?.[0];
    if (!file) return;
    $('restoreBackup').disabled = true;
    txt('accountError', 'Restaurare în curs…');
    try {
      if (await account.restore(file))
        txt('accountError', 'Backup restaurat local. Dacă ai cont, sincronizarea continuă automat.');
      else txt('accountError', 'Restaurare anulată.');
    } catch (e) {
      txt('accountError', e.message);
    } finally {
      $('restoreBackup').disabled = false;
      $('restoreFile').value = '';
    }
  };
  $('resolveConflict').onclick = async () => {
    if (hasSession()) {
      txt('accountError', 'Încheie sesiunea activă înainte de rezolvarea conflictului.');
      return;
    }
    try {
      const remote = await account.inspectConflict();
      openDialog(
        'Conflict de sincronizare',
        '<p class="menu-caption">Datele diferă între dispozitive. Nu am suprascris nimic automat. Alege explicit versiunea dorită; cealaltă copie va fi exportată ca JSON.</p><div class="panel" id="conflictSummary"></div><div class="menu-list"><button type="button" id="useServer">Păstrează versiunea serverului</button><button type="button" id="useLocal">Trimite versiunea locală</button><button type="button" id="conflictBackup">Descarcă copia locală</button></div>',
      );
      txt(
        'conflictSummary',
        'Local: ' +
          getData().history.length +
          ' sesiuni · Server: ' +
          remote.state.history.length +
          ' sesiuni' +
          (remote.state.session ? ' · sesiune activă pe server' : ''),
      );
      $('conflictBackup').onclick = () => account.exportLocal();
      for (const [id, choice] of [
        ['useServer', 'remote'],
        ['useLocal', 'local'],
      ]) {
        $(id).disabled = !!remote.state.session;
        $(id).onclick = async () => {
          if (
            !confirm(
              'Confirmi înlocuirea versiunii ' +
                (choice === 'remote' ? 'locale' : 'de pe server') +
                '? Copia anterioară va fi exportată.',
            )
          )
            return;
          try {
            await account.resolve(choice, remote.revision);
            $('dialog').close();
            renderHome();
          } catch (e) {
            txt('dialogError', e.message);
          }
        };
      }
    } catch (e) {
      txt('accountError', e.message);
    }
  };
  return { open: openAccount, render: renderAccount };
}
