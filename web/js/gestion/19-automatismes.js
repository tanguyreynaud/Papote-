// gestion.js, chapitre 19 : Automatismes
import { appeler, signalerChangement, messageErreur } from '../gestion-api.js';
import { $ } from './00-debut.js';
import { pluriel, h } from './01-mise-en-forme.js';
import { lierAfficherAutomatique } from './liens.js';
import { donnees } from './etat.js';

lierAfficherAutomatique(afficherAutomatique);

// ---------- Automatismes ----------

function afficherAutomatique() {
  const a = donnees && donnees.automatique;
  if (!a) {
    $('automatique').replaceChildren('Premier passage cette nuit.');
    return;
  }
  const quand = new Date(a.le).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
  const fait = [
    a.factures.length ? `${pluriel(a.factures.length, 'facture')} créée${a.factures.length > 1 ? 's' : ''} (${a.factures.join(', ')})` : null,
    a.avoirs.length ? `${pluriel(a.avoirs.length, 'avoir')} (${a.avoirs.join(', ')})` : null,
    a.depenses ? `${pluriel(a.depenses, 'dépense mensuelle')} ajoutée${a.depenses > 1 ? 's' : ''}` : null,
    (a.stock || []).length ? `stock mis à jour (${a.stock.join(', ')})` : null,
    (a.etiquettes || []).length ? `étiquette de retour envoyée à ${a.etiquettes.join(', ')}` : null,
    (a.livres || []).length ? `colis reçu par ${a.livres.join(', ')}` : null,
  ].filter(Boolean);
  $('automatique').replaceChildren(
    `Dernier passage le ${quand} : ${fait.length ? fait.join(', ') : 'rien à faire'}.`,
    ...(a.erreurs || []).map((x) => h('span', { class: 'error' }, h('br'), x)),
  );
}

$('btn-automatiser').addEventListener('click', async () => {
  const b = $('btn-automatiser');
  b.disabled = true;
  $('automatique').textContent = 'En cours…';
  try {
    await appeler('gestionAutomatiser');
    signalerChangement();
  } catch (e) {
    $('automatique').replaceChildren(h('span', { class: 'error' }, messageErreur(e)));
  } finally {
    b.disabled = false;
  }
});

