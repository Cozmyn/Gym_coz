import { ACTIVITIES } from './activity-met.js';
import { $, element, button } from './ui.js';

const popular = ['run','walk','bike','football','basketball','tennis','padel','swim'];
export function bindQuickActivity({ sports, hasGym, openGym, openDialog }) {
  $('quickActivity').onclick = () => {
    if (hasGym()) { openGym(); return; }
    if (sports.active()) { sports.open(); return; }
    openDialog('Activitate rapidă',
      '<p class="menu-caption">Alege sportul și pornește cronometrul. Intensitatea și GPS-ul pot fi verificate înainte de Start.</p><div id="quickSportChoices" class="menu-list"></div>');
    const host = $('quickSportChoices');
    for (const id of popular) {
      const sport = ACTIVITIES.find(a => a.id === id);
      host.append(button(sport.label, () => {
        $('dialog').close();
        sports.open(id);
      }, 'secondary full'));
    }
    host.append(button('Toate sporturile', () => {
      $('dialog').close();
      sports.open();
    }, 'secondary full'));
  };
}
