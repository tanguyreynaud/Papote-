// gestion.js, chapitre 27 : Récap du lundi
import { prevenir } from '../dialogue.js';
import { appeler, messageErreur } from '../gestion-api.js';
import { $ } from './00-debut.js';
import { pluriel } from './01-mise-en-forme.js';

// ---------- Récap du lundi ----------

$('btn-recap').addEventListener('click', async () => {
  const b = $('btn-recap');
  b.disabled = true;
  try {
    const r = await appeler('gestionRecapMaintenant');
    prevenir(`Récap envoyé à contact@mapapote.fr.${Number.isFinite(r && r.aFaire) ? ` ${pluriel(r.aFaire, 'point')} à faire.` : ''}`);
  } catch (e) {
    prevenir(messageErreur(e));
  } finally {
    b.disabled = false;
  }
});

