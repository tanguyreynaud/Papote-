// Bloc « Impayé » de l'admin (30/11) : posé en haut de la commande et de la famille quand l'abonnement est en retard
// de paiement ou suspendu. Une ligne en gras, puis en noir ce qui se passe, et les actions possibles en petits boutons
// de même taille. Avant, l'alerte de l'accueil ouvrait une page où rien ne parlait de l'impayé (tests du 30/11).
// Mêmes règles que le serveur : 7 jours où tout marche encore (graceJusqua), puis pause, arrêt tout seul à 30 jours.
// « 1er novembre » (pas « 1 novembre »), jour et mois jamais coupés en fin de ligne.
const jour = (ms) => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ').replace(' ', '\u00a0');
const ARRET_JOURS = 30;

function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v);
  }
  e.append(...enfants.filter((x) => x != null && x !== false));
  return e;
}

/** Vrai si l'abonnement est en retard de paiement ou suspendu pour impayé. */
export const estImpaye = (statut) => ['impaye', 'suspendu', 'past_due'].includes(statut);

/**
 * { statut, graceJusqua, suspenduLe, resiliationLe, payeur, telephone, email, stripe (lien), arreter (fonction) }
 * → l'élément du bloc ; bloc.montant(texte) y ajoute ce que Stripe sait (« 25,00 € à payer depuis le 22 octobre »).
 */
export function blocImpaye(o) {
  const suspendu = o.statut === 'suspendu';
  const jours = suspendu && o.suspenduLe ? Math.floor((Date.now() - o.suspenduLe) / 864e5) : null;
  const titre = suspendu ? `Suspendue pour impayé${jours != null ? ` depuis ${jours} jour${jours > 1 ? 's' : ''}` : ''}` : 'Mensualité impayée';
  let suite;
  if (!suspendu) {
    suite = o.graceJusqua ? `Tout marche encore jusqu'au ${jour(o.graceJusqua)}. Ensuite, la tablette affiche « Papote se repose un moment ».`
      : 'Tout marche encore quelques jours. Ensuite, la tablette affiche « Papote se repose un moment ».';
  } else if (o.resiliationLe) suite = 'Abonnement arrêté par Papote : la tablette doit revenir.';
  else if (jours != null && jours >= ARRET_JOURS) suite = 'La tablette affiche « Papote se repose un moment ». L\'abonnement s\'arrête tout seul au prochain passage de 9 h.';
  else {
    suite = `La tablette affiche « Papote se repose un moment ».${o.suspenduLe ? ` Sans paiement, l'abonnement s'arrête tout seul le ${jour(o.suspenduLe + ARRET_JOURS * 864e5)}.` : ''}`;
  }
  const montant = el('p', { class: 'impaye-montant', hidden: '' });
  const boutons = [
    o.telephone ? el('a', { class: 'secondary small-btn', href: `tel:${String(o.telephone).replace(/[^\d+]/g, '')}` }, `Appeler le ${o.telephone}`) : null,
    o.email ? el('a', { class: 'secondary small-btn', href: `mailto:${o.email}` }, 'Écrire un e-mail') : null,
    o.stripe ? el('a', { class: 'secondary small-btn', href: o.stripe, target: '_blank', rel: 'noopener' }, 'Voir dans Stripe') : null,
    // Seulement une fois suspendue : avant, le client a encore ses 7 jours (l'action reste dans le ⋮).
    o.arreter && suspendu && !o.resiliationLe ? el('button', { type: 'button', class: 'secondary small-btn danger', onclick: o.arreter }, 'Arrêter l\'abonnement') : null,
  ].filter(Boolean);
  const bloc = el('div', { class: 'alerte-doublon grave alerte-impaye', role: 'status' },
    el('strong', {}, titre),
    montant,
    el('p', {}, suite),
    o.resiliationLe ? null : el('p', {}, `${o.payeur || 'Le client'} règle dans l'appli : Réglages, « Mon profil », Abonnement, « Régler le paiement ». Tout repart aussitôt.`),
    boutons.length ? el('div', { class: 'boutons-impaye' }, ...boutons) : null);
  bloc.montant = (texte) => { montant.textContent = texte || ''; montant.hidden = !texte; };
  return bloc;
}
