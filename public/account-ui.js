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
          throw Error('Serverul nu a confirmat activitățile. Verifică înainte de deconectare.');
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
  $('exportLocal').onclick = async () => {try{await account.exportLocal()}catch(e){txt('accountError',e.message)}};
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
        txt('accountError', 'Backup restaurat pe server.');
      else txt('accountError', 'Restaurare anulată.');
    } catch (e) {
      txt('accountError', e.message);
    } finally {
      $('restoreBackup').disabled = false;
      $('restoreFile').value = '';
    }
  };
  $('resolveConflict').onclick = () => {try{account.exportRecovery()}catch(e){txt('accountError',e.message)}};
  return { open: openAccount, render: renderAccount };
}
