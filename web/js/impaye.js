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

const relanceTexte = (r) => {
  const d = r[r.length - 1];
  const quand = new Date(d.le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');
  return `Relancé ${r.length > 1 ? `${r.length} fois, la dernière ` : ''}le ${quand}${d.moyen === 'appel' ? ' par téléphone' : d.moyen === 'e-mail' ? ' par e-mail' : ''}.`;
};

/** Vrai si l'abonnement est en retard de paiement ou suspendu pour impayé. */
export const estImpaye = (statut) => ['impaye', 'suspendu', 'past_due'].includes(statut);

/**
 * { statut, graceJusqua, suspenduLe, resiliationLe, payeur, telephone, email, stripe (lien), arreter (fonction) }
 * → l'élément du bloc ; bloc.montant(texte) y ajoute ce que Stripe sait (« 25,00 € à payer depuis le 22 octobre »).
 */
export function blocImpaye(o) {
  const suspendu = o.statut === 'suspendu';
  const jours = suspendu && o.suspenduLe ? Math.floor((Date.now() - o.suspenduLe) / 864e5) : null;
  const titre = suspendu ? `Suspendue pour impayé${jours != null ? (jours > 0 ? ` depuis ${jours} jour${jours > 1 ? 's' : ''}` : ' depuis aujourd\'hui') : ''}` : 'Mensualité impayée';
  let suite;
  if (!suspendu) {
    suite = o.graceJusqua ? `Tout marche jusqu'au ${jour(o.graceJusqua)}, puis la tablette se met en pause.`
      : 'Tout marche encore quelques jours, puis la tablette se met en pause.';
  } else if (o.resiliationLe) suite = 'Abonnement arrêté par Papote : la tablette doit revenir.';
  else if (jours != null && jours >= ARRET_JOURS) suite = 'La tablette affiche « Papote se repose un moment ». L\'abonnement s\'arrête tout seul au prochain passage de 9 h.';
  else {
    suite = `La tablette affiche « Papote se repose un moment ».${o.suspenduLe ? ` Sans paiement, l'abonnement s'arrête tout seul le ${jour(o.suspenduLe + ARRET_JOURS * 864e5)}.` : ''}`;
  }
  const montant = el('p', { class: 'impaye-montant', hidden: '' });
  // Carte « À faire » (passe téléphone, 24/12) : appeler en grand, l'e-mail et Stripe côte à côte, même taille.
  const appeler = o.telephone ? el('a', { class: 'primary', href: `tel:${String(o.telephone).replace(/[^\d+]/g, '')}` }, `Appeler le ${o.telephone}`) : null;
  const petits = [
    o.email ? el('a', { class: appeler ? 'secondary' : 'primary', href: `mailto:${o.email}` }, 'E-mail') : null,
    o.stripe ? el('a', { class: 'secondary', href: o.stripe, target: '_blank', rel: 'noopener' }, 'Stripe') : null,
  ].filter(Boolean);
  // Seulement une fois suspendue : avant, le client a encore ses 7 jours (l'action reste dans le ⋮).
  const arreter = o.arreter && suspendu && !o.resiliationLe ? el('button', { type: 'button', class: 'secondary danger', onclick: o.arreter }, 'Arrêter l\'abonnement') : null;
  // Trace des relances (passe « lundi chargé », 24/12) : appeler ou écrire se note tout seul, la carte dit la dernière.
  const derniere = (o.relances || []).slice(-1)[0];
  const trace = el('p', { class: 'a-faire-texte small muted', hidden: derniere ? null : '' },
    derniere ? relanceTexte(o.relances) : '');
  if (o.noter) {
    for (const [lien, moyen] of [[appeler, 'appel'], [petits.find((x) => x.href && x.href.startsWith('mailto:')), 'e-mail']]) {
      if (!lien) continue;
      lien.addEventListener('click', () => {
        // Deux touchers de suite (double appui, appel relancé tout de suite) : une seule relance notée par minute.
        const avant = (o.relances || []).slice(-1)[0];
        if (avant && avant.moyen === moyen && Date.now() - avant.le < 60_000) return;
        const r = [...(o.relances || []), { le: Date.now(), moyen }];
        o.relances = r;
        trace.textContent = relanceTexte(r);
        trace.hidden = false;
        Promise.resolve(o.noter(moyen)).catch(() => {});
      });
    }
  }
  const regle = o.resiliationLe ? '' : ` ${o.payeur || 'Le client'} règle dans l'appli : Réglages › Mon profil › Abonnement.`;
  const bloc = el('div', { class: 'card carte-a-faire urgent alerte-impaye', role: 'status' },
    el('p', { class: 'a-faire-quoi' }, 'À faire'),
    el('h2', {}, titre),
    montant,
    el('p', { class: 'a-faire-texte' }, suite),
    regle ? el('p', { class: 'a-faire-texte' }, regle.trim()) : null,
    trace,
    appeler || petits.length || arreter ? el('div', { class: 'boutons-impaye a-faire-actions' },
      appeler, petits.length ? el('div', { class: 'a-faire-deux' }, ...petits) : null, arreter) : null);
  bloc.montant = (texte) => { montant.textContent = texte || ''; montant.hidden = !texte; };
  return bloc;
}
