// Paiement en retard (Tanguy, 29/12 : le bandeau « Papote est en pause » faisait vieillot, et « Paiement refusé » devait
// montrer une grosse croix rouge). Trois états, un seul bouton « Régler » qui règle toute la somme :
//   refuse : tout marche encore ; carte claire, carte bancaire et croix rouge.
//   pause  : l'accueil devient un seul écran, la tablette comme la voit la personne (icons/tablette-pause.webp).
//   arret  : en pause, et l'abonnement s'arrête à une date ; régler avant le fait continuer.
const el = (tag, className, texte) => Object.assign(document.createElement(tag), { className, textContent: texte || '' });
const jour = (t) => {
  const d = t?.toDate ? t.toDate() : new Date(t);
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');
};
export const sommeRetard = (centimes) => `${(centimes / 100).toLocaleString('fr-FR', { minimumFractionDigits: centimes % 100 ? 2 : 0 })}\u00a0€`;

/** { type, avant?, depuis?, fin?, montant?, qui? } ou null. `retard` : { montant, depuis } du serveur (responsables). */
export function etatRetard({ abo, admin, retard, qui }) {
  if (!abo?.stripeSubscriptionId) return null;
  if (abo.statut === 'impaye' && admin) return { type: 'refuse', avant: abo.graceJusqua ? jour(abo.graceJusqua) : null, montant: retard?.montant, enRoute: retard?.enRoute };
  if (abo.statut !== 'suspendu') return null;
  const fin = abo.resiliationLe && (abo.resiliationLe.toDate ? abo.resiliationLe.toDate() : new Date(abo.resiliationLe));
  const arret = abo.arretImpaye === true && fin > new Date();
  return {
    type: arret ? 'arret' : 'pause',
    avant: arret ? jour(fin) : null,
    // Arrêt demandé par le client ou décidé par Papote : régler fait tout revenir, mais seulement jusqu'à cette date.
    fin: !arret && fin > new Date() ? jour(fin) : null,
    depuis: retard?.depuis ? jour(retard.depuis) : null,
    montant: admin ? retard?.montant : undefined,
    enRoute: admin ? retard?.enRoute : undefined,
    qui: admin ? null : qui,
  };
}

const carteRefusee = (enRoute) => {
  const c = el('div', 'retard-cb');
  c.setAttribute('aria-hidden', 'true');
  c.innerHTML = '<span class="cb"><i class="cb-puce"></i><i class="cb-numero">•••• ••••</i><i class="cb-trait"></i></span><span class="cb-croix"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="4.2" stroke-linecap="round"/></svg></span>';
  if (enRoute) c.querySelector('.cb-croix').remove();
  return c;
};
const tablette = () => {
  const t = el('div', 'retard-tablette');
  t.setAttribute('aria-hidden', 'true');
  t.append(Object.assign(new Image(960, 600), { src: 'icons/tablette-pause.webp', alt: '' }));
  return t;
};
const quand = (e) => (e.enRoute ? '' : e.avant ? `À régler avant le ${e.avant}` : e.depuis ? `Dû depuis le ${e.depuis}` : '');
const phrase = (e) => (e.enRoute ? 'Votre banque traite le prélèvement. Rien d\'autre à faire.' : e.type === 'refuse' ? 'Tout fonctionne encore jusque-là.'
  : e.type === 'arret' ? 'Ensuite, l\'abonnement s\'arrête.'
    : e.fin ? `Tout revient dès que c'est réglé, jusqu'au ${e.fin}.` : 'Tout revient dès que c\'est réglé.');

function carte(e) {
  const textes = el('div', `retard-textes${e.montant ? '' : ' sans-somme'}`);
  textes.append(el('p', 'retard-titre', e.enRoute && e.type === 'refuse' ? 'Paiement en cours' : e.type === 'refuse' ? 'Paiement refusé' : 'Papote est en pause'));
  if (e.montant) textes.append(el('p', 'retard-somme', sommeRetard(e.montant)));
  if (!e.qui && quand(e)) textes.append(el('p', 'retard-quand', quand(e)));
  textes.append(el('p', 'retard-phrase', e.qui || phrase(e)));
  return [e.type === 'refuse' ? carteRefusee(e.enRoute) : tablette(), textes];
}
function scene(e) {
  const titre = el('h2', 'retard-grand', e.type === 'arret' ? 'Papote s\'arrête le ' : 'Papote est en ');
  titre.append(el('em', '', e.type === 'arret' ? e.avant : 'pause'));
  return [titre, el('p', 'retard-phrase', e.qui || (e.type === 'arret' && !e.enRoute ? 'Réglez avant, et tout revient.' : phrase(e))), tablette()];
}

/** Dessine l'état dans `zone` (rien n'est refait si rien n'a changé). L'animation ne joue qu'à la première apparition. */
export function dessinerRetard(zone, etat, { plein = false } = {}) {
  const cle = etat ? JSON.stringify(etat) : '';
  if ((zone.dataset.etat || '') === cle) return;
  const deja = zone.dataset.vu === etat?.type;
  zone.dataset.etat = cle;
  zone.hidden = !etat;
  if (!etat) { zone.dataset.vu = ''; zone.replaceChildren(); return; }
  zone.dataset.type = etat.type;
  zone.classList.toggle('retard-anime', !deja);
  zone.dataset.vu = etat.type;
  zone.replaceChildren(...(plein && etat.type !== 'refuse' ? scene(etat) : carte(etat)));
}
